---
id: P073-SNAPSHOT
title: 'Snapshot y SSE: cómo evitar perder un cambio antes de conectarte'
published: 2026-10-17T05:06:30Z
locale: es
translationKey: snapshot-sse-boundary
slug: snapshot-cursor-sse-evitar-huecos
draft: true
status: draft
level: intermedio
prerequisites: [P073]
description: 'Reproduce un cambio entre la lectura inicial y la conexión SSE, y compara una suscripción sin cursor con replay y reset.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, sse, eventos, sistemas-distribuidos]
---

Un panel consulta el contador y recibe cero. Antes de que abra la conexión de eventos, otro cliente lo incrementa. Si el flujo empieza a enviar solo cambios nuevos a partir de la conexión, el panel seguirá mostrando cero aunque el servidor ya tenga uno.

En la [entrega anterior](/posts/sse-websockets-reconexion-eventos-perdidos) vimos replay y reconexión. Ahora nos detendremos en una frontera más temprana: el instante entre obtener el estado inicial y empezar a escuchar cambios.

## El hueco existe aunque las dos peticiones funcionen

El problema no requiere una caída de red. Basta con este orden:

1. El cliente lee un snapshot: valor `0`.
2. El servidor aplica un incremento: valor `1`.
3. El cliente abre el stream, que comienza en el presente.

El snapshot era correcto cuando se leyó y la conexión SSE también funciona. La información que falta está entre ambos momentos.

<img src="/assets/visuals/snapshot-stream/frontera.svg" alt="Un incremento ocurre después de leer el snapshot y antes de conectar. Sin cursor se pierde; con el cursor del snapshot se recupera mediante replay." width="900" height="500" loading="lazy" style="width:100%;height:auto" />

Si el snapshot incluye un **cursor** que identifica hasta dónde refleja el estado, el cliente puede pedir los eventos posteriores a ese punto. Eso solo funciona si el servidor conserva esos eventos y define una relación consistente entre el snapshot y el cursor.

## Un snapshot con un punto de referencia

El laboratorio mantiene un contador y una secuencia en el mismo proceso. La lectura inicial devuelve ambos valores:

```json
{ "value": 0, "cursor": 0 }
```

Después del incremento, un evento retenido contiene el valor y cursor nuevos:

```text
id: 1
event: increment
data: {"value":1,"cursor":1}
```

El cliente que se conecta con `?after=0` pide lo posterior al snapshot y recibe ese evento. Si se conecta sin cursor, la ruta didáctica empieza en el presente y el incremento anterior no se entrega. Las dos opciones se comprueban con peticiones HTTP reales en el [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/snapshot-stream).

El evento de este ejemplo transporta el **valor completo del contador**, no un delta que deba sumarse. Una aplicación con incrementos, cambios parciales u operaciones de negocio necesita definir cómo aplicar cada tipo de evento y qué hacer con duplicados.

## Replay cuando alcanza; reset cuando no

El servidor conserva los dos últimos eventos. Al abrir el flujo, comprueba si el cursor solicitado todavía permite reconstruir la secuencia completa. Si es así, reenvía los eventos posteriores; si no, emite `reset` con un snapshot actual.

Archivo: `packages/snapshot-stream/server.mjs`, fragmento de la suscripción:

```javascript
if (after > cursor || after < cursor - history.length) {
  res.write(event('reset', snapshot()));
} else {
  for (const item of history) {
    if (item.cursor > after) res.write(event('increment', item));
  }
}
```

Después del replay o reset, el laboratorio escribe un evento `ready` y mantiene la conexión para eventos nuevos. Esa marca sirve para delimitar el replay en las pruebas; **no es una función incorporada de SSE**. La prueba publica un incremento después de recibirla y comprueba que llega por la misma conexión.

En una aplicación, al recibir `reset` hay que reemplazar el estado que describe ese snapshot y avanzar al cursor correspondiente. No se debe tratar como si fuera otro incremento. Si el snapshot no contiene toda la información necesaria para reconstruir la vista, el protocolo necesita una recuperación adicional.

## El cursor debe describir el mismo corte que los datos

En el laboratorio, valor, cursor e historial están en memoria. El servidor lee el snapshot y prepara replay y suscripción en operaciones síncronas de un único proceso Node. Esto hace posible razonar sobre ese ejemplo, pero **no demuestra** una lectura consistente entre una base de datos, un broker y varias réplicas de aplicación.

En un sistema distribuido, habría que diseñar explícitamente cómo se relacionan los datos leídos con una posición del stream y cómo se evita otro hueco entre replay y suscripción. Una secuencia global filtrada por permisos también puede tener saltos legítimos para un cliente: no basta con exigir que todos los números visibles sean consecutivos.

El ejemplo reinicia contador e historial al reiniciar el proceso. En un servicio real, un cursor también puede necesitar una identidad de flujo o **época** para distinguir posiciones de antes y después de un reinicio. Si los eventos no se retienen el tiempo suficiente, el cliente debe tener un camino de recuperación definido.

## Last-Event-ID no es una confirmación de negocio

Al reconectarse, `EventSource` puede enviar la cabecera **`Last-Event-ID`** con el último ID que maneja esa instancia. El [estándar HTML](https://html.spec.whatwg.org/multipage/server-sent-events.html#the-last-event-id-header) define ese comportamiento. El servidor del ejercicio da prioridad a esa cabecera frente al parámetro `after`.

Esto no equivale automáticamente a una confirmación durable de que la aplicación procesó el evento y guardó todos sus efectos. Si el cliente aplica cambios de forma asíncrona o puede cerrarse a mitad de una actualización, debe definir su propia estrategia de cursor aplicado, deduplicación y recuperación. Crear una instancia nueva de `EventSource` tampoco recupera por sí solo el cursor de una instancia anterior: la aplicación debe transmitir el punto de partida adecuado según su contrato.

El test de este artículo usa `fetch` y envía la cabecera explícitamente; **no prueba la reconexión automática de EventSource en un navegador**. La entrega anterior sí incluye una prueba de navegador para una reconexión de la demo principal.

## Ejecutar el experimento

Con Node.js 24 o superior, desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/snapshot-stream):

```bash
node --test packages/snapshot-stream/tests/*.test.mjs
```

Las siete pruebas pasan en Linux con Node 26.13.1. Cada una crea un servidor en un puerto local temporal. Comprueban el cambio perdido, el replay, el límite exacto de retención con dos eventos en orden, el reset por retención insuficiente, la prioridad de cabecera, cursores inválidos y la entrega posterior al replay.

No hay base de datos, persistencia, autenticación, múltiples procesos, proxy ni pruebas de consumidores lentos. Tampoco se demuestra entrega exactamente una vez. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/snapshot-stream/README.md) recoge los límites y comandos.

## Ejercicio: quedarse justo dentro de la retención

Lee el snapshot inicial, genera exactamente dos incrementos y conéctate desde su cursor. Debes recibir ambos en orden, sin `reset`. Repite con tres incrementos: como solo quedan dos retenidos, debe llegar un snapshot de reset con valor y cursor tres. Las pruebas cubren ambas fronteras.

Como ampliación, toma un snapshot después del primer incremento, genera dos incrementos más y conéctate desde ese cursor. Comprueba que se recuperan los eventos con cursor `2` y `3` en orden. Explica por qué ese cursor todavía está justo dentro del historial retenido.

Con una vista que puede recuperar cambios, la siguiente entrega aborda otro problema: [cómo conservar ediciones concurrentes hechas sin conexión](/posts/crdt-yjs-offline-convergencia).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [HTML Standard: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html).
- [MDN: uso de server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
