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

Para entender cuándo puede continuar otra tarea, vamos a seguir un ejemplo pequeño de código síncrono, una promesa y un timer. Después mediremos una petición HTTP mientras se ejecuta un cálculo.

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
node --test ordering.test.mjs starvation.test.mjs
```

Las pruebas verifican el orden del ejemplo inicial y los contadores de ambas variantes acotadas; no miden latencia real ni rendimiento de producción. En la [siguiente entrega](/posts/nodejs-worker-threads-peticiones-cpu) compararemos una petición de cálculo en el hilo principal con otra ejecutada en un worker. Para las carreras lógicas que pueden ocurrir incluso en un solo hilo, consulta también [asincronía y race conditions](/posts/asincronia-nodejs-carreras-concurrencia).
