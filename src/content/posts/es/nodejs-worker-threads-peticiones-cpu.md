---
id: P015-WORKERS
title: 'Worker threads en Node.js: medir cómo un cálculo afecta a otras peticiones'
published: 2026-12-06T13:01:00Z
locale: es
translationKey: nodejs-worker-threads-http-responsiveness
slug: nodejs-worker-threads-peticiones-cpu
draft: true
status: draft
level: intermedio
prerequisites: [P015-PROMISES]
description: 'Ejecuta un servidor HTTP local y compara la latencia observada de una petición ligera durante un cálculo en el hilo principal y en un worker.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [javascript, nodejs, concurrencia, rendimiento]
---

Una petición realiza un cálculo largo y otra solo pregunta si el servicio responde. Si el cálculo ocupa el hilo principal de JavaScript, la segunda petición puede esperar aunque apenas tenga trabajo que hacer.

Vamos a observarlo en un servidor local. Después moveremos el mismo tipo de bucle a un **worker thread** y repetiremos la medición. La comparación ayuda a entender la capacidad de respuesta, pero una muestra no basta para decidir la arquitectura de producción.

## Dos peticiones durante un cálculo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/node-worker-responsiveness) inicia un servidor hijo en un puerto aleatorio de loopback. El proceso de prueba envía una petición de cálculo y espera una señal de inicio por IPC; entonces envía `/ping` y mide cuánto tarda su respuesta.

```text
cliente ── cálculo ──> servidor: bucle en hilo principal ──> respuesta
    └───── /ping ────> espera a que el hilo quede libre ────> pong

cliente ── cálculo ──> servidor ──> worker: bucle ──────────> respuesta
    └───── /ping ────> hilo principal disponible ────────────> pong
```

En ambos casos el bucle trabaja durante aproximadamente 400 ms de reloj. El número de iteraciones puede variar: no se está ejecutando una cantidad idéntica de operaciones ni midiendo el tiempo que tarda una tarea real en completarse. La señal de inicio coordina el experimento, pero no elimina los efectos de planificación.

## Una muestra local

Con Node.js 26.13.1 en Linux, una ejecución produjo:

| Cálculo | Latencia observada de `/ping` |
| --- | ---: |
| Hilo principal | 415 ms |
| Worker nuevo | 2,7 ms |

La medida incluye cliente, red local y planificación. Es una muestra por escenario, sin carga adicional controlada: no es un percentil, un benchmark de throughput ni una promesa de latencia. El resultado sí ilustra que el servidor pudo atender la petición ligera mientras el worker realizaba el bucle en esa ejecución.

```js
const worker = new Worker(new URL('./worker.mjs', import.meta.url), {
  workerData: { durationMs: 400 },
});
worker.on('message', message => {
  if (message.type === 'done') res.end(JSON.stringify(message));
});
```

Este fragmento muestra el mecanismo esencial; el [servidor completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/node-worker-responsiveness/server.mjs) también envía la señal de inicio y maneja errores del worker. El ejemplo crea un worker por petición, algo que no debemos extrapolar a producción sin evaluar su coste.

## Tres repeticiones independientes, sin convertirlas en percentiles

Una ejecución posterior repitió el mismo protocolo tres veces con Node **22.22.0** y Linux **7.0.0-56-generic**. Cada repetición inicia un proceso servidor nuevo y ejecuta primero el escenario del hilo principal y después el del worker:

| Ejecución | Ping con hilo principal | Ping con worker |
| --- | ---: | ---: |
| 1 | 413,8 ms | 3,0 ms |
| 2 | 412,6 ms | 2,2 ms |
| 3 | 413,0 ms | 2,4 ms |

<iframe src="/assets/interactive/node-workers-muestras/explorer.html" title="Tres mediciones locales de respuesta durante trabajo en hilo principal y worker" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/node-workers-muestras/explorer.html). También muestra las iteraciones, que varían porque el trabajo se detiene por tiempo. Los datos son tres observaciones locales; no bastan para estimar un p95 ni para comparar throughput o coste de creación.

La señal de inicio marca que se ha enviado o recibido una notificación en el protocolo del experimento, no proporciona una barrera que garantice cuánto cálculo queda cuando llega `/ping`. La planificación y el orden fijo pueden influir. Para una decisión de capacidad harían falta una carga representativa, trabajo comparable, más muestras, órdenes variados y mediciones de cola, CPU y memoria.

Con el repositorio de ejemplos disponible y el [comprobador](/assets/laboratorios/node-workers-muestras.zip) extraído en la raíz del blog:

```bash
node examples/node-workers-muestras/run.mjs ../luisrc-blog-examples/packages/node-worker-responsiveness
node --test tests/node-workers-muestras.test.mjs
```

Ajusta la ruta al clon local. El comprobador crea procesos propios en loopback y tiene un timeout; la prueba del blog valida estructura y respuestas sin exigir que un escenario gane. El ZIP contiene el ejecutor, mientras que el test y la captura viven en el repositorio del blog.

## Cuándo considerar un worker

Los workers son útiles para operaciones de JavaScript intensivas en CPU. Crear hilos, comunicar datos y coordinar resultados tiene coste; un pool acotado puede ser más apropiado para tareas repetidas. También hay que decidir qué ocurre con la cancelación, la saturación, el tamaño de las colas y un worker que falla.

Para una espera de red ordinaria, las APIs asíncronas de Node suelen ser la primera herramienta. Un worker no elimina el tiempo de respuesta de un servicio remoto. La [documentación de worker threads](https://nodejs.org/api/worker_threads.html) distingue este caso del trabajo intensivo en CPU.

## Ejecutar el experimento

Con Node.js 20 o posterior:

```bash
cd packages/node-worker-responsiveness
node probe.mjs
node --test probe.test.mjs
```

La prueba comprueba que ambos escenarios devuelven `pong`, un número de iteraciones y una latencia no negativa. No exige que un escenario sea más rápido, porque una máquina ocupada o su planificación pueden alterar el resultado. Repite la medición, observa la variación y revisa el código antes de extraer conclusiones. El servidor usa solo loopback y se detiene al terminar el proceso de prueba.
