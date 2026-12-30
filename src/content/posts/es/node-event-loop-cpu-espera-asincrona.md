---
id: COMPUTING-CPU-WAIT
title: 'Tiempo de reloj y CPU en Node.js: comparar un cálculo con una espera'
published: 2026-10-18T02:02:30Z
locale: es
translationKey: computing-node-cpu-wait-event-loop
slug: node-event-loop-cpu-espera-asincrona
draft: true
status: draft
math: false
level: intermedio
prerequisites: [P003]
description: 'Mide un cálculo síncrono y una espera asíncrona en procesos aislados para distinguir tiempo transcurrido, CPU y disponibilidad del event loop.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes: del proceso al navegador'
tags: [computacion, nodejs, event-loop, cpu, rendimiento]
---

Una operación tarda 80 ms. ¿Ha tenido ocupado un núcleo todo ese tiempo? No podemos saberlo solo con el reloj. Esos 80 ms pueden incluir cálculo, esperas, planificación y trabajo de otros hilos del proceso.

En [procesos, hilos y memoria virtual](/posts/procesos-hilos-memoria-virtual-bloqueos) observamos cómo un bucle síncrono retrasa un timer. Aquí resolvemos el ejercicio que quedó pendiente: comparar ese bucle con una espera asíncrona de duración parecida y medir las dos situaciones.

## Qué vamos a medir

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/event-loop-cpu-wait) ejecuta cada escenario en un proceso hijo independiente. Dentro de cada hijo:

1. Registramos el tiempo transcurrido y la CPU acumulada al empezar.
2. Programamos un callback para aproximadamente 10 ms después.
3. Ejecutamos un bucle síncrono acotado a unos 80 ms o esperamos un timer de 80 ms.
4. Anotamos el orden de los eventos y calculamos las diferencias de reloj y CPU.

La medición empieza **dentro del hijo**, así que no incluye el tiempo que tarda el proceso padre en crearlo. Cada escenario se ejecuta una vez en la muestra mostrada. La espera es otro timer: no estamos midiendo una petición HTTP ni demostrando que la misma tarea de cálculo haya terminado sin usar CPU.

<img src="/assets/visuals/event-loop-cpu-wait/timeline.svg" alt="En el escenario síncrono el callback del timer se ejecuta después del trabajo; durante la espera asíncrona se ejecuta antes de que termine la espera." width="920" height="380" loading="lazy" style="width:100%;height:auto" />

[Ampliar el esquema](/assets/visuals/event-loop-cpu-wait/timeline.svg).

## Un resultado local, dos comportamientos

Esta tabla resume la [ejecución archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/event-loop-cpu-wait/results.json), redondeada a dos decimales. La CPU suma tiempo de usuario y de sistema del proceso, convertidos de microsegundos a milisegundos.

| Escenario | Tiempo transcurrido | CPU del proceso | Orden observado |
| --- | ---: | ---: | --- |
| Bucle síncrono | 80,19 ms | 85,68 ms | Inicio, fin, timer |
| Espera asíncrona | 79,53 ms | 0,27 ms | Inicio, timer, fin |

Los tiempos de reloj son parecidos en esta ejecución, pero describen trabajos distintos. El bucle mantiene ocupado el hilo JavaScript hasta terminar; el callback del timer tiene que esperar. En la otra variante, `await` cede el turno mientras el timer de 80 ms está pendiente y el callback de 10 ms puede ejecutarse durante esa espera.

Los números pueden cambiar con el runtime, la máquina y la carga. Los timers indican cuándo un callback **puede** quedar listo, no una cita exacta para ejecutarse. En particular, el resultado de 79,53 ms no significa que se garantice que una espera de 80 ms termine antes ni después de una cifra fija.

## Tiempo de reloj y tiempo de CPU responden preguntas diferentes

`performance.now()` mide tiempo transcurrido con un reloj adecuado para intervalos. `process.cpuUsage()` informa CPU de usuario y de sistema del **proceso completo**. Node devuelve esas cantidades en microsegundos; el ejemplo las divide entre 1.000.

Si varios hilos del proceso ejecutan trabajo en paralelo, su CPU acumulada puede superar el tiempo transcurrido. Por eso los 85,68 ms de CPU frente a 80,19 ms de reloj no son, por sí solos, un error. Tampoco atribuyen todo ese tiempo al bucle JavaScript: la medición incluye otros hilos y actividad del runtime. La [documentación de Node](https://nodejs.org/api/process.html#processcpuusagepreviousvalue) describe las unidades y el alcance.

## Un event loop bloqueado puede consumir poca CPU

La comparación anterior contrapone cálculo síncrono y un timer asíncrono. Falta un tercer caso: una operación que **bloquea el hilo sin mantenerlo calculando**. Para reproducirlo, el [segundo experimento](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/event-loop-cpu-wait/elu-probe.mjs) utiliza `Atomics.wait` con un límite de 80 ms en el hilo principal de Node. Nadie envía una notificación, por lo que la espera termina por timeout.

Es una herramienta para el experimento, no una recomendación para un servidor. Algunas plataformas, en particular el hilo principal de un navegador, no permiten esa espera bloqueante; el comportamiento aquí se observó en Node. La [referencia de `Atomics.wait`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/wait) describe sus resultados y restricciones.

Además de reloj y CPU del proceso, medimos **event loop utilization** (ELU). Node informa tiempo `active` y `idle` del event loop y calcula una proporción. Simplificando:

```text
ELU = tiempo activo / (tiempo activo + tiempo inactivo)
```

«Activo» aquí significa que el bucle no está esperando en su proveedor de eventos; no equivale a instrucciones ejecutadas por la CPU. Una espera síncrona puede impedir que el bucle avance y contarse como activa aunque el hilo esté bloqueado. La [documentación de `eventLoopUtilization`](https://nodejs.org/api/perf_hooks.html#performanceeventlooputilizationutilization1-utilization2) distingue explícitamente ELU de utilización de CPU.

![Comparación de CPU y utilización del event loop para tres esperas](/assets/visuals/event-loop-cpu-wait/elu-comparison.svg)

En la primera de tres repeticiones locales con Node 26.15.1 en Linux x64 se observó:

| Escenario | Reloj | CPU del proceso | ELU | Timer previsto a 10 ms: ejecución observada |
| --- | ---: | ---: | ---: | ---: |
| Bucle síncrono | 80,74 ms | 94,82 ms | 100 % | 80,56 ms |
| `Atomics.wait` síncrono | 80,99 ms | 0,88 ms | 100 % | 80,84 ms |
| Timer asíncrono | 80,31 ms | 1,12 ms | 1,2 % | 10,66 ms |

El timer observado se programó antes del trabajo; la columna indica el tiempo transcurrido hasta su callback, no una medición de red. En el bucle y la espera síncrona el callback no puede ejecutarse mientras el hilo principal sigue dentro de esa operación. En el timer asíncrono, el bucle puede atender el callback corto durante la espera.

La diferencia clave aparece entre los dos últimos casos: ambos consumieron poca CPU de proceso en esta captura, pero solo el timer asíncrono dejó al event loop libre para procesar el callback durante la espera. ELU alta puede ser una pista de bloqueo o trabajo prolongado; por sí sola no dice cuál es la causa, cuánto tardan las solicitudes ni qué porcentaje de CPU usa un hilo.

El comparador ejecutó tres repeticiones por escenario, en orden rotado, con un proceso hijo nuevo para cada una. En las tres esperas síncronas archivadas, la CPU de proceso estuvo entre 0,81 y 0,92 ms y la ELU se redondeó al 100 %. Son **nueve observaciones locales**, no un benchmark de producción ni una demostración de que toda espera bloqueante se comporte igual. La captura incluye el entorno y cada medición; no simula disco, red ni un servidor bajo carga.

La medición comienza después de un `setImmediate`, cuando el event loop ya ha arrancado, y toma el delta tras otro turno para evitar leer los contadores antes de que el bucle haya progresado. Incluye la pequeña sobrecarga de esos callbacks finales, pero excluye el arranque del proceso hijo. `process.cpuUsage()` sigue sumando todos los hilos del proceso, no únicamente el hilo JavaScript.

## Reproduce la comparación

El núcleo de [probe.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/event-loop-cpu-wait/probe.mjs) selecciona uno de los dos comportamientos:

```js
if (mode === 'busy') {
  const until = performance.now() + 80
  while (performance.now() < until) { /* bloqueo deliberado y acotado */ }
} else {
  await new Promise(resolve => setTimeout(resolve, 80))
}
```

El archivo completo programa antes el timer de observación y registra el orden. Ejecuta el ejemplo desde el repositorio de laboratorios:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/event-loop-cpu-wait
node compare.mjs
node --test probe.test.mjs
node elu-compare.mjs
node --test elu-probe.test.mjs
```

Las seis pruebas de ambos experimentos comprueban el orden de los callbacks, la finalización de la espera y que las medidas sean válidas. No exigen una duración exacta ni verifican que la diferencia de CPU sea siempre igual. Una ejecución aislada tampoco es un benchmark de throughput o latencia de servidor.

## Qué cambiar cuando el cálculo es real

Convertir una función en `async` no traslada automáticamente su código a otro hilo. Si ejecuta un bucle largo antes del siguiente `await`, ese trabajo sigue ocupando el hilo que atiende los callbacks.

Para un cálculo real podemos dividirlo en fragmentos y ceder el turno entre ellos, o trasladarlo a un worker o proceso. La primera opción puede mejorar la capacidad de respuesta sin usar otro núcleo; la segunda añade costes de comunicación y gestión. Hay que medir la tarea y su carga antes de elegir. La [guía de Node sobre el event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) explica estas alternativas.

Como ejercicio, repite `node elu-compare.mjs` y compara la CPU, la ELU y el orden del timer con la [captura archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/event-loop-cpu-wait/elu-results.json). Después compara con una operación de I/O real, sin asumir que todos los tiempos de espera ni todas las implementaciones consumen la misma CPU.

## Referencias

- [Node.js: uso de CPU del proceso](https://nodejs.org/api/process.html#processcpuusagepreviousvalue).
- [Node.js: no bloquear el event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop).
- [Node.js: event loop y timers](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick).
