---
id: ML-AVERAGE-PRECISION
title: 'Average precision paso a paso: qué resume una curva precision-recall'
published: 2026-10-18T01:07:30Z
locale: es
translationKey: ml-average-precision-ranking
slug: average-precision-curva-pr-empates
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P093]
description: 'Calcula average precision y el área trapezoidal de una curva precision-recall, y descubre por qué los empates de score importan.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, metricas, precision, recall, evaluacion]
---

Un detector ordena cinco piezas por probabilidad de defecto. El equipo quiere comparar ese orden con el de otro modelo y recibe una cifra llamada **average precision**. ¿Es el porcentaje de alertas correctas? ¿Es el área bajo la curva precision-recall?

La respuesta depende de cómo se calcule el resumen. En [el artículo sobre métricas de clasificación](/posts/metricas-ml-precision-recall-auc-errores) vimos que **precision** y **recall** responden a preguntas distintas. Ahora construiremos una curva pequeña y calcularemos dos maneras de resumirla.

## Un ranking con tres positivos

La etiqueta `1` indica una pieza defectuosa. Ordenamos cinco casos por score descendente; aquí todos los scores son distintos:

| Posición | Score | Etiqueta real |
| ---: | ---: | ---: |
| 1 | 0,9 | 1 |
| 2 | 0,8 | 0 |
| 3 | 0,7 | 1 |
| 4 | 0,6 | 0 |
| 5 | 0,5 | 1 |

Hay **tres positivos** en total. Para cada umbral marcamos como alerta los casos cuyo score sea mayor o igual que él. Por ejemplo, con umbral 0,7 revisamos las tres primeras piezas: dos son positivas. La precision es $2/3$ y el recall es $2/3$.

| Umbral ≥ | Alertas | TP | Precision | Recall |
| ---: | ---: | ---: | ---: | ---: |
| 0,9 | 1 | 1 | 1 | 1/3 |
| 0,8 | 2 | 1 | 1/2 | 1/3 |
| 0,7 | 3 | 2 | 2/3 | 2/3 |
| 0,6 | 4 | 2 | 1/2 | 2/3 |
| 0,5 | 5 | 3 | 3/5 | 1 |

Al bajar el umbral, recall no disminuye porque no retiramos positivos ya encontrados. **Precision puede subir o bajar**: añadir una alerta correcta puede elevarla; añadir una falsa puede reducirla.

## Average precision pondera la precision por el recall ganado

La definición que usa `average_precision_score` de scikit-learn suma la precision de cada punto multiplicada por el incremento de recall desde el punto anterior:

$$
AP=\sum_n(R_n-R_{n-1})P_n.
$$

Aquí comenzamos en recall cero. Como los tres positivos aparecen en posiciones diferentes y no hay empates de score, cada uno aumenta recall en $1/3$. Las filas que solo añaden un negativo no aumentan recall y contribuyen cero a la suma:

$$
AP=\frac13\cdot1+\frac13\cdot\frac23+\frac13\cdot\frac35
=0,7556\ldots
$$

En este caso concreto también podemos interpretarlo como la media de la precision en las tres posiciones donde encontramos positivos. Esa simplificación depende de que no haya empates de score. AP resume el **orden de los casos**, no la precision de un único umbral: en el umbral 0,7 la precision es aproximadamente 0,667, no 0,756.

## Otra área, otra convención

Podemos representar cada par `(recall, precision)` en una gráfica. Para el área trapezoidal unimos los puntos consecutivos con segmentos rectos. Para la AP de este artículo usamos la precision del nuevo punto a lo largo del incremento de recall correspondiente: el resumen equivale a una forma escalonada.

Añadiendo el extremo convencional **(recall 0, precision 1)**, el área trapezoidal de nuestros puntos es aproximadamente **0,7111**, distinta de la AP **0,7556**. Las líneas verticales no aportan área porque no cambian recall.

<iframe src="/assets/visuals/average-precision-ranking/" title="Comparar average precision y área trapezoidal" loading="lazy" width="100%" height="1200" style="border:0;border-radius:12px"></iframe>

[Abre la gráfica interactiva](/assets/visuals/average-precision-ranking/) para ver ambas líneas y sus valores. Cambia el ranking para mover un positivo de la tercera a la segunda posición: la AP pasa aproximadamente a **0,8667**. Las etiquetas y scores son sintéticos; no hemos elegido un umbral de operación.

La diferencia entre métodos depende de los puntos y de las convenciones empleadas; no debemos suponer que una cifra llamada «PR-AUC» representa siempre el mismo cálculo. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html) define su AP como suma no interpolada y la distingue de la integración trapezoidal.

## Los empates no tienen un orden gratuito

Supongamos ahora solo dos casos: uno positivo y otro negativo, ambos con score **0,5**. Un umbral basado únicamente en ese score no puede aceptar uno y rechazar el otro. Al cruzar 0,5 entran juntos: precision $1/2$, recall $1$ y AP **0,5**.

Si ordenáramos arbitrariamente el positivo primero y calculáramos como si hubiera scores distintos, obtendríamos otra cifra que depende del orden de entrada. Por eso el laboratorio agrupa los casos empatados antes de calcular cada punto. Si una aplicación dispone de otra regla real para desempatar, debe documentarla y evaluar ese procedimiento concreto.

Con los dos casos empatados, el área trapezoidal que usa el extremo inicial `(0, 1)` sería **0,75**. No significa que exista un umbral que alcance todos los puntos interpolados entre esos extremos: la línea es una convención de cálculo.

## Qué conviene mirar junto a AP

AP no indica cuántas alertas recibirá una persona ni qué ocurrirá con un umbral concreto. Para una decisión operativa necesitamos también precision, recall y volumen de alertas en el punto elegido, además de los costes de falsos positivos y negativos.

La prevalencia positiva influye en la interpretación de precision y AP. En una lista con **score constante**, todos los casos empatan y AP coincide con la proporción de positivos de esa muestra. Al comparar poblaciones con prevalencias diferentes conviene informar de ambas, no atribuir toda diferencia al modelo.

Si no hay positivos, recall no tiene su denominador habitual. Nuestro laboratorio rechaza ese caso para obligarnos a revisarlo; una biblioteca puede devolver un valor por convención y emitir un aviso. Tampoco hemos incluido pesos por muestra, incertidumbre ni un conjunto de test real.

## Reproduce los cálculos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/average-precision-ranking) agrupa scores iguales y genera un punto por umbral. Después calcula ambos resúmenes:

```python
delta = point['recall'] - previous_recall
ap += delta * point['precision']
trapezoid += delta * (previous_precision + point['precision']) / 2
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/average-precision-ranking
python3 ap.py
python3 -m unittest -v
```

Las pruebas comprueban los dos rankings, la diferencia entre resúmenes y que invertir el orden de entrada de dos casos empatados no cambia el resultado. El ejemplo utiliza etiquetas binarias y pesos iguales.

Como ejercicio, coloca los tres positivos al principio de la lista, manteniendo scores distintos. Calcula AP antes de ejecutar el programa. Después asigna el mismo score a las cinco piezas y compara la cifra con la prevalencia de tres positivos entre cinco casos.

## Referencias

- [scikit-learn: definición de average precision](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html).
- [scikit-learn: precision-recall y comparación de áreas](https://scikit-learn.org/stable/auto_examples/model_selection/plot_precision_recall.html).
- [scikit-learn: umbrales de precision_recall_curve](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.precision_recall_curve.html).
