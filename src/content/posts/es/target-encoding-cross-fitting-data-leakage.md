---
id: ML-TARGET-ENCODING
title: 'Target encoding y cross-fitting: cuando una categoría revela la respuesta'
published: 2026-10-18T01:02:30Z
locale: es
translationKey: ml-target-encoding-cross-fitting
slug: target-encoding-cross-fitting-data-leakage
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P088]
description: 'Descubre cómo una categoría puede filtrar su propia etiqueta y cómo preparar la codificación de entrenamiento con cross-fitting.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, feature-engineering, data-leakage, python]
---

Un modelo parece aprender a distinguir clientes que abandonarán un servicio. Durante el entrenamiento casi no se equivoca, pero con clientes nuevos sus resultados empeoran. Una de sus variables era el identificador de cliente, convertido en número usando la tasa de abandono de cada categoría.

Si cada cliente aparece una sola vez, esa tasa coincide con la etiqueta que intentamos predecir. El modelo no ha descubierto un patrón: su entrada contiene la respuesta. Veamos cómo ocurre y cómo evitar esa fuga concreta con **cross-fitting**.

Este artículo amplía la introducción a [preprocesamiento y data leakage](/posts/preprocesamiento-pipelines-data-leakage).

## Qué hace target encoding

Supongamos que queremos predecir si un envío llegará tarde. Para una categoría como el centro de origen, podemos calcular la proporción de retrasos de las observaciones utilizadas para ajustar el codificador:

```text
Centro A: 1 retraso en 4 envíos → 0,25
Centro B: 3 retrasos en 4 envíos → 0,75
```

En lugar de entregar directamente el nombre del centro, asignamos a cada fila el valor correspondiente a su categoría. En clasificación binaria, esa media de ceros y unos es una proporción. En regresión, podría ser la media de un target numérico.

La idea puede reducir la cantidad de columnas frente a **one-hot encoding** cuando existen muchas categorías. Pero incorpora etiquetas en el preprocesamiento, así que **cuáles** usamos para codificar cada fila importa tanto como la fórmula.

## La fila que se responde a sí misma

Nuestro [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/target-encoding-crossfit) tiene ocho filas sintéticas. Cada categoría aparece exactamente una vez y las etiquetas alternan entre 0 y 1:

| Fila | Categoría | Etiqueta | Media calculada con toda la tabla |
| --- | --- | ---: | ---: |
| 1 | cliente-1 | 0 | 0 |
| 2 | cliente-2 | 1 | 1 |
| 3 | cliente-3 | 0 | 0 |
| 4 | cliente-4 | 1 | 1 |

Cada media se ha calculado con una sola etiqueta: la de la propia fila. Si construimos así las entradas de entrenamiento, un clasificador puede aprovechar una relación perfecta que no estará disponible para un cliente realmente nuevo. La misma fuga puede darse en categorías poco frecuentes, aunque no todas sean únicas.

**Separar test antes de ajustar no resuelve por sí solo esta fuga interna**: también debemos decidir cómo construir las representaciones de las filas de train. Mantener test aparte sigue siendo necesario para evaluar todo el procedimiento.

## Suavizar ayuda, pero no elimina la dependencia

Para que una categoría con pocas observaciones no produzca un valor extremo tan fácilmente, podemos combinar su suma de etiquetas con la media global $\mu$ del conjunto usado para el ajuste:

$$
\operatorname{enc}(c) = \frac{\operatorname{sum}(y_c) + \alpha \mu}{n_c + \alpha}
$$

Aquí $n_c$ es el número de ejemplos de la categoría y $\alpha$ controla cuánto pesa la media global. Con media global 0,5, una sola observación positiva y $\alpha=1$, obtenemos $(1+0,5)/2=0,75$; con una observación negativa obtenemos 0,25.

Los valores ya no son 1 y 0, pero siguen dependiendo de la etiqueta de esa misma fila. El suavizado reduce el efecto en este ejemplo; no convierte una codificación global en una representación libre de esa fuga. Además, aquí la media global también se ha aprendido del mismo conjunto.

<iframe src="/assets/visuals/target-encoding-crossfit/" title="Comparar target encoding global y out-of-fold" loading="lazy" width="100%" height="1080" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/target-encoding-crossfit/) y cambia $\alpha$. Verás los valores que produce el ajuste global y los que obtenemos con el procedimiento siguiente. Es una comparación de características, no una medición de precisión de un modelo.

## Cross-fitting: codificar cada fila con otras filas

Dividimos train en dos **folds**. Para codificar el primero, ajustamos el codificador con las etiquetas del segundo; después hacemos lo contrario. Cada fila se transforma usando un ajuste que excluye su propio fold:

```text
                 Ajustar con             Transformar
Fold A  ───────────────────────────────→  Fold B
Fold B  ───────────────────────────────→  Fold A

Concatenar las representaciones de A y B → entrenar el modelo
```

En el experimento, cada fold contiene dos ceros y dos unos, y ninguna categoría aparece en ambos. El codificador no encuentra las categorías del fold que transforma y recurre a la media de su fold de ajuste: **0,5 para cada fila**. La etiqueta de la propia fila no ha participado en la construcción de su valor.

Esto tampoco significa que todos los datos reales deban convertirse en 0,5. Si una categoría aparece varias veces en distintos folds, su valor se calcula con las observaciones de esa categoría disponibles en el fold de ajuste, usando la regla de suavizado elegida.

## Qué ocurre con validación, test y producción

Una vez construidas las características out-of-fold para entrenar el modelo, ajustamos un codificador con **todo train**. Este codificador completo transforma validación, test y datos nuevos, sin utilizar sus etiquetas. Una categoría desconocida necesita una política explícita; en nuestro ejemplo usamos la media global de train.

```text
TRAIN → cross-fitting → características de train → modelo
TRAIN → ajuste completo → codificador guardado
VALIDACIÓN / TEST / PRODUCCIÓN → codificador guardado → modelo
```

Las representaciones de entrenamiento y las posteriores se calculan con cantidades distintas de datos: es una diferencia deliberada para no introducir la etiqueta de cada fila al entrenar. Debemos evaluarla en validación, junto con el modelo y la política para categorías nuevas.

En **scikit-learn**, [`TargetEncoder.fit_transform`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.TargetEncoder.html) realiza cross-fitting interno para train y conserva un ajuste completo para `transform`. Por esa razón, `fit_transform(X_train, y_train)` no equivale a `fit(X_train, y_train).transform(X_train)`. Suavizado, tratamiento de nulos y opciones de partición dependen de la versión y configuración: consulta la documentación antes de sustituir el ejemplo didáctico por esa API.

## Elegir bien los folds importa

Nuestro laboratorio usa dos folds fijos para aislar el mecanismo. No garantiza una evaluación válida para cualquier problema:

- **Tiempo:** si predecimos con información disponible en una fecha, usar etiquetas futuras para codificar filas anteriores introduce otra fuga. Hay que construir estadísticas con el historial disponible, considerar cuándo llegan las etiquetas y decidir cómo tratar los primeros registros sin historial.
- **Grupos:** si varias filas pertenecen a la misma persona y el objetivo es generalizar a personas nuevas, una partición por filas puede compartir información del grupo entre folds. La división debe reflejar la población que se quiere evaluar.
- **Validación externa:** al buscar hiperparámetros, cada fold de evaluación necesita su propio entrenamiento completo, incluido el cross-fitting interno. Codificar una vez con todo el dataset y después hacer cross-validation vuelve a filtrar información.

Cross-fitting protege frente a que una fila contribuya directamente a su representación en este esquema. No repara variables disponibles solo después del resultado ni garantiza que los grupos, fechas y etiquetas estén bien definidos.

## Reproduce la comparación

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/target-encoding-crossfit) utiliza solo la biblioteca estándar de Python. La parte central ajusta con los demás folds antes de transformar el actual:

```python
for fold in folds:
    train = [(category, target) for category, target, f in rows if f != fold]
    model = fit(train, alpha)
    for i, (category, _, f) in enumerate(rows):
        if f == fold:
            result[i] = transform(model, category)
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/target-encoding-crossfit
python3 encoding.py
python3 -m unittest -v
```

Sin suavizado, la codificación global reproduce exactamente las etiquetas y la out-of-fold da 0,5 en las ocho filas. Con $\alpha=1$, la primera pasa a 0,25 o 0,75 y la segunda sigue en 0,5. Las pruebas también cambian la etiqueta de una fila y verifican que su representación out-of-fold no cambia; ese resultado depende de la partición fija usada en el experimento.

Como ejercicio, sustituye los identificadores únicos por categorías que se repitan en ambos folds. Calcula a mano la media de una categoría en el fold de ajuste y compárala con el resultado del código. Después pregunta si, en tu aplicación, esas etiquetas ya existirían en el momento de la predicción.

## Referencias

- [scikit-learn: TargetEncoder y cross-fitting](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.TargetEncoder.html).
- [scikit-learn: ejemplo de cross-fitting interno](https://scikit-learn.org/stable/auto_examples/preprocessing/plot_target_encoder_cross_val.html).
- [scikit-learn: preprocesamiento y tratamiento de categorías desconocidas](https://scikit-learn.org/stable/modules/preprocessing.html).
