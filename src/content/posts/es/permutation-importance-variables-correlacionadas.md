---
id: ML-PERMUTATION-REDUNDANCY
title: 'Permutation importance: qué puede ocultar una variable redundante'
published: 2026-10-18T01:08:30Z
locale: es
translationKey: ml-permutation-importance-redundancy
slug: permutation-importance-variables-correlacionadas
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P094]
description: 'Investiga cómo se calcula permutation importance y por qué las variables correlacionadas pueden esconder su importancia individual.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, interpretabilidad, metricas, python]
---

Un modelo predice correctamente, pero al medir la importancia por permutación ninguna de tres variables parece afectar al resultado. ¿Podemos eliminarlas todas?

No necesariamente. Si varias columnas contienen información redundante, el modelo puede seguir funcionando al alterar una porque conserva las demás. En [calibración, interpretabilidad y equidad](/posts/calibracion-interpretabilidad-equidad-modelos) presentamos **permutation importance**. Ahora veremos un caso pequeño donde interpretar sus resultados columna por columna lleva a una conclusión equivocada.

## Qué pregunta responde la permutación

La idea es evaluar un modelo ya ajustado sobre un conjunto de datos y calcular una métrica de referencia. Después cambiamos el orden de los valores de una columna, mantenemos fijas las etiquetas y volvemos a medir. Para una métrica donde más es mejor:

$$
\operatorname{importancia} = \operatorname{score\ original} - \operatorname{score\ permutado}.
$$

Al alterar la asociación entre esa columna y el resto de la fila, observamos cuánto cambia el score del modelo en **ese conjunto y bajo esa perturbación**. No reentrenamos el modelo. En uso habitual se repite el barajado con distintas permutaciones y se informa de la variabilidad; el resultado también depende de la métrica elegida.

Si la métrica es un error donde menos es mejor, hay que definir la dirección de la diferencia de forma coherente. Aquí utilizaremos **accuracy**, donde una caída positiva indica menos aciertos.

## Tres copias de la misma señal

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/permutation-redundancy) utiliza cuatro observaciones y tres columnas binarias idénticas:

| Fila | X1 | X2 | X3 | Etiqueta |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 | 0 |
| 2 | 0 | 0 | 0 | 0 |
| 3 | 1 | 1 | 1 | 1 |
| 4 | 1 | 1 | 1 | 1 |

El predictor está fijado de antemano: devuelve `1` si al menos dos columnas valen `1`, y `0` en otro caso. En los datos originales acierta las cuatro filas: **accuracy 100 %**.

Estas son copias perfectas para que el mecanismo pueda seguirse a mano. En datos reales la correlación puede ser parcial y el modelo puede utilizar las variables de otra manera; el resultado no tiene por qué ser cero.

## Cambiamos una sola columna

Intercambiamos los valores de las dos primeras filas con los de las dos últimas, únicamente en X1. Las etiquetas permanecen en su fila:

| Fila | X1 permutada | X2 | X3 | Etiqueta | Predicción por mayoría |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 0 | 0 | 0 | 0 |
| 2 | 1 | 0 | 0 | 0 | 0 |
| 3 | 0 | 1 | 1 | 1 | 1 |
| 4 | 0 | 1 | 1 | 1 | 1 |

El modelo sigue acertando todas las filas: las otras dos columnas conservan la señal y ganan la votación. La caída de accuracy es **cero puntos porcentuales**. Lo mismo ocurre al permutar X2 o X3 por separado.

Esto **no demuestra que el conjunto de las tres variables sea inútil**. Demuestra que, para este predictor y este conjunto, alterar una columna mientras las otras dos permanecen intactas no cambia sus predicciones.

## Permutar juntas plantea otra pregunta

Apliquemos la **misma permutación de filas a las tres columnas a la vez**. La fila 1 recibe `[1, 1, 1]`, pero conserva su etiqueta `0`; la fila 3 recibe `[0, 0, 0]` y conserva `1`. Ahora se invierten las cuatro predicciones: accuracy **0 %**, una caída de **100 puntos porcentuales**.

| Perturbación | Accuracy | Caída frente al original |
| --- | ---: | ---: |
| Ninguna | 100 % | 0 puntos |
| Solo X1 | 100 % | 0 puntos |
| Solo X2 | 100 % | 0 puntos |
| Solo X3 | 100 % | 0 puntos |
| X1, X2 y X3 juntas | 0 % | 100 puntos |

La prueba conjunta conserva la relación entre las tres columnas, pero rompe su asociación con las etiquetas. Mide la dependencia del modelo respecto a **ese bloque bajo esta permutación**, no la suma de las importancias individuales ni el efecto de eliminar las columnas y reentrenar.

<iframe src="/assets/visuals/permutation-redundancy/" title="Explorar la importancia por permutación" loading="lazy" width="100%" height="1020" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/permutation-redundancy/) y selecciona una, dos o tres columnas. Todas las seleccionadas utilizan el mismo intercambio de filas. La tabla muestra los valores resultantes y las predicciones, para que puedas comprobar qué está cambiando.

## La perturbación también cambia el contexto

En los datos originales solo existen `[0, 0, 0]` y `[1, 1, 1]`. Al permutar una columna aparecen combinaciones como `[1, 0, 0]` que no estaban presentes. En datos reales, barajar una feature puede crear combinaciones físicamente imposibles o poco habituales; la caída observada podría reflejar cómo se comporta el modelo ante esos casos artificiales.

Por eso conviene inspeccionar las relaciones entre variables y explicar la perturbación utilizada. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/permutation_importance.html) señala que las features correlacionadas pueden sustituirse parcialmente y reducir las importancias individuales. También muestra un [ejemplo con multicolinealidad](https://scikit-learn.org/stable/auto_examples/inspection/plot_permutation_importance_multicollinear.html).

Una permutación conjunta puede ser útil para estudiar un conjunto de variables relacionadas, pero no identifica automáticamente cuál eliminar ni demuestra una relación causal. Si queremos saber qué ocurre al retirar una variable, podemos diseñar una comparación que **vuelva a entrenar** el pipeline sin ella y evalúe ambos procedimientos bajo el mismo protocolo.

## Interpretar la cifra sin convertirla en una causa

La importancia depende del modelo, de los datos y de la métrica. Una columna puede ser útil para otro modelo aunque el actual no la use; una métrica agregada puede ocultar cambios en un grupo pequeño; una caída calculada en train puede describir una dependencia que no generaliza.

Conviene evaluar primero el comportamiento predictivo en datos adecuados, calcular la importancia en una partición apropiada y repetir permutaciones. Si usamos esos resultados para rediseñar el modelo, la partición inspeccionada ya participa en las decisiones y necesitaremos un **test final reservado** para la evaluación posterior.

Permutar no es intervenir sobre una causa en el mundo. Si alterar una columna cambia una predicción, hemos aprendido algo sobre el comportamiento del modelo ante esa modificación; todavía necesitamos más evidencia para afirmar qué produciría una intervención real.

## Reproduce el experimento

El [código y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/permutation-redundancy) usan una sola permutación fija para que los resultados sean fáciles de revisar. La operación conserva las etiquetas y no modifica las filas originales:

```python
for i, original_index in enumerate(order):
    for column in columns:
        result[i][column] = rows[original_index][column]
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/permutation-redundancy
python3 importance.py
python3 -m unittest -v
```

Las pruebas comprueban que cada perturbación individual deja la accuracy en 100 %, que la perturbación conjunta la reduce a 0 % y que los datos originales no cambian. Es un predictor fijo sobre cuatro filas inventadas: no hemos entrenado un estimador ni estimado incertidumbre.

Como ejercicio, cambia el predictor para que devuelva solo el valor de X1. Repite las permutaciones individuales. ¿Qué columnas parecen importantes ahora, aunque las tres sigan siendo copias idénticas en los datos originales?

## Referencias

- [scikit-learn: permutation feature importance](https://scikit-learn.org/stable/modules/permutation_importance.html).
- [scikit-learn: importancia con features correlacionadas](https://scikit-learn.org/stable/auto_examples/inspection/plot_permutation_importance_multicollinear.html).
