---
id: ML-THRESHOLD-CAPACITY
title: 'Elegir un umbral de ML cuando hay un límite de revisiones'
published: 2026-10-18T01:07:30Z
locale: es
translationKey: ml-threshold-review-capacity
slug: umbrales-costes-capacidad-revision-ml
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P093]
description: 'Compara umbrales con costes ficticios y capacidad limitada, y entiende qué ocurre cuando varias predicciones empatan.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, metricas, precision, recall, evaluacion]
---

Un detector de retrasos podría enviar ocho casos a revisión, pero el equipo solo puede atender tres. El umbral que produce el menor coste calculado sin límite deja de ser una opción viable en ese lote.

En [el artículo sobre métricas de ML](/posts/metricas-ml-precision-recall-auc-errores) vimos que bajar el umbral puede aumentar el recall y la carga de trabajo. Ahora vamos a convertir esa restricción en una comparación concreta. Los datos y costes son inventados: el objetivo es entender la decisión, no recomendar un umbral para un producto.

## De score a alerta y de alerta a coste

Suponemos que un modelo ya asignó un **score** a cada caso de validación. Enviamos a revisión los casos con score mayor o igual que el umbral. La clase positiva significa «el envío realmente llegó con retraso».

Usamos dos costes en unidades ficticias:

- Una **falsa alarma** (**FP**) cuesta 1: revisamos un caso que no tenía retraso.
- Un **retraso no alertado** (**FN**) cuesta 10: no enviamos a revisión un caso que sí tenía retraso.

El coste calculado es `FP × 1 + FN × 10`. Es una simplificación: supone costes constantes, que la capacidad se mide en número de casos y que no existe otro coste por revisar. En la práctica habría que validar esas hipótesis con las personas responsables del proceso.

## Primero descarta los umbrales que no caben

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/threshold-review-capacity) usa diez predicciones con cinco retrasos reales. Prueba los umbrales que cambian la selección, además de una opción sin alertas. Entre los que cumplen la capacidad, elige el de menor coste observado.

<img src="/assets/visuals/threshold-review-capacity/decision.svg" alt="En validación se calcula el coste y el número de alertas de cada umbral; se descartan los que exceden la capacidad, se selecciona el de menor coste restante y se evalúa después en datos reservados." width="880" height="430" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/threshold-review-capacity/decision.svg).

| Capacidad en este lote | Umbral elegido | Alertas | TP | FP | FN | Coste ficticio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 0,88 | 3 | 2 | 1 | 3 | 31 |
| 5 | 0,80 | 5 | 3 | 2 | 2 | 22 |
| 10 | 0,55 | 8 | 5 | 3 | 0 | 3 |

Con capacidad tres, la opción de 0,55 generaría ocho alertas y queda descartada aunque su coste observado sea menor. El umbral 0,88 revisa tres casos y deja fuera tres retrasos: su coste es `1 + 3 × 10 = 31`.

Esta comparación es **empírica**. Los diez casos son demasiado pocos para estimar resultados fiables y los costes no son dinero real. El mejor umbral de esta tabla puede no ser el mejor para otros datos.

## Un umbral fijo no garantiza la capacidad futura

La restricción anterior se comprueba sobre un lote conocido de validation. Si mañana entran más casos o cambian los scores, el umbral 0,88 podría producir más de tres alertas. Hay que medir la carga a lo largo del tiempo y prever qué hacer cuando supera la capacidad.

Una alternativa es revisar los **K scores más altos** de cada periodo. Eso limita la cantidad seleccionada para ese periodo, aunque implica decisiones adicionales: duración de la cola, casos que no esperan y cómo ordenar empates. También puede obligar a revisar casos de baja prioridad en un día tranquilo si se interpreta K como obligación en vez de máximo.

Una política puede combinar un score mínimo con un máximo de K. Es una política distinta de un umbral fijo y debe evaluarse como tal, incluyendo las consecuencias para los casos que quedan fuera.

## Los empates también forman parte de la política

Imagina dos casos con score 0,80 y capacidad para uno. Una regla `score >= 0,80` selecciona los dos; una regla con umbral superior a 0,80 deja fuera a ambos. Un umbral por sí solo no permite elegir exactamente uno de ellos.

El laboratorio selecciona todos los casos empatados o ninguno y descarta las opciones que exceden la capacidad. Una política top-K podría romper empates con una regla definida de antemano, por ejemplo una clave estable. Conviene analizar si esa regla introduce esperas o diferencias injustificadas entre grupos; no debe depender del orden accidental de una consulta.

## Código para comparar opciones

Este fragmento de [threshold.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/threshold-review-capacity/threshold.py) evalúa los umbrales candidatos y conserva únicamente los que caben:

```python
options = [evaluate(rows, t, fp_cost, fn_cost) for t in thresholds]
feasible = [option for option in options if option['alerts'] <= capacity]
return min(feasible, key=lambda x: (x['cost'], x['alerts'], -x['threshold']))
```

Si dos opciones tienen el mismo coste observado, el ejemplo prefiere menos alertas y después el umbral mayor. Esa regla de desempate está documentada en el código; otra aplicación podría necesitar otra política. La opción sin alertas hace que exista una alternativa incluso si la capacidad es cero.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/threshold-review-capacity
python3 threshold.py
python3 -m unittest -v
```

Las pruebas comprueban los tres resultados, capacidad cero y un empate que no se puede dividir mediante umbral. No entrenan un clasificador ni simulan una cola de trabajo.

## Separa la elección de la evaluación final

Elegir el umbral consultando etiquetas de validation es una forma de ajustar una decisión. Después necesitamos evaluar el procedimiento fijado sobre datos reservados que representen el uso previsto. Si seguimos cambiando costes o reglas tras mirar test, ese conjunto también empieza a influir en la selección.

La [guía de scikit-learn sobre ajuste de umbrales](https://scikit-learn.org/stable/auto_examples/model_selection/plot_cost_sensitive_learning.html) explica por qué conviene separar el ajuste del modelo y la elección del punto de corte. El [visor de métricas del artículo anterior](/assets/interactive/ml-series/explorer.html) permite explorar cómo cambian precision, recall y alertas al mover un umbral; no sustituye un test independiente ni implementa la política de capacidad de este laboratorio.

Antes de aplicar una regla semejante, compara su carga por día y por grupo, revisa cuánto tardan los casos y define qué ocurre con los positivos que no se revisan. Un coste agregado bajo no garantiza que una operación pueda atender el pico de mañana.

## Referencias

- [scikit-learn: ajuste de umbral sensible a costes](https://scikit-learn.org/stable/auto_examples/model_selection/plot_cost_sensitive_learning.html).
- [Google: precision, recall y decisiones de clasificación](https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall).
