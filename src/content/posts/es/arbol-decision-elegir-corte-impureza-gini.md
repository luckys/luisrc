---
id: ML-TREE-GINI-SPLITS
title: 'Cómo elige un árbol de decisión un corte con impureza de Gini'
published: 2026-10-18T01:04:30Z
locale: es
translationKey: ml-tree-gini-splits
slug: arbol-decision-elegir-corte-impureza-gini
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P090]
description: 'Calcula la impureza ponderada de varios cortes y descubre cómo el tamaño mínimo de hoja cambia la elección de un árbol.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, arboles, clasificacion, python]
---

Un árbol de decisión empieza con todos los ejemplos de entrenamiento y debe elegir una primera pregunta. Si la variable es la distancia de un envío, ¿debería preguntar si está por debajo de 3,5, de 4,5 o de otro valor?

En [la introducción a árboles y ensembles](/posts/arboles-random-forest-gradient-boosting) vimos que un corte busca separar clases. Ahora calcularemos varios candidatos para entender qué significa **reducir la impureza**, por qué importa el tamaño de cada grupo y qué ocurre cuando dos cortes empatan.

## Ocho envíos para una primera pregunta

Usaremos datos inventados. La distancia está expresada en una unidad elegida para el ejemplo; la etiqueta es `1` si el envío llegó tarde y `0` si no:

| Distancia | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Retraso | 0 | 0 | 0 | 1 | 0 | 1 | 1 | 1 |

Hay cuatro etiquetas de cada clase. Consideraremos preguntas de la forma `distancia <= umbral`, con cortes entre valores consecutivos. Un envío igual al umbral iría a la izquierda; en este ejemplo los umbrales son puntos medios y ningún envío coincide exactamente con ellos.

## Primero medimos la mezcla del nodo

Para un nodo con dos clases, la **impureza de Gini** es:

$$
G=1-p_0^2-p_1^2,
$$

siendo $p_0$ y $p_1$ las proporciones de cada clase en ese nodo. Cuando todos los ejemplos son de una misma clase, $G=0$. En un nodo binario dividido a partes iguales entre las dos, $G=0,5$, su máximo.

En la raíz tenemos cuatro ceros y cuatro unos:

$$
G_{\text{raíz}}=1-(4/8)^2-(4/8)^2=0,5.
$$

Gini mide mezcla de etiquetas en las muestras del nodo. **No es una tasa de error observada** ni una medida directa de si una predicción futura será correcta.

## Probemos el corte en 3,5

```text
                  8 envíos: 4 sin retraso, 4 con retraso
                              Gini = 0,5
                         distancia <= 3,5
                          /              \
             Sí: 3 envíos                 No: 5 envíos
             etiquetas 0, 0, 0            etiquetas 1, 0, 1, 1, 1
             Gini = 0                     Gini = 0,32
```

La izquierda es pura. La derecha tiene un cero y cuatro unos, así que $1-(1/5)^2-(4/5)^2=0,32$. Para valorar el corte completo no sumamos las impurezas sin más: ponderamos cada grupo por la fracción de ejemplos que contiene.

$$
G_{\text{corte}}=\frac{3}{8}\cdot 0+\frac{5}{8}\cdot 0,32=0,20.
$$

La **ganancia de impureza en este nodo** es $0,5-0,20=0,30$. En esta comparación todos los envíos tienen el mismo peso. Si se usan pesos por muestra, las proporciones y ponderaciones deben tenerlos en cuenta.

## Otro corte y un empate

Con el umbral 4,5, la izquierda contiene tres ceros y un uno; la derecha, un cero y tres unos. Cada lado tiene Gini $0,375$ y la impureza ponderada también es $0,375$. Su ganancia es solo $0,125$.

| Umbral | Tamaño izquierda / derecha | Gini ponderado | Ganancia local |
| ---: | ---: | ---: | ---: |
| 3,5 | 3 / 5 | 0,200 | 0,300 |
| 4,5 | 4 / 4 | 0,375 | 0,125 |
| 5,5 | 5 / 3 | 0,200 | 0,300 |

El corte en **5,5** empata con el de 3,5: a la izquierda quedan cuatro ceros y un uno; a la derecha, tres unos. Ambos obtienen la misma ganancia en la raíz, aunque distribuyen los ejemplos de forma diferente.

Nuestro laboratorio desempata eligiendo el umbral menor, considerando iguales diferencias inferiores a $10^{-12}$. Es una regla explícita del ejemplo, no una promesa sobre el desempate de todas las bibliotecas. El cálculo usa coma flotante, por lo que dos valores matemáticamente iguales pueden diferir en sus últimas cifras.

## Una restricción puede cambiar la pregunta

Si exigimos un mínimo de **cuatro muestras por hoja**, los cortes 3,5 y 5,5 dejan de ser válidos: uno de sus lados tendría solo tres. Con estas ocho observaciones, 4,5 es el único corte posible que respeta la condición.

<iframe src="/assets/visuals/tree-gini-splits/" title="Comparar cortes de un árbol de decisión" loading="lazy" width="100%" height="1050" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/tree-gini-splits/) y cambia el mínimo de muestras. La tabla muestra todos los cortes válidos, sus tamaños y su ganancia. Si dos cortes empatan, el visor indica ambos y señala cuál escoge el laboratorio.

Limitar el tamaño de las hojas puede evitar divisiones basadas en muy pocos casos. No garantiza por sí solo un árbol que generalice bien: también reduce las divisiones posibles y puede impedir que el modelo represente una relación útil. Para decidirlo necesitamos una partición de validación apropiada.

## Del primer corte al árbol completo

Un árbol puede repetir el procedimiento dentro de cada nodo hijo, usando solo las observaciones que llegaron a él y comparando también otras variables disponibles. Esta búsqueda es habitualmente **greedy**: elige un corte según su mejora local, no garantiza el árbol completo óptimo.

En clasificación, una hoja puede asignar probabilidades a partir de las proporciones de sus clases de entrenamiento. Una hoja con un solo caso positivo puede devolver 100 % en train, pero eso no demuestra que esa probabilidad esté calibrada para envíos nuevos.

Profundidad, mínimo de muestras y poda controlan distintas partes del crecimiento. En scikit-learn, `min_samples_leaf` limita el tamaño de los nodos hoja y `min_impurity_decrease` aplica un criterio de disminución ponderada que también considera la proporción del dataset que alcanza el nodo. En la raíz de nuestro ejemplo esa proporción es uno; en nodos posteriores no tiene por qué serlo. La [documentación del estimador](https://scikit-learn.org/stable/modules/generated/sklearn.tree.DecisionTreeClassifier.html) detalla las opciones y el tratamiento de pesos.

## Comprueba los números

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/tree-gini-splits) evalúa un único nodo con una feature numérica. Para cada candidato permitido calcula la impureza ponderada:

```python
impurity = (len(left) * gini(left) + len(right) * gini(right)) / len(rows)
gain = parent - impurity
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/tree-gini-splits
python3 gini.py
python3 -m unittest -v
```

Las pruebas comprueban las impurezas, el empate, el cambio al exigir cuatro muestras y que no se separan ejemplos con el mismo valor de entrada. El ejemplo no entrena un árbol completo ni compara rendimiento sobre datos reservados.

Como ejercicio, cambia la etiqueta del envío de distancia 4 de `1` a `0`. Calcula de nuevo la impureza de la raíz y compara los candidatos con el programa. ¿Sigue existiendo el empate? Explica el resultado antes de considerar cuál funcionaría mejor en datos futuros.

## Referencias

- [scikit-learn: criterios de división de árboles](https://scikit-learn.org/stable/modules/tree.html).
- [scikit-learn: parámetros de DecisionTreeClassifier](https://scikit-learn.org/stable/modules/generated/sklearn.tree.DecisionTreeClassifier.html).
