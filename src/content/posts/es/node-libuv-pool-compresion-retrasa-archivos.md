---
id: P015-LIBUV-CONTENTION
title: 'Node.js: por qué comprimir datos puede retrasar una lectura de metadatos'
published: 2026-12-21T12:30:00Z
locale: es
translationKey: node-libuv-pool-compression-file-contention
slug: node-libuv-pool-compresion-retrasa-archivos
draft: true
status: draft
level: avanzado
prerequisites: [P015-PROMISES]
description: 'Compara una operación de archivos con y sin compresiones concurrentes para investigar la contención del pool de libuv.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [nodejs, libuv, concurrencia, rendimiento]
---

Una aplicación comprime varias respuestas y, al mismo tiempo, consulta los metadatos de un archivo. Ambas llamadas son asíncronas. Sin embargo, la consulta del archivo puede tardar mucho más cuando la compresión está ocupada, incluso mientras un timer del hilo JavaScript sigue ejecutándose.

La espera no tiene por qué estar en el event loop. Algunas operaciones delegan trabajo al **pool de hilos de libuv**, que es un recurso compartido. Para distinguir ambas posibilidades vamos a medir una consulta `stat` con y sin carga de `gzip`, en procesos separados.

![JavaScript envía compresión y stat al pool de libuv; el timer se atiende en el event loop y las finalizaciones del pool vuelven a él](/assets/visuals/node-libuv-pool/colas.svg)

## Un pool ocupado no implica que JavaScript esté bloqueado

En Node.js, las versiones asíncronas de las operaciones de `zlib` usan el pool de libuv; las operaciones de archivos, con excepciones documentadas, también lo utilizan. Cuando el trabajo de un hilo auxiliar termina, su resultado necesita volver al event loop para que JavaScript pueda continuar. El pool y el event loop pueden ser cuellos de botella distintos. La [guía de Node.js](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) enumera los tipos de operaciones que delegan al pool.

Eso no significa que toda operación asíncrona ocupe un hilo de ese pool. Por ejemplo, muchas operaciones de red utilizan los mecanismos asíncronos del sistema operativo. Tampoco significa que un timer rápido garantice que el servidor esté sano: solo observamos un callback concreto durante una carga artificial.

El [curso de Node.js](https://github.com/Learning-Hard-Yourself/learning-hard-yourself-mooc/blob/main/content/es/01.nodejs-fundamentals/00.introduction/01.what-is-nodejs.md) explica la arquitectura y compara el número de hilos con varias tareas. Aquí nos centramos en una consecuencia distinta: una clase de trabajo puede afectar a otra que comparte el mismo recurso.

## El experimento: compresión, stat y un timer

Cada proceso crea un buffer de 8 MiB en memoria, inicia cero o cuatro compresiones `gzip` asíncronas sobre ese buffer y solicita `stat` del archivo de la propia sonda. También programa un timer de cero milisegundos. La métrica `statMs` mide desde que se solicita `stat` hasta que se ejecuta su continuación; incluye espera, trabajo y planificación. No mide directamente el tiempo interno de cola.

```js
const workloads = Array.from({ length: jobs }, () => compress(payload));
const probeStart = performance.now();
const fileProbe = stat(new URL(import.meta.url))
  .then(() => performance.now() - probeStart);
const timer = new Promise(resolve =>
  setTimeout(() => resolve(performance.now() - start), 0)
);
const [statMs, timerMs, outputs] = await Promise.all([
  fileProbe, timer, Promise.all(workloads)
]);
```

El [archivo completo](https://github.com/luckys/luisrc/blob/posts-series/examples/node-libuv-pool/probe.mjs) contiene imports, validación y mediciones. El ejecutor inicia un proceso nuevo por muestra con `UV_THREADPOOL_SIZE` fijado **antes de arrancar Node**, para no cambiar el tamaño después de inicializar el pool.

## Qué observamos en esta máquina

Con Node.js 22.22.0, libuv 1.51.0, Linux x86-64 y un Intel Core Ultra 9 285H, se recogieron tres muestras consecutivas por escenario. La tabla muestra la mediana de cada medida, redondeada a dos decimales:

| Hilos del pool | Compresiones | `stat` | Timer | Finalización de todo |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 1,03 ms | 2,23 ms | 2,34 ms |
| 1 | 4 | 115,41 ms | 3,51 ms | 121,08 ms |
| 4 | 0 | 1,11 ms | 2,40 ms | 2,52 ms |
| 4 | 4 | 34,68 ms | 3,62 ms | 40,28 ms |

En estas muestras, `stat` tardó más al iniciar cuatro compresiones, mientras que el timer se ejecutó antes de que terminara todo el trabajo. El resultado es coherente con contención del pool. **No hemos instrumentado el inicio interno de cada trabajo**, de modo que no podemos separar exactamente tiempo en cola, tiempo de sistema de archivos y planificación de callbacks.

<iframe src="/assets/interactive/node-libuv-pool/explorer.html" title="Comparar las medianas observadas con diferentes cargas y tamaños de pool" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/node-libuv-pool/explorer.html). Usa las mismas doce muestras archivadas; no vuelve a ejecutar la prueba.

Tres muestras y un orden fijo no permiten estimar percentiles fiables ni aislar la carga de otras aplicaciones. Un buffer repetitivo en memoria tampoco representa una carga HTTP real, otro tipo de archivos o discos remotos. El resultado de cuatro hilos no demuestra que esa configuración sea óptima para otra aplicación.

## Qué hacer antes de aumentar el número de hilos

1. Mide latencia de las operaciones afectadas y carga del proceso en condiciones representativas. Un event loop aparentemente libre no identifica por sí solo la causa de la espera.
2. Identifica qué operaciones comparten recursos y limita la concurrencia o la admisión de trabajos costosos. Una cola acotada también necesita una política cuando se llena.
3. Compara configuraciones en procesos nuevos, con tamaños de entrada, memoria y tasas de llegada realistas. Más hilos pueden aumentar la competencia por CPU y memoria; no garantizan mejor latencia para todas las tareas.
4. Evalúa aislar cargas en procesos cuando necesites recursos separados. Los `worker_threads` no proporcionan automáticamente un pool de libuv independiente: [libuv documenta que su pool es global y compartido entre event loops](https://docs.libuv.org/en/v1.x/threadpool.html).

El tamaño por defecto documentado de libuv es cuatro; `UV_THREADPOOL_SIZE` lo configura al arrancar. La [referencia de Node](https://nodejs.org/api/cli.html#uv_threadpool_sizesize) explica por qué cambiar la variable dentro de la aplicación puede llegar demasiado tarde.

## Reproducir sin depender de un servidor externo

Con Node.js, desde la raíz del proyecto:

```bash
node --test tests/node-libuv-pool.test.mjs tests/node-libuv-data.test.mjs
node examples/node-libuv-pool/run.mjs
```

El ejecutor imprime doce registros JSON nuevos, sin sobrescribir las [muestras archivadas](https://github.com/luckys/luisrc/blob/posts-series/examples/node-libuv-pool/results.jsonl). Las pruebas verifican estructura, límites de entrada y que el visor usa las mismas muestras; no exigen que un escenario sea más rápido, ya que el planificador y la máquina pueden cambiar el resultado.

Continúa con [workers y capacidad de respuesta](/posts/nodejs-worker-threads-peticiones-cpu) para estudiar otro problema: el cálculo JavaScript que ocupa el hilo principal.
