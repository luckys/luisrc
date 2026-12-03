---
id: ML-GROUPED-VALIDATION
title: 'Validación por grupos: cuando dos imágenes pertenecen a la misma pieza'
published: 2026-10-18T01:06:30Z
locale: es
translationKey: ml-grouped-validation
slug: validacion-por-grupos-imagenes-misma-pieza
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P092]
description: 'Compara una partición por imágenes con otra por pieza y descubre cómo la dependencia entre observaciones cambia la pregunta de evaluación.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, evaluacion, cross-validation, datos]
---

Un clasificador de defectos acierta casi todas las imágenes de validación. Al probarlo con piezas fabricadas después, el resultado empeora. Una posible explicación está en cómo dividimos los datos: una fotografía de cada pieza se utilizó para entrenar y otra fotografía de esa misma pieza se reservó para validar.

Las imágenes no son idénticas, pero comparten material, iluminación o marcas de fabricación. Un modelo podría reconocer esas características en vez de aprender una señal que funcione con piezas nuevas. Veamos cómo una **partición por grupos** cambia la pregunta que estamos evaluando.

Este artículo amplía la explicación de [train, validation y test](/posts/validacion-temporal-cross-validation-seleccion).

## Cuatro piezas, dos imágenes por pieza

En nuestro [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/grouped-validation) inventamos cuatro piezas: A y C no tienen defecto; B y D sí. Cada una tiene dos imágenes y ambas comparten su etiqueta:

```text
Pieza A: A1, A2 → sin defecto (0)
Pieza B: B1, B2 → defecto     (1)
Pieza C: C1, C2 → sin defecto (0)
Pieza D: D1, D2 → defecto     (1)
```

Para aislar el mecanismo utilizamos un clasificador deliberadamente simple: recibe **la identidad de la pieza**, memoriza la etiqueta mayoritaria de cada grupo visto en train y, ante un grupo nuevo, devuelve la clase mayoritaria de train. Si hay empate, elige 0.

Dar la identidad como entrada hace visible la memorización. No estamos entrenando un modelo de visión ni afirmando que uno real necesite recibir ese identificador para reconocer similitudes entre imágenes.

## Primera partición: cada pieza aparece en ambos lados

Reservamos la primera imagen de cada pieza para entrenar y la segunda para validar:

```text
                 Pieza A    Pieza B    Pieza C    Pieza D
Train               A1         B1         C1         D1
Validation          A2         B2         C2         D2
```

El clasificador conoce las cuatro identidades cuando llega validation. Predice `0, 1, 0, 1` y acierta **4 de 4 imágenes: 100 % de accuracy**.

Es una partición fija elegida para mostrar el efecto; no afirmamos que cualquier reparto aleatorio produzca exactamente esta distribución. La evaluación describe este escenario de imágenes adicionales de piezas ya representadas en train. Puede ser pertinente si ese es el uso previsto y la información aprendida estaría disponible al predecir.

## Segunda partición: reservar piezas completas

Ahora usamos las imágenes de A y B para entrenar y las de C y D para validar:

```text
                 Pieza A    Pieza B    Pieza C    Pieza D
Train              A1 A2      B1 B2       —          —
Validation           —          —        C1 C2      D1 D2
```

Train contiene dos ceros y dos unos, así que nuestra regla de desempate fija la clase por defecto en 0. Ninguna pieza de validation se ha visto antes: el clasificador predice `0, 0, 0, 0` y acierta **2 de 4 imágenes: 50 % de accuracy**.

Las dos evaluaciones usan cuatro imágenes de train y cuatro de validation, pero responden a preguntas distintas. La segunda se parece más a la llegada de piezas nunca vistas. El resultado depende del pequeño conjunto y del clasificador construido para la demostración; no demuestra que la diferencia entre ambos protocolos sea siempre de cincuenta puntos.

<iframe src="/assets/visuals/grouped-validation/" title="Comparar particiones por imágenes y por pieza" loading="lazy" width="100%" height="1000" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/grouped-validation/) para alternar las particiones y comprobar las imágenes, etiquetas y predicciones de cada caso.

## Elegir el grupo depende del despliegue

La unidad apropiada no siempre es una imagen. Algunas posibilidades son:

| Datos | Relación que puede compartirse | Pregunta que lleva a agrupar |
| --- | --- | --- |
| Imágenes | Varias vistas de una pieza | ¿Funcionará con piezas nuevas? |
| Datos médicos | Varias visitas de una persona | ¿Funcionará con personas nuevas? |
| Documentos | Fragmentos de un mismo documento | ¿Funcionará con documentos no vistos? |
| Sensores | Mediciones de una misma máquina | ¿Funcionará con máquinas nuevas? |

Estas preguntas son distintas de predecir una nueva observación de una entidad conocida. En ese caso, compartir grupos puede tener sentido, siempre que se respete la información disponible y el orden temporal. La separación debe representar lo que ocurrirá cuando se use el sistema.

Un identificador por sí solo tampoco garantiza independencia. Dos piezas del mismo lote pueden compartir condiciones de fabricación; documentos distintos pueden ser copias; dos registros de una persona pueden tener IDs diferentes. Hay que investigar la procedencia y elegir la unidad que capture la dependencia relevante.

## Cross-validation con grupos

En **GroupKFold**, los ejemplos de un mismo grupo permanecen juntos dentro de cada división: un grupo no aparece simultáneamente en train y validation de ese fold. Repetir varios folds permite que distintos grupos participen en validation, aunque los ajustes comparten parte de sus datos de entrenamiento.

```python
from sklearn.model_selection import GroupKFold

cv = GroupKFold(n_splits=2)
for train_idx, valid_idx in cv.split(X, y, groups=piece_ids):
    assert set(piece_ids[train_idx]).isdisjoint(piece_ids[valid_idx])
    # Ajustar todas las transformaciones y el modelo solo con train_idx.
```

En este fragmento, `X`, `y` y `piece_ids` son arrays alineados. La separación no equilibra necesariamente las clases: si hay pocos grupos o una clase aparece en muy pocos, algunos folds pueden carecer de ejemplos representativos. **StratifiedGroupKFold** intenta combinar estratificación y grupos, pero no puede garantizar un equilibrio imposible dada la distribución de origen. La [guía de scikit-learn](https://scikit-learn.org/stable/modules/cross_validation.html) describe ambas estrategias.

La separación por grupos tampoco sustituye automáticamente la temporal. Si necesitamos evaluar con piezas **nuevas y posteriores**, debemos diseñar una partición que respete ambas condiciones, además de la fecha en que cada etiqueta estuvo disponible.

## Evitar fugas antes del entrenamiento

Hay que asignar las piezas a cada conjunto **antes** de generar recortes, aumentos o versiones derivadas. De lo contrario, una transformación de una misma imagen podría terminar en train y otra en validation. Mantén identificadores de origen y comprueba la intersección entre conjuntos.

Las transformaciones que aprenden estadísticas y la selección de hiperparámetros también deben ajustarse dentro del train correspondiente a cada fold. Un split por grupos bien construido no evita por sí solo una normalización global o una feature calculada con información futura.

El test final debe conservarse aparte para evaluar el procedimiento ya elegido. Tampoco una sola división por grupos describe toda la variabilidad entre fábricas, lotes o periodos.

## Ejecuta el ejemplo

El [código y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/grouped-validation) usan solo la biblioteca estándar de Python. El clasificador aprende las etiquetas de train y aplica una alternativa para los grupos desconocidos:

```python
lookup, fallback = fit(train)
predictions = [lookup.get(row['group'], fallback) for row in valid]
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/grouped-validation
python3 validation.py
python3 -m unittest -v
```

Las pruebas comprueban que no se repiten filas entre conjuntos, que el reparto por pieza no comparte grupos y que cambiar las etiquetas de validation no cambia las predicciones. Son datos sintéticos, sin imágenes reales, por lo que las cifras no miden el desempeño de un sistema de visión.

Como ejercicio, deja la pieza D fuera para validation y entrena con A, B y C. ¿Cuál es la clase mayoritaria de train? Calcula la predicción para D y explica por qué una única pieza reservada no permite estimar con precisión el comportamiento sobre todas las piezas futuras.

## Referencias

- [scikit-learn: estrategias de cross-validation por grupos](https://scikit-learn.org/stable/modules/cross_validation.html).
- [scikit-learn: GroupKFold](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupKFold.html).
- [scikit-learn: GroupShuffleSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupShuffleSplit.html).
