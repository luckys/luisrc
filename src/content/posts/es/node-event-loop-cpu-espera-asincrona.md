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
```

Las pruebas comprueban el orden de los callbacks y que las medidas sean no negativas. No exigen una duración exacta ni verifican que la diferencia de CPU sea siempre igual. Una ejecución aislada tampoco es un benchmark de throughput o latencia de servidor.

## Qué cambiar cuando el cálculo es real

Convertir una función en `async` no traslada automáticamente su código a otro hilo. Si ejecuta un bucle largo antes del siguiente `await`, ese trabajo sigue ocupando el hilo que atiende los callbacks.

Para un cálculo real podemos dividirlo en fragmentos y ceder el turno entre ellos, o trasladarlo a un worker o proceso. La primera opción puede mejorar la capacidad de respuesta sin usar otro núcleo; la segunda añade costes de comunicación y gestión. Hay que medir la tarea y su carga antes de elegir. La [guía de Node sobre el event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) explica estas alternativas.

Como ejercicio, repite `node compare.mjs` varias veces y anota tanto el orden como las tres medidas. Después compara con una operación de I/O real, sin asumir que todos los tiempos de espera ni todas las implementaciones consumen la misma CPU.

## Referencias

- [Node.js: uso de CPU del proceso](https://nodejs.org/api/process.html#processcpuusagepreviousvalue).
- [Node.js: no bloquear el event loop](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop).
- [Node.js: event loop y timers](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick).
