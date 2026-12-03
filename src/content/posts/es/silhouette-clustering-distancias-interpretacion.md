---
id: ML-SILHOUETTE-EXPLAINED
title: 'Silhouette en clustering: qué mide y qué puede esconder una media'
published: 2026-10-18T01:05:30Z
locale: es
translationKey: ml-silhouette-explained
slug: silhouette-clustering-distancias-interpretacion
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P091]
description: 'Calcula silhouette para cada observación, interpreta una puntuación negativa y descubre los límites de comparar particiones por su media.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, clustering, metricas, python]
---

Un algoritmo divide tus datos en grupos y devuelve una silhouette media de 0,83. ¿Es una buena segmentación? La cifra sugiere que, según las distancias utilizadas, los puntos están relativamente cerca de su grupo y lejos de otros. Pero no nos dice por sí sola si los grupos sirven para tomar una decisión ni si todas las observaciones están bien representadas.

En [el artículo sobre clustering](/posts/clustering-kmeans-dbscan-estabilidad) usamos esta métrica para comparar particiones. Ahora calcularemos sus componentes para un punto y veremos qué se pierde al resumir todas las observaciones con una sola media.

## Seis puntos en una recta

Usaremos distancias absolutas entre puntos de una dimensión y dos asignaciones inventadas. Primero agrupamos los tres puntos de la izquierda y los tres de la derecha:

```text
Coordenada:   0       1       2             8       9       10
Grupo:        A       A       A             B       B        B
              └────── A ──────┘             └────── B ──────┘
```

La distancia entre 1 y 2 es 1; entre 1 y 8 es 7. La coordenada podría representar una medida numérica, pero aquí no interpretamos los grupos como categorías reales.

## Dos distancias medias para cada punto

Para una observación $i$ necesitamos:

- **$a(i)$:** distancia media desde $i$ a las demás observaciones de su propio grupo. No se incluye la distancia del punto a sí mismo.
- **$b(i)$:** para cada otro grupo, calculamos la distancia media desde $i$ a todos sus integrantes; $b(i)$ es la menor de esas medias.

Con más de dos grupos, $b(i)$ no tiene por qué ser la distancia al punto individual más cercano de otra agrupación. Primero promediamos dentro de cada grupo alternativo y después escogemos la menor media.

Para el punto **1**, su grupo A contiene también 0 y 2. La distancia a cada uno es 1:

$$
a(1)=\frac{|1-0|+|1-2|}{2}=1.
$$

El único grupo alternativo es B, con puntos 8, 9 y 10:

$$
b(1)=\frac{|1-8|+|1-9|+|1-10|}{3}=\frac{7+8+9}{3}=8.
$$

## De esas distancias a silhouette

La puntuación de una observación se calcula como:

$$
s(i)=\frac{b(i)-a(i)}{\max(a(i),b(i))}.
$$

Para el punto 1 obtenemos $(8-1)/8=0,875$. En general, si $a$ es bastante menor que $b$, el valor se acerca a **1**; cerca de **0**, ambas distancias medias son parecidas; un valor **negativo** indica que existe otro grupo cuya distancia media es menor que la del grupo asignado. Eso invita a investigar el caso, pero no demuestra que exista una etiqueta verdadera diferente.

La silhouette global suele ser la media de las puntuaciones individuales. En nuestra primera asignación es aproximadamente **0,831**.

## Qué revela un punto que la media resume

Ahora mantenemos las mismas coordenadas y trasladamos el punto 2 al grupo B. Para ese punto:

```text
Grupo A: 0, 1              Grupo B: 2, 8, 9, 10
```

Su distancia media a los demás puntos de B es $(6+7+8)/3=7$. La distancia media al grupo A es $(2+1)/2=1,5$. Por tanto, su silhouette es $(1,5-7)/7$, aproximadamente **−0,786**.

| Asignación | Silhouette del punto 2 | Silhouette media |
| --- | ---: | ---: |
| Punto 2 en A | 0,786 | 0,831 |
| Punto 2 en B | −0,786 | 0,463 |

La media baja, pero sigue siendo positiva pese al caso negativo. En un conjunto grande, además de la media, conviene examinar la distribución de puntuaciones, los tamaños de grupo y ejemplos concretos con valores bajos.

<iframe src="/assets/visuals/silhouette-explained/" title="Explorar silhouette por observación" loading="lazy" width="100%" height="1000" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/silhouette-explained/) para cambiar la asignación del punto 2 y comparar $a$, $b$ y silhouette en las seis filas. El visor evalúa dos particiones ya definidas; no ejecuta un algoritmo que las descubra.

## Cuándo no basta con mirar el número

La métrica depende de las **features, su escala y la distancia**. Cambiar kilómetros por metros en una sola columna de un problema multidimensional puede cambiar qué puntos consideramos cercanos y, con ellos, las puntuaciones. Conviene explicar esas decisiones antes de comparar resultados.

Silhouette favorece grupos compactos y separados según la distancia elegida. Una estructura alargada, curvas entrelazadas o grupos de densidad desigual pueden ser útiles para el problema y, aun así, recibir una puntuación menos favorable. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/clustering.html#silhouette-coefficient) describe esta limitación para agrupaciones no convexas.

Con **DBSCAN**, el tratamiento del ruido merece especial cuidado. Si pasamos la etiqueta `-1` a la métrica como cualquier otra, se evalúa como un grupo; si excluimos esos puntos, la media describe solo a los que permanecen. Comparar dos medias calculadas sobre poblaciones diferentes puede resultar engañoso: informa también de cuántos puntos se excluyeron.

Por último, una separación geométrica alta no demuestra que los grupos sean estables, justos o útiles. Contrasta los resultados con cambios razonables de datos y parámetros, y con la pregunta que quieres responder.

## Casos límite

Para calcular silhouette global se necesitan al menos **dos grupos y menos grupos que observaciones**. Con un solo grupo no existe otro con el que comparar; si cada punto tiene su propio grupo tampoco hay distancias internas de las que obtener una media.

Si hay un grupo de una sola observación entre otros grupos válidos, su $a(i)$ no está definida porque no tiene compañeros. Por convención, **scikit-learn asigna 0** a esa observación. En el laboratorio hacemos lo mismo y mostramos $a$ como ausente. Si ambas distancias son cero porque los puntos coinciden, usamos también 0 para evitar una división entre cero.

## Reproduce los cálculos

El [laboratorio en Python](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/silhouette-explained) usa la biblioteca estándar y calcula distancias absolutas. El núcleo obtiene la media del grupo propio y la menor media de los demás:

```python
own = [abs(point - other) for j, other in enumerate(points)
       if j != i and labels[j] == label]
b = min(mean(abs(point - other) for j, other in enumerate(points)
             if labels[j] == group)
        for group in groups if group != label)
```

Después calcula $a$ y la puntuación, con los casos límite descritos arriba.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/silhouette-explained
python3 silhouette.py
python3 -m unittest -v
```

Las pruebas comprueban los valores del punto 1, la puntuación negativa del punto 2, los singletons, puntos coincidentes y la elección del grupo alternativo según su **distancia media**. El cálculo directo compara pares de puntos: para datasets grandes hay que considerar su coste y las opciones de muestreo de la biblioteca utilizada.

Como ejercicio, cambia la coordenada 2 por 5 y calcula su silhouette en cada grupo. ¿Qué ocurre con la interpretación cuando las distancias medias a ambos grupos son similares?

## Referencias

- [scikit-learn: silhouette por observación](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.silhouette_samples.html).
- [scikit-learn: silhouette media y opciones de muestreo](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.silhouette_score.html).
- [scikit-learn: evaluación y limitaciones de silhouette](https://scikit-learn.org/stable/modules/clustering.html#silhouette-coefficient).
