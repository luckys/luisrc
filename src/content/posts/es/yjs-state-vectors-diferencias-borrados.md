---
id: P074-VECTORES
title: 'State vectors en Yjs: intercambiar cambios sin confundirlos con el documento'
published: 2026-10-17T05:07:30Z
locale: es
translationKey: yjs-state-vectors-deletions
slug: yjs-state-vectors-diferencias-borrados
draft: true
status: draft
level: intermedio
prerequisites: [P074]
description: 'Sincroniza dos documentos Yjs con state vectors y comprueba por qué vectores iguales no bastan para detectar un borrado pendiente.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, yjs, crdt, offline-first]
---

Dos personas editan una nota sin conexión. Cuando vuelven a encontrarse, podrían enviarse el documento completo, pero también pueden preguntar qué información conoce cada réplica y calcular un update para la otra.

En el [artículo sobre CRDT y Yjs](/posts/crdt-yjs-offline-convergencia) intercambiamos estados completos. Ahora utilizaremos **state vectors** para calcular diferencias y veremos un detalle que puede llevar a una conclusión equivocada: dos vectores iguales no siempre significan que el texto visible sea igual.

## Un vector resume parte del conocimiento de una réplica

Yjs identifica la información creada por las distintas réplicas. Un **state vector** resume, para cada identidad representada, hasta dónde conoce sus estructuras. La otra réplica puede usarlo para generar un update con información que le falta.

No hace falta interpretar los bytes para usar la API. [`encodeStateVector`](https://docs.yjs.dev/api/document-updates) produce un `Uint8Array`; `encodeStateAsUpdate` acepta ese vector como segundo argumento. El resultado también es un update binario que puede aplicarse al documento destinatario.

<img src="/assets/visuals/yjs-state-vectors/intercambio.svg" alt="Las dos réplicas intercambian state vectors y calculan un update para la otra antes de aplicar lo recibido." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba el visor interactivo](/assets/interactive/yjs-state-vectors/index.html). Permite comparar inserciones desconectadas y un borrado. Las dos réplicas viven en la misma página y en memoria: no simula una red ni guarda la nota.

## Calcular las diferencias en ambos sentidos

Para que A reciba lo que conoce B, B necesita el vector de A. Para el camino inverso, A necesita el vector de B. El laboratorio captura ambos vectores antes de aplicar cualquiera de los updates.

Archivo: `packages/yjs-state-vectors/sync.mjs`, función completa:

```javascript
import * as Y from 'yjs';

export function exchange(a, b) {
  const vectorA = Y.encodeStateVector(a);
  const vectorB = Y.encodeStateVector(b);
  const toA = Y.encodeStateAsUpdate(b, vectorA);
  const toB = Y.encodeStateAsUpdate(a, vectorB);
  Y.applyUpdate(a, toA, 'sync-from-b');
  Y.applyUpdate(b, toB, 'sync-from-a');
}
```

El tercer argumento de `applyUpdate` identifica el origen de esa aplicación para quienes observan la transacción. Puede ayudar a un proveedor a evitar reenviar un update al canal del que procede; no autentica al remitente ni envía datos por sí solo.

En la prueba, A inserta «A» y B inserta «B» mientras están separadas. Después del intercambio, ambas muestran el mismo texto con las dos letras. El orden puede ser `AB` o `BA`; el test no atribuye significado de negocio a ese orden.

La [documentación de updates](https://docs.yjs.dev/api/document-updates) describe sus propiedades de conmutatividad, asociatividad e idempotencia. Una prueba aplica el mismo update dos veces y comprueba que «Hola» no se duplica. Esto no elimina la necesidad de que el transporte haga llegar finalmente toda la información necesaria.

## Vectores iguales no prueban que los borrados coincidan

Partimos de dos réplicas sincronizadas con el texto `AB`. En A borramos la `B`, pero todavía no enviamos el cambio a B. Con la versión de Yjs utilizada en el laboratorio ocurre lo siguiente:

| Réplica | Texto visible | State vector |
| --- | --- | --- |
| A | `A` | Igual al de B |
| B | `AB` | Igual al de A |

El vector resume relojes de estructuras conocidas; no es un hash completo del texto ni una comparación de todos los borrados. En este caso, borrar no cambia el vector observado, aunque el estado visible sí haya cambiado. Si una aplicación decidiera «vectores iguales, no hay nada que sincronizar», dejaría pendiente ese borrado.

La solución del ejemplo no compara vectores para omitir el intercambio. Calcula el update con `encodeStateAsUpdate` y lo aplica. Después, B también muestra `A`. El visor compara el contenido de los vectores decodificados; no presenta la comparación de bytes como un protocolo general de igualdad.

No todos los cambios dejan el vector igual. Las inserciones independientes del otro escenario producen vectores distintos antes del intercambio. La conclusión es más concreta: **la igualdad de vectores por sí sola no demuestra igualdad de documentos**.

## Qué falta para convertir el intercambio en un servicio

La función anterior recibe dos objetos locales. En una aplicación real, un proveedor tendría que enviar vectores y updates, reintentar o recuperar tras desconexiones y controlar qué documentos puede leer o modificar cada persona. Si se pierde un update y nunca vuelve a llegar ni se reconstruye mediante una sincronización posterior, no podemos esperar que todas las réplicas lo incorporen.

Calcular diferencias puede evitar reenviar información ya conocida, pero requiere intercambio adicional y el resultado depende de la historia del documento. No hemos medido bytes, latencia ni memoria; no sería correcto prometer que este ejemplo ahorra una cantidad concreta de tráfico.

El estado de presencia, como un cursor o «está escribiendo», tiene otro ciclo de vida. No lo tratamos como contenido permanente de la nota. Persistir updates localmente tampoco crea por sí solo un backup remoto: la entrega sobre [Yjs e IndexedDB](/posts/yjs-indexeddb-recuperar-ediciones-locales) examina esa parte.

## Ejecutar las pruebas

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/yjs-state-vectors). Con Node.js 24 o superior y pnpm 12, desde `packages/yjs-state-vectors`:

```bash
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
node --test tests/*.test.mjs
pnpm --ignore-workspace run build
pnpm --ignore-workspace exec playwright install chromium-headless-shell
pnpm --ignore-workspace exec playwright test
```

Pasan cinco pruebas Node con Yjs 13.6.27. Cubren inserciones concurrentes, repetición de updates, el borrado con vectores iguales y un borrado concurrente con una inserción. En una ejecución anterior pasaron también dos pruebas del visor con Playwright 1.56.1 y Chromium Headless Shell 141 en Linux; no se repitieron para el caso nuevo, que afecta solo a las pruebas Node. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/yjs-state-vectors/README.md) documenta las versiones, comandos y límites.

No hay sincronización entre equipos, almacenamiento, autenticación, permisos ni prueba de caídas. Tampoco se ha probado el visor con lectores de pantalla u otros navegadores.

## Ejercicio: borrar y editar antes de sincronizar

La prueba añadida parte de `AB` compartido: borra `B` en A y añade `C` al final en B antes del intercambio. Ambas réplicas terminan con `AC`; repetir el intercambio conserva ese resultado. El test no fija la identidad de ninguna réplica.

Como ampliación, parte otra vez de `AB`, borra `A` en una réplica y `B` en la otra, y comprueba qué sucede al intercambiar los updates en ambos órdenes. Explica qué cambios se aplicaron antes de afirmar que las réplicas convergen.

Para seguir con la persistencia, revisa [cómo recuperar ediciones locales con Yjs e IndexedDB](/posts/yjs-indexeddb-recuperar-ediciones-locales). Después, la serie continúa con [audio y conexión entre pares mediante WebRTC](/posts/webrtc-audio-ice-stun-turn).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [Yjs: document updates y state vectors](https://docs.yjs.dev/api/document-updates).
- [Yjs: tipos compartidos](https://docs.yjs.dev/getting-started/working-with-shared-types).
- [Yjs: preguntas frecuentes sobre identidad de cliente](https://docs.yjs.dev/api/faq).
