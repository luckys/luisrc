---
id: "P164-GPU"
title: "Inferencia en GPU: batches, memoria y cómo medir el rendimiento"
published: "2026-12-02T13:00:00Z"
locale: "es"
translationKey: "gpu-inference-batching-memory-profiling"
slug: "inferencia-gpu-batching-memoria-profiling"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P105", "P161-SERVING", "P163-OPTIMIZATION"]
description: "Mide latencia y rendimiento por batch y aprende a investigar cómputo, memoria y transferencias en GPU."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["gpu", "cuda", "inferencia", "mlops"]
---

Una GPU puede procesar muchas operaciones a la vez, pero trasladar un modelo a ella no garantiza respuestas más rápidas. Si cada petición espera a formar un batch o los datos viajan continuamente entre CPU y GPU, la espera puede comerse parte de la mejora.

Para tomar una decisión necesitamos dos medidas distintas: cuánto tarda una petición y cuánto trabajo completa el sistema por segundo. Vamos a ver qué ocurre al variar el batch de una capa sintética en la misma GPU y a identificar lo que esa prueba no nos cuenta.

## De la solicitud al resultado

En un servicio típico, la CPU recibe y prepara los datos. Después se transfieren a la memoria de la GPU, se ejecutan uno o varios **kernels** y se recupera la salida para construir la respuesta.

```text
petición → CPU: preprocesar → copiar a GPU → kernels → copiar resultado → respuesta
                              └────────── tiempo de GPU ──────────┘
```

**CUDA** es la plataforma de NVIDIA para programar su hardware. Un kernel se ejecuta mediante muchos threads organizados en bloques; estos acceden a distintos niveles de memoria. El detalle importa porque una operación puede esperar a que lleguen datos, limitarse por capacidad de cómputo o desaprovechar el dispositivo al lanzar muy poco trabajo.

La GPU tiene memoria propia, a menudo llamada **VRAM**. Los pesos, las entradas, las activaciones y las reservas del runtime compiten por ese espacio. Un batch mayor puede agotar memoria aunque cada solicitud individual quepa. También hay que contar memoria temporal y dejar margen para otras tareas.

## Copiar datos también cuesta tiempo

La CPU y la GPU suelen tener memorias separadas. Copiar entradas y resultados cuesta tiempo y puede obligar a esperar. Mantener datos intermedios en GPU y agrupar transferencias pequeñas puede ayudar, pero hay que medir el recorrido completo: una optimización del kernel no elimina por sí sola la preparación de datos ni la red.

Las operaciones CUDA pueden ser asíncronas respecto a la CPU. Por eso, rodear un lanzamiento con un reloj de CPU sin sincronizar puede medir solo cuánto tarda en encolarse. Los **eventos CUDA** permiten medir intervalos de trabajo en el dispositivo; para latencia de servicio también necesitamos un reloj de extremo a extremo con sincronización apropiada.

Las transferencias asíncronas y su posible solapamiento dependen del dispositivo, los streams, las dependencias y, en ciertos casos, la memoria del host fijada (*pinned memory*). No basta con añadir una opción asíncrona para garantizar el solapamiento. La [guía de NVIDIA](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html) describe estas condiciones.

## Batch, latencia y throughput

Un **batch** agrupa varias entradas para procesarlas juntas. Un batch mayor puede aprovechar mejor el hardware y repartir el coste de lanzamiento entre más elementos. Sin embargo, en un servicio también puede aumentar la espera para reunir solicitudes y el consumo de memoria.

```text
throughput estimado = elementos del batch / tiempo del batch
latencia de la petición = espera en cola + preparación + ejecución + respuesta
```

Si un batch de 8 tarda 4 ms en ejecutarse, la división da una referencia de 2.000 elementos por segundo para esa duración aislada. No significa que una petición individual tarde 0,5 ms: sus elementos esperan a que termine el batch y pueden haber esperado antes en la cola. Tampoco incluye otros costes del servicio.

## Precisión mixta y memoria de LLM

La **mixed precision** combina tipos numéricos, como FP32 y FP16 o BF16, en diferentes partes de la ejecución. Según el hardware y el modelo puede reducir memoria o acelerar operaciones, pero también cambia el redondeo y el rango disponible. Algunas operaciones necesitan mayor precisión o acumulaciones de otro tipo. Comprueba salidas y calidad con datos representativos; el [artículo sobre cuantización](/posts/optimizacion-modelos-onnx-cuantizacion-destilacion) explica el compromiso entre precisión y coste.

En un LLM autoregresivo, el **KV-cache** conserva claves y valores calculados en las capas de atención para reutilizarlos al generar tokens posteriores. Así se evita repetir parte del cálculo del contexto anterior. La contrapartida es que la memoria ocupada crece con el contexto y las secuencias activas, entre otros factores. Se pueden aplicar estrategias como offloading o limitar el contexto, pero pueden cambiar la latencia o el comportamiento. La [documentación de Transformers](https://huggingface.co/docs/transformers/en/cache_explanation) muestra el mecanismo por capa.

## Laboratorio: la misma capa con cuatro batches

En una **NVIDIA GeForce RTX 5070 Laptop GPU**, compilamos con CUDA 12.0 un kernel didáctico de capa densa `1024 → 1024` seguido de ReLU. Los pesos y entradas son constantes; comprobamos que todas las salidas valgan aproximadamente `1`. No es un modelo entrenado ni usa una multiplicación de matrices optimizada como las bibliotecas de producción.

Después de 50 ejecuciones de calentamiento medimos 500 lanzamientos por batch con eventos CUDA. Entradas y pesos ya estaban en la GPU. El siguiente fragmento resume cómo se mide cada ejecución:

```cpp
cudaEventRecord(start);
dense<<<blocks, 256>>>(device_input, device_weights, device_output, batch);
cudaEventRecord(end);
cudaEventSynchronize(end);
cudaEventElapsedTime(&milliseconds, start, end);
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/gpu-inference) comprueba además errores CUDA y el resultado. Estos son los valores de una ejecución:

| Batch | Tiempo p50 del kernel | Tiempo p95 del kernel | Elementos/s estimados con p50 |
| ---: | ---: | ---: | ---: |
| 1 | 0,119 ms | 0,122 ms | 8.380 |
| 8 | 0,124 ms | 0,126 ms | 64.750 |
| 32 | 0,442 ms | 0,474 ms | 72.380 |
| 128 | 1,757 ms | 2,270 ms | 72.865 |

La estimación divide el tamaño del batch por su mediana; no es una prueba sostenida de throughput. Entre 32 y 128 apenas cambia esa estimación, mientras la mediana por batch aumenta. Esto ilustra un compromiso para **este kernel** y esta ejecución, no un tamaño óptimo general. Los tiempos excluyen asignación, transferencias, cola, red e inicialización; la GPU compartía el entorno gráfico del equipo. La carga y la temperatura pueden cambiar los resultados.

### El tiempo para llenar el batch también cuenta

Para ver el efecto de la cola, simulemos ocho peticiones que llegan a intervalos exactos de `1 ms`, desde `t = 0` hasta `t = 7 ms`. Suponemos un único dispositivo libre, orden FIFO y batches de tamaño fijo. Como tiempo de ejecución usamos siempre la mediana del kernel archivada para cada tamaño: `0,119328 ms` para batch 1 y `0,123552 ms` para batch 8.

```text
llegadas:    0    1    2    3    4    5    6    7 ms
batch 1:     cada petición se procesa al llegar
batch 8:     primera espera ────────────────────┘ kernel ─→ respuesta común
```

| Política simulada | Latencia de la primera petición | Latencia de la última | p95 de las ocho |
| --- | ---: | ---: | ---: |
| Batch 1 | 0,119328 ms | 0,119328 ms | 0,119328 ms |
| Batch 8 completo | 7,123552 ms | 0,123552 ms | 7,123552 ms |

La primera petición del batch 8 espera `7 ms` a que llegue la última y después el tiempo supuesto de kernel. Con solo ocho observaciones, el p95 por *nearest rank* es simplemente la mayor latencia; no es una estimación estable de un percentil de producción. En esta simulación no hay tiempos de transferencia, preparación, red ni variación de ejecución. La mediana medida en GPU se reutiliza como una constante: **los tiempos de petición de la tabla son simulados**, no se midieron en la GPU ni en un servidor.

```bash
python3 packages/gpu-inference/fifo_batches.py
python3 -m unittest discover -s packages/gpu-inference -p test_fifo_batches.py -v
```

El ejercicio exige batches completos; si no llegan suficientes solicitudes, no modela un timeout ni una respuesta parcial. Un servidor real puede limitar la espera y ejecutar batches incompletos, además de gestionar varias instancias y colas. La [documentación del batching dinámico de Triton](https://docs.nvidia.com/deeplearning/triton-inference-server/user-guide/docs/user_guide/batcher.html) describe estas opciones. Para elegir una política hacen falta las llegadas y los tiempos de servicio de todos los tamaños relevantes, medidos bajo carga representativa.

## Cómo encontrar el cuello de botella

Antes de modificar el sistema, mide por separado preprocesamiento, espera en cola, transferencias, kernels y postprocesamiento. Usa un profiler para observar qué operaciones consumen tiempo, si hay huecos entre kernels y si el acceso a memoria o el cómputo parece limitar el trabajo. Las métricas agregadas de utilización por sí solas no explican la causa.

Cambia una variable cada vez: tamaño de batch, precisión o política de copias. Repite con entradas y concurrencia representativas y registra p50, p95, throughput sostenido, memoria máxima y errores de calidad. Si formar batches mejora el rendimiento pero incumple el límite de latencia, una ventana máxima de espera o batches más pequeños pueden ser una mejor elección.

El [laboratorio y sus instrucciones](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/gpu-inference) incluyen el código, las condiciones y la salida registrada. Para un despliegue real, repite la prueba con el modelo y el hardware previstos y contrástala con mediciones de extremo a extremo.
