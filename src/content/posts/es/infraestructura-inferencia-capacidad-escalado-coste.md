---
id: "P165-CAPACITY"
title: "Infraestructura de inferencia: capacidad, escalado y coste por predicción"
published: "2026-12-03T13:00:00Z"
locale: "es"
translationKey: "inference-infrastructure-capacity-scaling-cost"
slug: "infraestructura-inferencia-capacidad-escalado-coste"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P050", "P064", "P066", "P161-SERVING", "P164-GPU"]
description: "Diseña un servicio de inferencia con colas limitadas, capacidad medible y costes explícitos."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "inferencia", "escalabilidad", "costes"]
---

Un modelo responde rápido en una prueba aislada, pero durante un pico las solicitudes empiezan a esperar. Añadir más réplicas parece la solución, hasta que descubrimos que necesitan tiempo para arrancar o que no hay GPU disponible.

Diseñar capacidad consiste en relacionar la carga, el tiempo de respuesta y el coste bajo condiciones concretas. En esta entrega construiremos una estimación sencilla y veremos qué ocurre cuando el escalado llega después del pico.

## De la petición al worker de inferencia

Un servicio puede separar la recepción de solicitudes del proceso que ejecuta el modelo:

```text
cliente → API / admisión → cola limitada → workers con modelo → respuesta
              │                  │                 │
       rechazo o espera     edad y tamaño     GPU, memoria, latencia
```

La API valida la entrada y aplica límites. La cola absorbe variaciones breves; los **workers** cargan una versión identificable del modelo y procesan el trabajo. Según el caso, el cliente espera una respuesta o consulta un resultado asíncrono. En ambos diseños debe existir una política de timeout y una manera clara de informar sobre fallos.

Un contenedor ayuda a empaquetar runtime y dependencias, pero no crea capacidad GPU por sí mismo. Hay que reservar recursos, proporcionar drivers y bibliotecas compatibles, cargar el artefacto de confianza y comprobar que el worker está preparado antes de enviarle tráfico. Las sondas deben reflejar disponibilidad real del modelo, no solo que el proceso esté vivo.

## Capacidad: empieza con una hipótesis y mídela

Supongamos que una réplica procesa de forma sostenida 50 solicitudes por segundo con la mezcla de entradas y el límite de latencia deseados. Si esperamos 120 solicitudes por segundo, una primera aproximación es:

```text
réplicas mínimas = techo(tasa de llegada / tasa sostenible por réplica)
                 = techo(120 / 50) = 3
```

Tres réplicas ofrecen una capacidad nominal de 150/s en esa hipótesis. Operar cerca del límite deja poco margen para variaciones, reinicios o entradas más costosas; la latencia puede crecer aunque el promedio de llegadas sea inferior al máximo. La tasa sostenible debe obtenerse con una prueba representativa, incluyendo batching, preprocesamiento y restricciones de latencia. Los resultados de un kernel aislado como el de la [entrega sobre GPU](/posts/inferencia-gpu-batching-memoria-profiling) no bastan para dimensionar un servicio.

La capacidad tampoco siempre crece linealmente: varios workers pueden competir por memoria, ancho de banda o la misma GPU. Para LLM, la longitud de entrada y salida y el KV-cache cambian mucho el coste de cada solicitud. Segmentar por tipo de trabajo suele informar mejor que usar una única media.

## Planificación de GPU y autoscaling

En Kubernetes, un scheduler coloca pods según los recursos anunciados y disponibles; una GPU debe estar expuesta al clúster por la integración correspondiente. Pedir una GPU en un pod no garantiza que exista una libre ni que el nodo arranque de inmediato. También hay que considerar memoria, afinidad, límites de cuota, disponibilidad por zona y el tiempo de descarga y calentamiento del modelo. Un worker puede estar creado pero no preparado para servir.

El **Horizontal Pod Autoscaler** ajusta réplicas de una carga a partir de métricas configuradas. La utilización de CPU puede ser una señal insuficiente para un servicio que espera GPU; la edad de la cola, solicitudes pendientes o carga por réplica pueden aportar información adicional si se recogen y adaptan correctamente. La [documentación de Kubernetes](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/) detalla el controlador y sus métricas.

El escalado necesita tiempo: recoger métricas, tomar la decisión, conseguir recursos y preparar réplicas. Una capacidad mínima y margen para picos pueden proteger el servicio durante ese intervalo. Limitar el ritmo de reducción y usar ventanas de estabilización ayuda a evitar oscilaciones, a costa de mantener recursos activos durante más tiempo.

## Una cola no crea capacidad

Si las llegadas superan de forma sostenida a los trabajos completados, la cola crece. Conviene limitar su tamaño y su edad máxima para evitar acumular solicitudes que ya no cumplirán su objetivo de respuesta. Ante saturación se puede rechazar pronto con un error recuperable, reducir la carga admitida o degradar una funcionalidad si el producto lo permite: esas decisiones forman parte del **backpressure**.

Los clientes deben limitar los reintentos, utilizar espera con variación y respetar las indicaciones del servicio. Reintentar inmediatamente cada rechazo puede amplificar la sobrecarga. En tareas con efectos externos, además, la idempotencia evita que una repetición produzca resultados duplicados.

## Laboratorio: un pico y una reacción tardía

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/inference-capacity) simula 180 intervalos de un segundo. Sus cifras son hipótesis didácticas, no una medición de la GPU anterior:

- Cada worker completa hasta **50 solicitudes/s**; la cola conserva hasta **1.000** pendientes al finalizar cada intervalo.
- Llegan **60/s**, salvo durante el pico de los segundos 60 a 119, cuando llegan **200/s**.
- Hay **2 workers** hasta el segundo 89, **4** entre el 90 y el 149 y de nuevo **2** a partir del 150. Este calendario está fijado a mano para representar una reacción tardía; no simula un controlador real.
- En cada intervalo se procesa el trabajo disponible, se conservan hasta 1.000 solicitudes restantes y se rechaza el exceso.

![Gráfica de la cola: alcanza 1.000 solicitudes durante el pico y se vacía después](/assets/visuals/inference-capacity/queue.svg)

El cálculo central es deliberadamente pequeño:

```python
available = backlog + arrivals
completed = min(available, workers * rate)
after_service = available - completed
queued = min(after_service, queue_limit)
rejected = after_service - queued
```

Este orden es una simplificación por intervalos: no representa el instante de llegada de cada solicitud ni calcula su latencia individual. El código completo valida entradas y conserva un registro por segundo. Las pruebas comprueban, entre otras cosas, que los trabajos no desaparecen del balance.

| Resultado de la simulación | Valor |
| --- | ---: |
| Solicitudes recibidas | 19.200 |
| Completadas | 17.200 |
| Rechazadas | 2.000 |
| Pendientes al terminar | 0 |
| Tiempo acumulado de workers | 480 segundos |

Durante los primeros 30 segundos del pico solo hay capacidad para 100/s. La cola crece hasta su límite y después se rechaza el exceso. Cuando llegan los cuatro workers, su capacidad nominal iguala las 200 llegadas por segundo: la cola deja de crecer, pero tampoco se vacía. Una vez termina el pico, la capacidad sobrante permite procesarla.

Puedes cambiar el retraso con el que llegan los dos workers adicionales y comparar la cola y los rechazos. La retirada vuelve a producirse en el segundo 150; las demás hipótesis son las mismas que en la tabla. El visor no simula un autoscaler ni calcula la latencia individual de las solicitudes.

<iframe src="/assets/interactive/inference-capacity/explorer.html" title="Simulación interactiva de cola y retraso del escalado" loading="lazy" style="width:100%;height:900px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la simulación en una pestaña](/assets/interactive/inference-capacity/explorer.html).

## Coste por predicción: incluye lo que realmente pagas

Si suponemos **2 USD por worker-hora**, únicamente como precio de ejemplo, los 480 segundos acumulados cuestan unos **0,267 USD**. Divididos entre 17.200 predicciones completadas dan aproximadamente **0,0000155 USD por predicción**, o **0,0155 USD por cada 1.000**.

Ese cálculo no incluye almacenamiento, red, CPU de la API, observabilidad, réplicas de reserva, impuestos ni mínimos de facturación. Tampoco asigna coste a las solicitudes rechazadas o reintentadas. Para presupuestar, usa precios contractuales, horas facturables y volumen real, y calcula un rango para distintos niveles de utilización. Un worker casi vacío sigue costando dinero; uno saturado puede incumplir el objetivo de servicio.

### Comparar coste y rechazos juntos

Con la misma carga y el mismo precio hipotético, podemos comparar el retraso de 30 segundos con otro escenario en el que los dos workers adicionales están listos justo al comenzar el pico:

| Capacidad adicional lista | Completadas | Rechazadas | Segundos de worker | Coste hipotético de workers |
| --- | ---: | ---: | ---: | ---: |
| 30 s después del pico | 17.200 | 2.000 | 480 | 0,2667 USD |
| Al comenzar el pico | 19.200 | 0 | 540 | 0,3000 USD |

En este modelo, tener capacidad antes añade `60` segundos de worker y unos `0,0333 USD`, mientras permite completar `2.000` solicitudes más. El coste medio por mil completadas cambia de aproximadamente `0,01550` a `0,01563 USD`: mirar solo ese promedio favorecería ligeramente el escenario que rechaza trabajo, sin reflejar la experiencia de las 2.000 solicitudes perdidas.

```bash
node packages/inference-capacity/compare-scaling.mjs
node --test packages/inference-capacity/test_compare_scaling.mjs
```

El segundo escenario presupone que los workers están disponibles y preparados exactamente al inicio del pico; no demuestra que un autoscaler pueda arrancarlos instantáneamente. Ambos mantienen la retirada en el segundo 150 y facturan solo los segundos de worker simulados. La diferencia no incluye el coste de capacidad reservada antes del pico, reintentos, penalizaciones, tráfico variable ni costes fijos. Es una comparación de hipótesis que ayuda a formular una decisión, no un presupuesto ni una garantía de servicio.

## Qué comprobar antes de ponerlo en producción

Repite el ensayo con tráfico representativo y mide p95 y p99 de extremo a extremo, edad de la cola, rechazos, errores, tiempo hasta que una réplica está lista y coste por trabajo completado. Prueba también la pérdida de un worker y la ausencia de GPU disponible. Una política útil debe proteger la latencia y la disponibilidad incluso durante el tiempo que tarda en llegar capacidad adicional.

El [código, las pruebas y la línea temporal](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/inference-capacity) permiten cambiar las hipótesis. El siguiente paso es contrastarlas con un servicio real: esta simulación no demuestra que una configuración concreta cumpla un SLO.
