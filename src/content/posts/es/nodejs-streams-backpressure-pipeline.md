---
id: P015-STREAMS
title: 'Por qué highWaterMark no limita la memoria de un stream en Node.js'
published: 2026-12-06T13:03:00Z
locale: es
translationKey: nodejs-streams-backpressure-pipeline
slug: nodejs-streams-backpressure-pipeline
draft: true
status: draft
level: intermedio
prerequisites: [P015-BUFFERS]
description: 'Un experimento con Writable muestra qué señala highWaterMark, qué mide la cola y por qué ninguna de las dos cifras es un límite de memoria.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [nodejs, javascript, streams, rendimiento]
---

Configuras un `Writable` con `highWaterMark: 16 * 1024`. ¿Puede su cola llegar a 64 KiB aunque el productor respete `drain`? Sí: basta con que una escritura contenga 64 KiB. ¿Y puede crecer hasta 2,5 MiB? También, si el productor sigue escribiendo después de recibir la señal de presión.

La diferencia importa al diseñar un servicio que transforma ficheros o envía respuestas grandes. El umbral ayuda a coordinar velocidades; no establece por sí solo un presupuesto de memoria para el proceso. Vamos a observar qué ocurre sin confundir la longitud de la cola con los bytes físicos reservados.

## El experimento

El [código reproducible](https://github.com/luckys/luisrc-blog/tree/main/examples/node-stream-backpressure) crea un destino que completa cada escritura en un turno posterior con `setImmediate`. Un productor le ofrece 40 veces el mismo `Buffer` de 64 KiB. Comparamos dos estrategias: seguir escribiendo y esperar `drain` cada vez que `write()` devuelve `false`. Ambas entregan 2.621.440 bytes al destino.

```text
40 escrituras de 64 KiB → Writable (umbral: 16 KiB) → callback diferido
                                 │
                       write() devuelve false
                        /                  \
                 seguir escribiendo     esperar drain
```

Medimos el máximo de `writableLength` justo después de cada escritura, no el consumo de memoria del proceso. En Node.js v22.22.0 obtuvimos:

| Estrategia | Pico de la cola | Veces que `write()` devolvió `false` |
| --- | ---: | ---: |
| Ignorar la señal | 2.621.440 bytes (2,5 MiB) | 40 |
| Esperar `drain` | 65.536 bytes (64 KiB) | 40 |

<iframe src="/assets/interactive/node-stream-backpressure/explorer.html" title="Comparación de la cola según la respuesta a backpressure" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/node-stream-backpressure/explorer.html). Muestra resultados archivados de esta ejecución; no simula un stream en el navegador.

## Qué ocurre dentro de la cola

La primera llamada entrega un fragmento cuatro veces mayor que el umbral. Node lo acepta y `write()` devuelve `false` para indicar que el productor debe detenerse temporalmente. El resultado **no significa que se haya rechazado el fragmento**. Si seguimos llamando a `write()` en el mismo bucle síncrono, el callback diferido todavía no ha completado ninguna escritura y el contador crece con cada llamada.

En la segunda ejecución, el productor espera `drain` antes de ofrecer el siguiente fragmento. En este destino controlado, la cola observada alcanza 64 KiB y vuelve a vaciarse entre escrituras. Ese resultado depende del tamaño del fragmento y del comportamiento del productor: no convierte `highWaterMark` en un techo de 64 KiB para cualquier programa.

La [documentación de Node](https://nodejs.org/docs/latest-v22.x/api/stream.html#buffering) define `highWaterMark` como un umbral de señalización, no como un límite estricto. [`writableLength`](https://nodejs.org/docs/latest-v22.x/api/stream.html#writablewritablelength) informa del tamaño de la cola pendiente: bytes en este caso y objetos en *object mode*. Un `Transform` tiene además lados de lectura y escritura con buffers separados.

El experimento reutiliza **el mismo buffer** en todas las llamadas. Por eso, sumar su tamaño lógico 40 veces no demuestra que Node haya reservado 2,5 MiB para sus contenidos. Tampoco mide RSS, memoria externa de buffers, buffers de otras etapas ni asignaciones de la aplicación. Para establecer un presupuesto real hay que medir el proceso y examinar toda la tubería con datos y cargas representativos.

## Qué decisión tomar

Si conectas streams compatibles, [`pipeline`](https://nodejs.org/docs/latest-v22.x/api/stream.html#streampipelinestreams-options) coordina el flujo y propaga fallos; suele ser una opción más fácil de mantener que gestionar manualmente cada señal. Si produces escrituras a mano, respeta `false` y trata errores, cierre prematuro y cancelación. Esperar solo `drain` sin atender al ciclo de vida completo puede dejar una operación pendiente cuando el destino se cierra.

Ajusta el tamaño de los fragmentos y los umbrales según las etapas y las mediciones de tu carga. Un umbral pequeño no evita que el código guarde toda la entrada en un array, ni limita por sí mismo el tamaño de cada fragmento. Para practicar el mecanismo básico y el tratamiento de UTF-8 fragmentado, consulta también el curso de streams del repositorio de aprendizaje.

## Reproducir

Desde la raíz de este repositorio, con Node.js 22:

```bash
node examples/node-stream-backpressure/run.mjs
node --test examples/node-stream-backpressure/experiment.test.mjs
```

Las pruebas comprueban las dos longitudes observadas y la cantidad total recibida en este escenario. El destino no escribe a disco ni a red y el ejemplo no compara rendimiento, cancelación ni consumo real de memoria. El retraso con `setImmediate` hace visible la acumulación; no modela la latencia de un servicio concreto.
