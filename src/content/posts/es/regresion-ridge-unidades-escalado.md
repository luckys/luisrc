---
id: ML-RIDGE-UNITS
title: 'Regresión Ridge: por qué cambiar de kilómetros a metros puede cambiar la predicción'
published: 2026-10-18T01:03:30Z
locale: es
translationKey: ml-ridge-units-scaling
slug: regresion-ridge-unidades-escalado
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P089]
description: 'Compara una regresión lineal y Ridge al cambiar las unidades de una entrada y descubre cómo influye el escalado.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, regresion, regularizacion, python]
---

Un equipo entrena un modelo con distancias en kilómetros. Otro recibe los mismos datos en metros y usa el mismo código y la misma intensidad de regularización. Aunque ambos describen las mismas rutas, sus predicciones no coinciden.

Para entenderlo resolveremos el ejercicio que dejamos en [regresión lineal y logística](/posts/regresion-lineal-logistica-perdidas-regularizacion): cambiar las unidades de una variable y observar qué ocurre cuando añadimos una penalización **L2**.

## Una recta para cuatro observaciones

Inventamos una relación sencilla entre distancia y minutos:

| Distancia, km | Distancia, m | Resultado, minutos |
| ---: | ---: | ---: |
| 1 | 1.000 | 3 |
| 2 | 2.000 | 5 |
| 3 | 3.000 | 7 |
| 4 | 4.000 | 9 |

Estas cuatro muestras cumplen exactamente $y=1+2x$ cuando $x$ está en kilómetros. Queremos comparar la predicción para una distancia de **5 km**, equivalente a 5.000 m. Como queda fuera del intervalo observado, es una extrapolación; no la usamos para afirmar que el modelo generalice bien.

Sin regularización, la misma recta se puede escribir de dos formas:

```text
En kilómetros:  predicción = 1 + 2 × distancia_km
En metros:      predicción = 1 + 0,002 × distancia_m

Para 5 km:       1 + 2 × 5       = 11
Para 5.000 m:    1 + 0,002 × 5000 = 11
```

La pendiente cambia porque ahora expresamos el efecto por metro en lugar de por kilómetro. Las predicciones no cambian: hemos cambiado la unidad, no la información.

## Qué añade Ridge

La **regresión Ridge** ajusta una recta y penaliza la magnitud de sus coeficientes. En este experimento usamos una sola variable y la siguiente convención:

$$
\operatorname{objetivo}=\frac{1}{n}\sum_{i=1}^{n}(y_i-b-wx_i)^2+\lambda w^2.
$$

El primer término es el **MSE**, el error cuadrático medio; el segundo penaliza el cuadrado de la pendiente $w$. El intercept $b$ no se penaliza. El parámetro $\lambda$ controla el peso de la penalización: con $\lambda=0$ recuperamos el ajuste sin penalizar de este ejemplo.

Ahora comparemos las pendientes de la misma recta: $2$ por kilómetro y $0,002$ por metro. Sus cuadrados son $4$ y $0,000004$. **La misma recta recibe penalizaciones distintas** según la unidad. Por tanto, al minimizar el objetivo con el mismo $\lambda$, no hay razón para que ambas representaciones conduzcan a la misma recta ajustada.

| Representación | $\lambda$ | Predicción para 5 km |
| --- | ---: | ---: |
| Kilómetros | 0 | 11 |
| Metros | 0 | 11 |
| Kilómetros | 1 | 8,7778 |
| Metros | 1 | 10,999996 |
| Estandarizada con train | 1 | 8,5 |

La última fila no es una corrección que necesariamente produzca el mejor modelo: es **otro problema de penalización**, aplicado a una representación con otra escala. Elegir la intensidad requiere validación adecuada a la tarea.

<iframe src="/assets/visuals/ridge-units/" title="Comparar regresión Ridge con distintas unidades" loading="lazy" width="100%" height="850" style="border:0;border-radius:12px"></iframe>

[Abre la gráfica interactiva](/assets/visuals/ridge-units/) para cambiar $\lambda$ y comparar las tres predicciones. Son datos sintéticos; las barras no representan precisión ni resultados de producción.

## Una solución: estandarizar con train

Para cada variable, calculamos su media y desviación estándar a partir de train y transformamos $x$ en:

$$
z=\frac{x-\mu_{train}}{\sigma_{train}}.
$$

La misma transformación se aplica después a las nuevas observaciones con esos valores guardados. Si convertimos kilómetros a metros, la media y la desviación estándar también se multiplican por mil, de modo que $z$ permanece igual para la misma distancia:

```text
TRAIN → aprender media y escala → transformar TRAIN → ajustar Ridge
NUEVA DISTANCIA ─────────────────→ aplicar media y escala guardadas → predecir
```

Para $\lambda=1$, el laboratorio obtiene **8,5** tanto si la distancia de entrada está expresada en kilómetros como si está en metros, siempre que los datos y la consulta utilicen unidades coherentes antes de aplicar su correspondiente transformación. La desviación se calcula con denominador $n$ en este ejemplo.

Con varias variables, estandarizar facilita que la penalización no dependa simplemente de que una columna se exprese en miles y otra en décimas. No elimina valores atípicos, no determina la importancia causal de una variable y no garantiza que todas merezcan el mismo tratamiento. Algunas transformaciones o escalas distintas pueden ser más apropiadas según el problema.

## ¿Y si ajustamos la penalización al cambiar unidades?

También podemos mantener la recta equivalente si cambiamos $\lambda$ de forma coherente. Si pasamos de kilómetros a metros, la pendiente equivalente se divide entre 1.000; su cuadrado se divide entre 1.000.000. Para conservar el mismo término penalizado en este ejemplo, multiplicamos $\lambda$ por **1.000.000**.

Así, $\lambda=1$ con kilómetros y $\lambda=1.000.000$ con metros dan la misma predicción de 8,7778. Esta equivalencia sirve para entender la escala; con varias columnas que cambian de unidad de manera diferente, un único parámetro compartido no suele poder compensar cada cambio a la vez.

Las bibliotecas no siempre definen el objetivo con la misma normalización. Por ejemplo, la [documentación de Ridge de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html) expresa el error como suma de cuadrados, no como media. Para este laboratorio de cuatro filas, el `alpha` equivalente a nuestro $\lambda$ es $4\lambda$, manteniendo el intercept sin penalizar. Comprueba siempre la fórmula antes de comparar parámetros entre implementaciones.

## Reproduce los cálculos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ridge-units) implementa la solución de una variable después de centrar las observaciones. Su parte principal calcula:

```python
variance = mean((value - x_mean) ** 2 for value in x)
covariance = mean((a - x_mean) * (b - y_mean) for a, b in zip(x, y))
slope = covariance / (variance + penalty)
intercept = y_mean - slope * x_mean
```

La fórmula es específica de este modelo de una variable con intercept no penalizado. No sustituye una implementación general de regresión múltiple ni demuestra que Ridge sea mejor que otro estimador.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/ridge-units
python3 ridge.py
python3 -m unittest -v
```

Las pruebas comprueban la equivalencia sin penalización, la diferencia al mantener $\lambda=1$, la equivalencia al ajustar su escala y la coincidencia después de estandarizar. Los parámetros de escalado se calculan únicamente con las cuatro muestras de train.

Como ejercicio, prueba con una distancia de 3 km, dentro de los valores observados. ¿Cambian las predicciones de cada ajuste? Después compara los errores en un conjunto reservado antes de elegir una intensidad de regularización: un ejemplo inventado y una sola predicción no permiten decidir cuál generaliza mejor.

## Referencias

- [scikit-learn: Ridge y su objetivo de optimización](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html).
- [scikit-learn: StandardScaler y sensibilidad a valores atípicos](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html).
- [scikit-learn: pipelines y prevención de data leakage](https://scikit-learn.org/stable/common_pitfalls.html#data-leakage).
