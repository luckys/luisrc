---
id: P162-JOINT-DRIFT
title: 'Dos variables pueden parecer estables mientras su relación cambia por completo'
published: 2026-12-21T13:15:00Z
locale: es
translationKey: ml-monitoring-joint-drift-stable-marginals
slug: ml-drift-conjunto-marginales-estables
draft: true
status: draft
level: avanzado
prerequisites: [P162-DRIFT]
description: 'Compara distribuciones individuales y conjuntas con un ejemplo reproducible de drift que las métricas por columna no detectan.'
author: 'Luis Ramírez Calle'
series: 'MLOps e inferencia'
tags: [mlops, drift, monitorizacion, estadistica]
---

Un panel muestra que dos características mantienen exactamente la misma distribución que en la referencia. Aun así, los casos en los que aparecen juntas han cambiado. Si el modelo depende de esa relación, una alerta calculada por columna puede pasar por alto una señal relevante.

En [monitorización y drift](/posts/monitorizacion-ml-drift-etiquetas-tardias) comparamos una característica mediante PSI. Ahora veremos su punto ciego con dos variables binarias y 100 registros ficticios. El ejemplo está construido para que el cambio sea fácil de inspeccionar; no representa tráfico de producción.

## Las mismas proporciones individuales, otras combinaciones

Cada fila contiene dos características, `X` e `Y`, que pueden valer 0 o 1. Comparamos dos ventanas:

| Combinación | Referencia | Ventana reciente |
| --- | ---: | ---: |
| `X=0, Y=0` | 50 | 0 |
| `X=0, Y=1` | 0 | 50 |
| `X=1, Y=0` | 0 | 50 |
| `X=1, Y=1` | 50 | 0 |
| **Total** | **100** | **100** |

![Dos tablas: la referencia tiene 50 casos 00 y 50 casos 11; la ventana reciente tiene 50 casos 01 y 50 casos 10; ambas mantienen 50 por ciento de unos en cada variable](/assets/visuals/ml-drift-conjunto/contingencia.svg)

En ambas ventanas, `X` vale 1 en 50 de 100 registros y `Y` también. Las distribuciones **marginales**, las que miran cada columna por separado, son iguales. Por tanto, en este ejemplo un PSI calculado para cada variable binaria con los mismos intervalos y suavizado daría cero.

La distribución **conjunta** sí cambia: en la referencia `X` e `Y` siempre coinciden; en la ventana reciente nunca coinciden. El cambio no está en cuántos unos hay en cada columna, sino en cómo se combinan dentro de la misma fila.

## Una métrica conjunta revela esta diferencia

En un espacio pequeño podemos comparar directamente las cuatro proporciones. La **distancia de variación total** entre las distribuciones conjuntas `p` y `q` es:

```text
TV = ½ × suma sobre las cuatro celdas de |p(celda) − q(celda)|
```

Con los datos de la tabla, la suma de las cuatro diferencias absolutas es 2, por lo que `TV = 1`: las dos ventanas asignan masa a combinaciones disjuntas. Si las tablas fueran iguales, `TV = 0`. Esta cifra describe el cambio del conjunto de entradas elegido; no demuestra por sí sola que el modelo haya empeorado ni identifica la causa.

La correlación de Pearson para estas dos variables binarias pasa de `1` a `−1`. En otros datos puede cambiar la distribución conjunta sin que la correlación detecte toda la diferencia, especialmente con relaciones no lineales o muchas variables. Medir una interacción concreta y aplicar un detector multivariante son enfoques complementarios, no una garantía de detectar cualquier problema. La [documentación de DataEval](https://dataeval.readthedocs.io/en/latest-known-good/concepts/DistributionShift.html) distingue pruebas por característica de pruebas que comparan distribuciones conjuntas.

## Qué puede pasar con la calidad del predictor

Para mostrar una consecuencia posible, definimos la etiqueta ficticia como `X XOR Y`: vale 0 cuando coinciden y 1 cuando son diferentes. El predictor fijo siempre devuelve 0.

| Ventana | Etiquetas 0 | Aciertos del predictor | Accuracy |
| --- | ---: | ---: | ---: |
| Referencia | 100 | 100/100 | 100 % |
| Reciente | 0 | 0/100 | 0 % |

La regla de la etiqueta y el predictor son idénticos en ambas ventanas. Cambia la mezcla de combinaciones. No se ha entrenado un modelo: el predictor constante sirve para que el efecto se pueda calcular a mano. Tampoco se deduce que cualquier cambio conjunto cause una caída de calidad; otro predictor podría comportarse de forma distinta.

En una aplicación real la etiqueta puede llegar días después. Antes de recibirla, podemos observar la tabla de entradas y detectar este cambio conjunto, pero **no conocemos la accuracy**. Cuando llegan resultados parciales, también necesitamos vigilar qué casos faltan y si las etiquetas tardías son representativas. La entrega sobre [etiquetas tardías y cohortes](/posts/ml-etiquetas-tardias-cohortes-sesgo) aborda ese problema.

## Explora los valores intermedios

La simulación parte de la tabla de referencia. Por cada paso desplaza un registro desde `00` a `01` y otro desde `11` a `10`. Así mantiene fijas las dos marginales y cambia gradualmente las combinaciones.

<iframe src="/assets/interactive/ml-drift-conjunto/explorer.html" title="Cambiar la distribución conjunta manteniendo estables las proporciones individuales" loading="lazy" width="100%" height="700" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/ml-drift-conjunto/explorer.html). Las cifras son deterministas y sintéticas. La accuracy usa la etiqueta ficticia conocida; no es una medición de una aplicación real.

Con `k` pasos, los recuentos de `00` y `11` son `50 − k`, y los de `01` y `10` son `k`. Las pruebas recorren los 51 valores posibles y comprueban que cada columna sigue teniendo exactamente 50 unos, mientras cambia el número de aciertos:

```bash
node --test tests/ml-drift-conjunto.test.mjs
```

El [modelo del visor](https://github.com/luckys/luisrc/blob/posts-series/public/assets/interactive/ml-drift-conjunto/model.mjs) calcula los recuentos a partir de esas ecuaciones. Las pruebas verifican la aritmética y los límites del control, no la detección estadística en muestras reales.

## De una tabla pequeña a una alerta útil

En producción, las combinaciones pueden ser numerosas, las ventanas tener tamaños distintos y las observaciones proceder de usuarios o sesiones correlacionados. Una distancia entre tablas sin calibración puede generar alertas por variación muestral o pasar por alto cambios importantes en grupos pequeños.

Empieza por las interacciones que tienen significado para el modelo y el producto, compara ventanas y poblaciones definidas, registra cobertura y revisa cómo cambia la señal cuando no hay incidentes conocidos. Si usas un detector multivariante, valida sus supuestos, potencia y tasa de falsas alarmas para el caso concreto. Complementa estas señales con errores de esquema, latencia, predicciones y calidad cuando lleguen etiquetas.

Que no cambien los histogramas individuales solo permite afirmar eso sobre esos histogramas. Para entender lo que el modelo está recibiendo, también hay que observar relaciones que puedan afectar a sus decisiones.
