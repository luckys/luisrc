---
id: P015-PROMISES
title: 'Por qué las microtasks pueden retrasar el event loop de Node.js'
published: 2026-12-06T13:00:00Z
locale: es
translationKey: nodejs-promises-microtasks-event-loop
slug: nodejs-promesas-microtasks-event-loop
draft: true
status: draft
level: intermedio
prerequisites: [P013-MODULES]
description: 'Observa cómo una cadena de microtasks puede retrasar otros callbacks y compara ese comportamiento con ceder mediante setImmediate.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [javascript, nodejs, asincronia]
---

Añadir `async` a una función no mueve automáticamente su trabajo a otro hilo. Si esa función ejecuta un cálculo largo antes de esperar, el hilo de JavaScript sigue ocupado y otras peticiones pueden retrasarse.

Para entender cuándo puede continuar otra tarea, vamos a seguir código síncrono, promesas y timers. Después compararemos una cadena de microtasks con callbacks que ceden al event loop y examinaremos cómo cambia el orden según el contexto de ejecución.

## La pila ejecuta el código síncrono hasta que termina

En el [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/node-worker-responsiveness/ordering.mjs) registramos este orden:

```js
export async function order() {
  const events = [];
  events.push('inicio');
  const timer = new Promise(resolve => setTimeout(() => {
    events.push('timer');
    resolve();
  }, 0));
  const microtask = Promise.resolve().then(() => events.push('promesa'));
  events.push('fin síncrono');
  await Promise.all([timer, microtask]);
  return events;
}
```

La prueba observa `inicio`, `fin síncrono`, `promesa`, `timer`. El callback del constructor de `Promise` se ejecuta inmediatamente: en este caso programa el timer. La reacción de `.then` se encola como **microtask** y se ejecuta después de que termine el código síncrono actual. El timer se atiende más tarde, cuando el event loop puede procesarlo.

```text
Código síncrono: inicio ── programar timer ── programar reacción ── fin
Microtask:                                                            promesa
Timer:                                                                        callback
```

El diagrama corresponde a este programa, no a una regla universal que ordene todos los callbacks de Node.js. El momento de un timer es un umbral, no una cita exacta. La relación entre `setImmediate`, timers y otras colas depende del contexto y de la versión; la [guía del event loop de Node.js](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick) detalla sus fases.

## Encadenar microtasks puede retrasar otros callbacks

Una microtask que termina rápidamente puede parecer inofensiva. El problema aparece si cada una programa otra y la cadena crece sin dejar que Node.js vuelva a atender otras fases del event loop. Que el trabajo esté dividido en callbacks no significa automáticamente que esté cediendo el turno a los timers o a la entrada y salida.

El [experimento completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/node-worker-responsiveness/starvation.mjs) compara dos maneras de programar 1 000 pasos. Una sonda registrada con `setImmediate` observa cuántos han terminado cuando llega su turno:

```js
let completed = 0;

setImmediate(() => console.log('Sonda:', completed));

function step() {
  completed += 1;
  if (completed < 1000) queueMicrotask(step);
}
queueMicrotask(step);
```

En Node.js 26.13.1 el programa muestra `Sonda: 1000`: los pasos van encolando más microtasks antes de que se atienda la sonda. Si sustituimos las dos llamadas a `queueMicrotask(step)` por `setImmediate(step)`, la sonda se registra primero y observa `0`; los pasos se ejecutan después. Esta segunda variante no hace el trabajo antes: da una oportunidad al event loop para atender otros callbacks.

```text
microtasks:  paso 1 → paso 2 → … → paso 1000 → sonda immediate
immediates:  sonda → paso 1 → … → paso 1000
```

La comparación ilustra el orden de **este programa**, no demuestra que `setImmediate` garantice equidad, un límite de latencia o prioridad frente a cualquier operación de red. Una cadena interminable de microtasks puede impedir que el programa llegue a otros trabajos; aquí usamos un límite precisamente para que el experimento termine. Programar demasiados callbacks también tiene coste. Si cada paso contiene un cálculo largo, dividirlo solo ayuda si cada fragmento es suficientemente corto; para trabajo CPU intensivo puede ser más apropiado un worker.

Node.js tiene además la cola propia de `process.nextTick`. Su orden relativo con las microtasks depende del contexto, incluidos CommonJS y ES modules, por lo que no se debe deducir una regla universal a partir de este ejemplo. La [documentación de Node.js sobre setImmediate](https://nodejs.org/learn/asynchronous-work/understanding-setimmediate) explica esa distinción.

## El contexto también cambia el orden de `nextTick`

La lección del curso presenta `nextTick` como si siempre pasara delante de las promesas. Esa regla no describe todos los contextos. Para examinarlo guardamos **el mismo contenido** como `entry-order.cjs` y `entry-order.mjs` y programamos tres callbacks tanto en la entrada como dentro de una reacción de promesa y de un `setImmediate`:

```js
const events = [];
function schedule(label) {
  process.nextTick(() => events.push(`${label}:nextTick`));
  queueMicrotask(() => events.push(`${label}:microtask`));
  Promise.resolve().then(() => events.push(`${label}:promise`));
}
schedule('entry');
Promise.resolve().then(() => schedule('inside-promise'));
setImmediate(() => {
  schedule('callback');
  setImmediate(() => console.log(JSON.stringify(events)));
});
```

En **Node 26.15.1**, con V8 14.6.202.34-node.59 y libuv 1.52.1, las siguientes ejecuciones produjeron estos órdenes para los callbacks `entry`:

| Cómo se ejecutó el contenido | Orden observado de `entry` |
| --- | --- |
| `node entry-order.cjs` | `nextTick → microtask → promise` |
| `node entry-order.mjs` | `nextTick → microtask → promise` |
| `node --input-type=module -e "await import('./entry-order.mjs')"` | `microtask → promise → nextTick` |
| Entrada `.mjs` con `await null` al final | `microtask → promise → nextTick` |
| Entrada `.mjs` original con `--import` de un módulo vacío | `microtask → promise → nextTick` |

En las cinco ejecuciones, dentro de la reacción `inside-promise`, se observaron `microtask → promise → nextTick`; dentro del callback `setImmediate`, `nextTick → microtask → promise`. Las pruebas ejecutan procesos separados para los cinco casos y comprueban los nueve callbacks; la instantánea exacta se verifica únicamente en las seis versiones indicadas más abajo; fuera de ellas la prueba comprueba los nueve callbacks sin prescribir su orden.

![Comparación del orden observado al ejecutar el mismo archivo directamente e importarlo dinámicamente](/assets/visuals/node-microtasks/context-order.svg)

La [documentación de `process.nextTick` de Node](https://nodejs.org/api/process.html#when-to-use-queuemicrotask-vs-processnexttick) describe la relación entre la cola de `nextTick`, las microtasks y la evaluación de módulos. En nuestra versión, la entrada `.mjs` ejecutada directamente no coincidió con el orden que esa explicación general atribuye a ESM, mientras la importación dinámica sí mostró primero las microtasks.

La lectura del [código interno de arranque de Node 26.15.1](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/modules/run_main.js) ofrece una explicación acotada: en la ruta sin `--import` ni loaders asíncronos, el cargador prepara la entrada directamente y, cuando el grafo no contiene `top-level await`, puede evaluarla de forma síncrona. Si el grafo sí lo contiene, utiliza una ruta asíncrona que inicia la evaluación en una microtask. El [cargador ESM de esa versión](https://github.com/nodejs/node/blob/v26.15.1/lib/internal/modules/esm/loader.js) muestra además la distinción entre el trabajo de entrada síncrono y la ruta de importación asíncrona.

Los dos controles apoyan esa explicación: añadir `await null` **al final** del archivo, después de programar los callbacks, cambia el orden observado de `entry`; también lo cambia precargar un módulo vacío con `--import`. No hemos instrumentado internamente cada cola ni probado otros loaders o versiones. Son detalles privados de implementación, no una API que deba usarse para garantizar el orden de una aplicación. El punto práctico es probar el contexto real en el que se integra el código, en vez de atribuir una prioridad absoluta a la extensión o a la palabra `await`.

### Comparar versiones instaladas

La misma prueba se ejecutó después con seis binarios locales. La tabla resume únicamente el orden relativo de los tres callbacks `entry`; otros callbacks pueden intercalarse. En las seis capturas, CommonJS directo mantuvo `nextTick → microtask → promise`, y tanto la importación dinámica como los controles con `top-level await` y `--import` mostraron `microtask → promise → nextTick`.

| Node | Entrada ESM directa: orden de `entry` |
| --- | --- |
| 22.22.0 | `microtask → promise → nextTick` |
| 22.24.0 | `microtask → promise → nextTick` |
| 24.22.1 | `microtask → promise → nextTick` |
| 26.13.1 | `microtask → promise → nextTick` |
| 26.14.0 | `nextTick → microtask → promise` |
| 26.15.1 | `nextTick → microtask → promise` |

Las [notas de Node 26.14.0](https://github.com/nodejs/node/releases/tag/v26.14.0) registran la reincorporación de una ruta de carga síncrona de módulos ESM. La coincidencia con el cambio observado y la lectura del código de arranque apoyan la explicación de arriba; esta matriz no identifica el primer cambio en todas las ramas ni demuestra el comportamiento de otras versiones. La [captura completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/node-worker-responsiveness/results/entry-order-versions.json) conserva los nueve eventos por escenario, además de las versiones de V8 y libuv. Las dos pruebas de orden pasaron en cada uno de los seis binarios.

### Recorrer los nueve callbacks

El visor permite seleccionar una de las seis versiones y los cinco contextos de la captura. Muestra los nueve callbacks en el orden registrado, incluidos los que se intercalan con los de entrada. El número de cada fila indica posición, no tiempo de ejecución; el navegador no ejecuta Node ni predice otras versiones.

<iframe src="/assets/interactive/node-queue-order/explorer.html" title="Orden de los callbacks según versión y contexto de Node.js" loading="lazy" style="width:100%;height:1200px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el visor completo](/assets/interactive/node-queue-order/explorer.html). La tabla anterior permite consultar el contraste principal sin usar JavaScript.

Para reproducirlo desde `packages/node-worker-responsiveness`:

```bash
node entry-order.cjs
node entry-order.mjs
node --input-type=module -e "await import('./entry-order.mjs')"
node entry-order-tla.mjs
node --import 'data:text/javascript,' entry-order.mjs
node --test entry-order.test.mjs
# Compara los binarios que tengas instalados; sustituye la segunda ruta:
node compare-versions.mjs "$(command -v node)" /ruta/a/otro/node
```

## Qué hace await con el trabajo que ya ha empezado

`await` suspende la continuación de una función asíncrona hasta que se resuelve o rechaza el valor esperado. Esto permite que el hilo atienda otro trabajo mientras espera, siempre que el hilo no esté ejecutando código síncrono largo.

```js
async function example() {
  const data = await fetch('https://example.com');
  return data.status;
}
```

Este fragmento ilustra la forma de uso; el laboratorio no hace esa petición externa. `fetch` inicia una operación de red y la función continúa después de su resolución. En cambio, envolver un bucle costoso en una función `async` no lo convierte en trabajo paralelo:

```js
async function calculate() {
  for (let i = 0; i < 1_000_000; i++) Math.sqrt(i);
}
```

La duración real depende del motor y de la máquina. El punto es que el bucle se ejecuta de forma síncrona en el hilo que llama a la función, hasta terminar o encontrar un punto que ceda el control.

## Node.js hace más cosas que ejecutar JavaScript en un hilo

El event loop coordina callbacks y operaciones asíncronas con ayuda de **libuv** y del sistema operativo. Algunas tareas utilizan un pool de hilos de libuv; otras operaciones de red se apoyan en mecanismos del sistema operativo. No conviene asumir que toda operación asíncrona usa un hilo del pool ni que el proceso completo tiene un único hilo.

Demasiado trabajo en un callback puede retrasar otras tareas. Una cadena excesiva de microtasks también puede demorar el regreso a otras fases. Para distinguir una espera de un cálculo, el artículo sobre [tiempo de CPU y espera](/posts/node-event-loop-cpu-espera-asincrona) muestra una medición controlada.

## Ejecutar la prueba y seguir con workers

En el repositorio de ejemplos, con Node.js 20 o posterior:

```bash
cd packages/node-worker-responsiveness
node --test ordering.test.mjs starvation.test.mjs entry-order.test.mjs
```

Las pruebas verifican el orden del ejemplo inicial, los contadores de ambas variantes acotadas y los callbacks del contraste de entrada; no miden latencia real ni rendimiento de producción. En la [siguiente entrega](/posts/nodejs-worker-threads-peticiones-cpu) compararemos una petición de cálculo en el hilo principal con otra ejecutada en un worker. Para las carreras lógicas que pueden ocurrir incluso en un solo hilo, consulta también [asincronía y race conditions](/posts/asincronia-nodejs-carreras-concurrencia).
