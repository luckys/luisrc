---
id: P073
title: 'SSE y WebSockets: reconectar no recupera los eventos que has perdido'
published: 2026-10-17T05:06:00Z
locale: es
translationKey: frontend-realtime-reconnection
slug: sse-websockets-reconexion-eventos-perdidos
draft: true
status: draft
level: intermedio
prerequisites: [P069, DIST-FAILURES]
description: 'Elige transporte y define replay, secuencias y snapshots para recuperar una interfaz tras perder conexión.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, sse, websockets, sistemas-distribuidos]
---

El panel indica «Conectado», pero muestra un pedido pendiente que terminó hace un minuto. La conexión se recuperó; los cambios ocurridos durante el corte no. Un indicador verde no demuestra que la vista esté actualizada.

Necesitamos separar cómo transportar mensajes de cómo reconstruir el estado. Partimos del [estado remoto del cliente](/posts/estado-cliente-servidor-optimismo-races) y de los [fallos parciales](/posts/fallos-parciales-timeout-resultado-desconocido).

## Polling, SSE y WebSockets resuelven necesidades distintas

Con **polling**, el cliente consulta periódicamente. Puede bastar si aceptamos unos segundos de antigüedad. Hay que evitar consultas solapadas, pausar tras errores y considerar pestañas ocultas. **Long polling** mantiene abierta la consulta hasta un cambio o un límite; después abre otra.

**Server-sent events**, o **SSE**, entrega eventos desde el servidor mediante una respuesta HTTP. **EventSource** incorpora reconexión y un formato con `id`, `event` y `data`. La [especificación HTML](https://html.spec.whatwg.org/multipage/server-sent-events.html) define el mecanismo, no la persistencia de tus eventos.

**WebSocket** ofrece comunicación bidireccional. Puede encajar cuando ambos lados envían mensajes frecuentes. La aplicación sigue necesitando autenticación, límites y recuperación. Recibir notificaciones no obliga a elegirlo.

En la demo mantenemos los comandos HTTP y recibimos notificaciones por SSE. El experimento no necesita un segundo canal bidireccional.

<img src="/assets/visuals/frontend-series/P073.svg" alt="Tras aplicar la secuencia 7, el cliente pierde 8, 9 y 10; al reconectar pide replay si hay historia o un snapshot si esa historia ya caducó." width="808" height="774" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/frontend-series/P073.svg).

## La última secuencia aplicada permite pedir lo que falta

El servidor del laboratorio numera eventos y conserva los diez últimos en memoria. El cliente registra la secuencia aplicada. Ignora una repetida y deja de asumir continuidad si falta una posición.

Archivo: `realtime-frontend/src/data.ts`, función completa.

```typescript
export function acceptEvent(last: number, next: number) {
  if (next <= last) return 'duplicate'
  return next === last + 1 ? 'apply' : 'resync'
}
```

Esta regla requiere enteros consecutivos de un único flujo. No sirve directamente para IDs opacos, particiones o secuencias globales filtradas por permisos. El cursor debe corresponder al flujo observable por ese cliente.

Al reconectar automáticamente, EventSource puede enviar **Last-Event-ID**. Cuando nuestra vista crea otra instancia utiliza `after`. El servidor acepta ambas formas y da prioridad a la cabecera. La [guía de SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) explica el formato del stream.

## Replay y snapshot necesitan una frontera de continuidad

Si conservamos todos los eventos posteriores al cursor, los reenviamos en orden: **replay**. Si el cliente quedó demasiado atrás, enviamos `reset` con un **snapshot** y la secuencia actual.

Aquí todo el estado es el contador, de modo que ese snapshot basta. Un panel de pedidos necesitaría recuperar los pedidos y relacionarlos con un punto del stream. Leer datos y abrir después la conexión sin coordinar ambos pasos deja una ventana donde perder cambios.

La demo prepara replay y suscripción en un turno síncrono del proceso Node. No demuestra cómo obtener un corte consistente entre una base de datos y varios servidores.

## Heartbeats no certifican consistencia

Un comentario de **heartbeat** cada quince segundos mantiene actividad, pero no demuestra que el negocio avance ni sustituye la configuración de proxies. Para reconexiones masivas hay que considerar espera y jitter.

También necesitamos límites de conexiones y políticas para consumidores lentos. Ignorar el buffering de un cliente que no lee puede consumir memoria. El servidor didáctico no implementa esos controles.

EventSource nativo restringe la configuración de cabeceras arbitrarias. La identidad requiere un diseño explícito; poner tokens sensibles en la URL puede filtrarlos en registros. La demo no implementa autenticación.

## Qué comprueban las pruebas de reconexión

Una prueba existente desconecta la vista, genera dos eventos y comprueba que la secuencia avanza tras reconectar. Hemos añadido otra observación sobre el mismo recorrido: instrumenta `EventSource` para registrar el tipo y el ID de los mensajes recibidos. Tras confirmar que se ha abierto la conexión y aplicar un evento, desconecta, crea dos eventos más y vuelve a conectar.

| Punto del recorrido | Comprobación |
| --- | --- |
| Antes del corte | El contador muestra el ID del último evento aplicado. |
| Mientras está desconectado | Se generan dos IDs consecutivos en el servidor local. |
| Al reconectar | Se reciben esos dos IDs en orden, no aparece un evento `reset` y la vista muestra el último. |

Otra prueba genera doce eventos durante el corte. Como la historia solo conserva diez, espera `reset` y el snapshot con la secuencia actual. El test unitario de `acceptEvent` comprueba por separado duplicado, siguiente ID y hueco. No hemos inyectado un duplicado en el stream del navegador ni demostrado idempotencia de un efecto de negocio.

El navegador usa una conexión SSE real con el servidor local. El botón de desconexión cierra `EventSource` y el de reconexión crea otra instancia con el parámetro `after`: esta prueba **no** fuerza una reconexión automática de la misma instancia ni verifica el envío de `Last-Event-ID`. Tampoco ejecuta WebSockets o un despliegue detrás de proxy. El contador visible permite comprobar el estado final, pero no sustituye un log durable de pedidos.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/README.md), tras instalar dependencias y Chromium:

```bash
pnpm --filter @luisrc-examples/realtime-frontend exec playwright test --grep "SSE:"
pnpm --filter @luisrc-examples/realtime-frontend test
```

Pasaron tres pruebas SSE en navegador y nueve pruebas unitarias con Playwright 1.56.1 y Chromium Headless Shell 151 en Linux; también pasó la comprobación de TypeScript.

## Código del artículo

Consulta los [archivos y pruebas de este post](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/p073/README.md). Clona el repositorio y ejecuta los comandos del artículo desde la raíz:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
```

## Garantías y límites

La historia permite replay mientras conserve el intervalo necesario; después se reemplaza el contador por un snapshot. Reiniciar pierde historia y reinicia IDs. En producción habría que identificar también la época del flujo y utilizar almacenamiento adecuado.

Un transporte activo no conserva lo que la aplicación dejó de retener. La recuperación forma parte del protocolo de aplicación.

## Ejercicio: recuperar dos eventos sin reset

Amplía la prueba para inyectar un ID duplicado en el stream del navegador y verificar que no se aplica dos veces un efecto observable. Después fuerza un corte de red de la misma instancia de `EventSource` y comprueba qué cursor envía al reconectar. No confundas contar mensajes recibidos con aplicar cambios únicos.

En la siguiente entrega veremos [cómo evitar el hueco entre snapshot y suscripción SSE](/posts/snapshot-cursor-sse-evitar-huecos). Después seguiremos con [ediciones desconectadas que deben conservar aportaciones concurrentes](/posts/crdt-yjs-offline-convergencia).

## Referencias

- [HTML Standard: server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html).
- [MDN: usar SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API).

Fuentes consultadas el 17 de octubre de 2026. Replay y snapshot son contratos de la demo, no garantías añadidas por SSE.
