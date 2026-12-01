---
id: MATH-ACCURACY-LOG-LOSS
title: 'Misma accuracy, distinta log loss: qué revelan las probabilidades de un clasificador'
published: 2026-10-18T00:08:30Z
locale: es
translationKey: math-accuracy-log-loss-comparison
slug: accuracy-log-loss-clasificadores-confianza
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P084]
description: 'Compara dos clasificadores ficticios con la misma accuracy y observa cómo sus probabilidades afectan a la log loss.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, machine-learning, log-loss, accuracy, clasificacion]
---

Dos modelos aciertan seis de ocho predicciones. Si solo miramos su **accuracy**, ambos obtienen un 75 %. Pero uno asignó un 1 % a la respuesta correcta en sus dos errores. El otro le había asignado un 20 %.

Esa diferencia importa cuando usamos las probabilidades para tomar decisiones o necesitamos evaluar la confianza de las predicciones. En [el artículo sobre entropía y cross entropy](/posts/entropia-cross-entropy-kl-logits) vimos la pérdida de una predicción. Ahora compararemos dos conjuntos completos de resultados ficticios.

## De una probabilidad a una decisión

Los modelos resuelven un problema binario. Para cada ejemplo producen una probabilidad para la **clase 1**. En este laboratorio elegimos la clase 1 si esa probabilidad es al menos 0,5 y la clase 0 en caso contrario. Otro umbral podría ser apropiado si los errores tienen costes distintos.

Las etiquetas reales alternan entre 1 y 0. En los seis primeros casos ambos modelos aciertan; en los dos últimos, ambos fallan.

| Casos | Etiqueta real | Probabilidad de clase 1 de A | Probabilidad de clase 1 de B | Decisión |
| --- | ---: | ---: | ---: | --- |
| 1, 3 y 5 | 1 | 0,80 | 0,60 | Ambos aciertan |
| 2, 4 y 6 | 0 | 0,20 | 0,40 | Ambos aciertan |
| 7 | 1 | 0,20 | 0,01 | Ambos fallan |
| 8 | 0 | 0,80 | 0,99 | Ambos fallan |

La **accuracy** cuenta aciertos: en ambos casos $6/8=0,75$. No distingue cuánto se acercó cada probabilidad a la respuesta correcta.

## La log loss puntúa la probabilidad de lo que ocurrió

Para cada ejemplo tomamos la probabilidad que el modelo asignó a la clase real y calculamos su **negative log likelihood**:

$$
L_i = -\log(p_{\text{clase real}}).
$$

Si la etiqueta es 1, esa probabilidad es $p$, la salida del modelo. Si la etiqueta es 0, es $1-p$. Para el conjunto calculamos la media de las pérdidas individuales. Usamos logaritmo natural, así que los resultados se expresan en **nats por ejemplo**.

Por ejemplo, en el caso 8 la etiqueta es 0. El modelo B asigna 0,99 a la clase 1 y, por tanto, solo **0,01 a la clase correcta**, la clase 0. Su pérdida es $-\log(0,01)\approx4,605$. Si la probabilidad de la clase observada se acerca a cero, la pérdida crece; para cero exacto sería infinita.

| Modelo | Accuracy | Log loss media |
| --- | ---: | ---: |
| A | 75 % | 0,570 nats |
| B | 75 % | 1,534 nats |

La pérdida de B es mayor en esta muestra. Sus dos errores muy seguros pesan mucho, aunque sus probabilidades también difieren en los aciertos. La diferencia de la media refleja **todos** los ejemplos; no permite atribuirla exclusivamente a una fila sin revisar las contribuciones.

## Explora una predicción

Mueve el control para cambiar la probabilidad asignada a la clase que realmente ocurrió. La gráfica muestra la pérdida para **un solo ejemplo**, no la media de los ocho casos anteriores.

<iframe src="/assets/interactive/classification-log-loss/explorer.html" title="Explorador de la pérdida logarítmica de una predicción" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el explorador en una página completa](/assets/interactive/classification-log-loss/explorer.html).

El control empieza en 1 % para poder mostrar una pérdida finita. En 100 %, la pérdida es cero para ese caso observado. Eso no demuestra que un sistema que siempre anuncie probabilidades extremas vaya a funcionar bien cuando se equivoque.

## Calcula las dos métricas

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/classification-log-loss/compare.mjs) recorre las mismas etiquetas para cada modelo. Este es el núcleo del cálculo, dentro de `evaluate`:

```js
const predicted = p >= 0.5 ? 1 : 0
correct += Number(predicted === y)
totalLoss -= Math.log(y === 1 ? p : 1 - p)
```

La función completa divide los acumulados entre el número de casos y valida sus entradas. Acepta probabilidades **estrictamente entre cero y uno**: rechaza extremos en vez de aplicar un `clipping` silencioso. Algunas bibliotecas recortan probabilidades para evitar infinitos numéricos; conviene consultar su documentación antes de comparar cifras.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/classification-log-loss
node compare.mjs
node --test compare.test.mjs
```

Las pruebas comprueban los resultados, la validación y la decisión en el empate de 0,5. Los vectores están escritos a mano: no hemos entrenado modelos ni medido su rendimiento con datos reales.

## Una pérdida menor no prueba que el modelo esté calibrado

La log loss aprovecha las probabilidades completas y penaliza especialmente asignar una probabilidad pequeña a lo que sucede. Sin embargo, un valor menor **no demuestra por sí solo mejor calibración**: la métrica también depende de la capacidad de distinguir casos y de la incertidumbre de los datos. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/calibration.html) explica esta distinción.

Para estudiar calibración necesitamos suficientes ejemplos independientes y representativos, una evaluación separada y herramientas como diagramas de calibración. También pueden interesarnos precision, recall y el coste de cada tipo de error. Ocho resultados ficticios no sirven para decidir qué modelo desplegar.

Como ejercicio, cambia solo las probabilidades de los dos fallos del modelo B por 0,20 y 0,80 respectivamente. Mantén sus seis aciertos en 0,60 o 0,40. ¿Qué ocurre con la accuracy y con la pérdida media? Después compara la nueva pérdida con la de A: así también podrás ver que las probabilidades de los aciertos influyen en el promedio.

## Referencias

- [Google: log loss para regresión logística](https://developers.google.com/machine-learning/crash-course/logistic-regression/loss-regularization).
- [scikit-learn: calibración de probabilidades](https://scikit-learn.org/stable/modules/calibration.html).
- [Deep Learning: probabilidad y teoría de la información](https://www.deeplearningbook.org/contents/prob.html).
