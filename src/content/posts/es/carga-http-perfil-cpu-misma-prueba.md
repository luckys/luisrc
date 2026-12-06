---
id: PERF-HTTP-CPU
title: 'Carga HTTP y perfil de CPU: cómo relacionar las dos señales sin confundirlas'
published: 2026-10-22T10:05:30Z
locale: es
translationKey: performance-http-load-cpu-profile
author: 'Luis Ramírez Calle'
slug: carga-http-perfil-cpu-misma-prueba
draft: true
status: draft
level: avanzado
prerequisites: [PERF-SATURATION, PERF-CPU]
description: 'Ejecuta una carga HTTP local mientras el mismo proceso recoge perfiles de CPU y aprende a interpretar latencia, errores y trabajo descartado.'
series: 'Medir rendimiento: carga, benchmarks y profiling sin conclusiones falsas'
tags: ['rendimiento', 'k6', 'nodejs', 'cpu-profiling', 'testing']
---

Una prueba de carga muestra que las respuestas tardan más. Un perfil de CPU señala una función que consume tiempo. ¿Están describiendo el mismo problema? Solo podemos relacionarlos si sabemos qué se ejecutó, durante qué intervalo y con qué limitaciones.

En la serie medimos [saturación con un endpoint que espera](/posts/saturacion-stress-testing-admision-recuperacion) y [CPU en un cálculo aislado](/posts/cpu-profiling-nodejs-muestras-cuello-botella). Esos experimentos eran distintos. Ahora ejecutaremos el cálculo dentro de un endpoint HTTP y recogeremos un perfil del mismo proceso durante cada fase de carga.

## Prepara una pregunta que la prueba pueda responder

El servidor Node escucha únicamente en loopback. Cada `GET /work` procesa 5000 registros ficticios y busca sus tasas en un array de 1000 elementos mediante una búsqueda lineal. Devuelve un checksum fijo; k6 comprueba que la respuesta es correcta.

La pregunta es concreta: **¿qué observamos al aumentar la tasa ofrecida mientras el profiler está activo?** No estamos midiendo una API comercial ni comparando bases de datos. El generador y el servidor comparten máquina y no hemos aislado CPU.

En cada fase configuramos `constant-arrival-rate` durante cuatro segundos, con un máximo de 60 usuarios virtuales y timeout HTTP de dos segundos. Cada iteración hace una petición. La tasa indicada es una **intención de inicio**, no una garantía de que k6 consiga iniciarlas todas. [Asignación de VUs en modelos abiertos](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/arrival-rate-vu-allocation/).

## Los resultados observados

En una campaña local del 29 de noviembre de 2026, con Node 26.13.1 y k6 2.3.0 en Linux x64, obtuvimos:

| Tasa configurada | Peticiones registradas | Checks correctos / fallidos | Iteraciones descartadas | p95 de `http_req_duration` |
| --- | ---: | ---: | ---: | ---: |
| 20 iter/s | 81 | 81 / 0 | 0 | 20,2 ms |
| 100 iter/s | 400 | 400 / 0 | 0 | 64,0 ms |
| 300 iter/s | 573 | 507 / 66 | 628 | 2000,2 ms |

<img src="/assets/visuals/performance/http-cpu-campana.svg" alt="p95 de duración HTTP de 20,2, 64 y 2000,2 milisegundos en las tres fases; la última incluye fallos y 628 iteraciones descartadas." width="1000" height="320" loading="lazy" style="width:100%;height:auto" />

En la fase de 300, el p95 está cerca del timeout configurado y aparecen checks fallidos. El resumen archivado no identifica la causa individual de cada fallo. Además, k6 descartó 628 iteraciones porque no había VUs disponibles para iniciarlas según el calendario. Esas iteraciones no son respuestas `500` del servidor: son trabajo que el generador no llegó a lanzar.

## Por qué pueden faltar usuarios virtuales

En este escenario, cada **usuario virtual** (**VU**) ejecuta una iteración a la vez. Mientras espera a que termine, no está disponible para iniciar otra. Si las iteraciones duran más, hacen falta más VUs para mantener la misma tasa de inicio.

Como ejemplo hipotético, imaginemos una tasa sostenida de `300` iteraciones por segundo y una duración **media** de `0,2` segundos por iteración. En condiciones estables, necesitaríamos en torno a `300 × 0,2 = 60` iteraciones simultáneas. Con un máximo de 60 VUs no quedaría margen para variaciones ni para el trabajo adicional del script; si algunos tardan más, k6 puede no encontrar un VU libre cuando toca iniciar otra iteración.

Esa cuenta es una aproximación para entender la relación entre tasa, duración media y concurrencia. **No calcula cuántos VUs necesitó la campaña archivada**: no hemos usado aquí la duración media de sus iteraciones ni medido por separado el coste del generador. Tampoco se debe sustituir la media por el p95 de la tabla y presentar el resultado como concurrencia medida. Para dimensionar el ensayo habría que observar duración, recursos y VUs, y dejar margen para su variabilidad.

`http_req_duration` es la métrica de duración HTTP de k6, no toda la latencia experimentada por un usuario. Los resúmenes incluyen peticiones fallidas. La fase duró solo cuatro segundos y el profiler estaba activo: estos datos muestran degradación en este ensayo, pero no permiten fijar un punto exacto de saturación ni separar con certeza el límite del generador del de la aplicación. [Referencia de métricas de k6](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/).

El timeout también condiciona la lectura del p95: una petición que el cliente abandona no nos dice cuánto habría tardado en completarse si hubiera seguido esperando. Conviene presentar ese percentil junto con los fallos, el timeout y las iteraciones descartadas, no usarlo como una descripción completa de todas las solicitudes que se quisieron ofrecer.

## Qué añade el perfil de CPU

El mismo proceso HTTP inicia el profiler de V8 antes de cada fase y lo detiene después. En la fase de 300, las funciones `calculateSlow` y `findRateSlow` aparecen entre los frames con más tiempo de muestra propio. Es coherente con la carga sintética: cada petición recorre repetidamente las tasas.

```js
await session.post('Profiler.start')
// El generador ejecuta la fase HTTP contra este mismo proceso.
const { profile } = await session.post('Profiler.stop')
```

El perfil incluye el arranque y cierre del generador alrededor de la fase; sus intervalos no coinciden exactamente con todas las ventanas de k6. Una muestra atribuye actividad a un frame, no mide por sí sola cuánto esperó cada cliente. El tiempo total de CPU del proceso tampoco equivale a latencia HTTP y puede incluir trabajo de más de un hilo.

Para facilitar la atribución, iniciamos Node con **`--no-turbo-inlining`**. Ese flag cambia la optimización del runtime y el profiler añade instrumentación. Por ello, estas cifras son diagnósticas: no las compares como si fueran una línea base sin profiler ni recomiendes esa opción para producción. Un perfil con la configuración habitual y una medición separada sin instrumentación serían pasos posteriores antes de atribuir una mejora.

## Reproduce y revisa la evidencia

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/performance-http-profile) conserva un resumen k6 y un archivo `.cpuprofile` por fase, además de un informe con versiones y configuración. Las rutas locales de los perfiles se han sustituido por rutas genéricas; no contienen datos de clientes.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir packages/performance-lab tools:install
node packages/performance-http-profile/run.mjs
node --test packages/performance-http-profile/evidence.test.mjs
```

El instalador del laboratorio hermano descarga el binario oficial de k6 y comprueba su hash. El experimento solo acepta el servidor local que él mismo arranca. Al repetirlo sobrescribe los resultados archivados y es normal obtener otros valores por CPU, planificación, caché y carga de la máquina. Consulta el README para los requisitos y límites.

El test de evidencia comprueba que los resúmenes y perfiles corresponden a las cifras del informe. **No repite la carga** ni valida una capacidad mínima. Los archivos de k6 son resúmenes agregados, no una traza individual de todas las peticiones.

## Siguiente paso: cambiar una cosa y volver a medir

El perfil sugiere investigar las búsquedas repetidas. Antes de sustituirlas por un índice en memoria, hay que comprobar que ambas versiones calculan el mismo resultado; después, repetir una campaña comparable y medir sin profiler. La serie ya explora esa equivalencia y el coste de construir el índice en [microbenchmarks y warmup](/posts/microbenchmarks-warmup-reproducibilidad-typescript).

También convendría separar generador y servidor, probar más tasas y ventanas, registrar recursos de ambos y repetir la medición. Nada de eso convierte automáticamente una cifra local en un objetivo de producción: habría que usar una carga y unas dependencias representativas.

## Referencias

- [k6: asignación de VUs para arrival rate](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/arrival-rate-vu-allocation/).
- [k6: referencia de métricas](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/).
- [Node.js: Inspector](https://nodejs.org/api/inspector.html).
