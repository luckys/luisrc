---
id: MATH-CLUSTER-BOOTSTRAP
title: 'Bootstrap por usuario: cómo tratar predicciones que pertenecen a la misma persona'
published: 2026-10-18T00:06:30Z
locale: es
translationKey: math-cluster-bootstrap-users
slug: bootstrap-observaciones-agrupadas-por-usuario
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P082]
description: 'Compara el remuestreo de predicciones con el de usuarios completos y descubre qué incertidumbre captura cada procedimiento.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [estadistica, bootstrap, inferencia, machine-learning]
---

Un clasificador acierta 133 de 200 predicciones. Antes de comunicar su **accuracy** del 66,5 %, quieres acompañarla de un intervalo que refleje la incertidumbre de la evaluación. ¿Puedes tratar las 200 predicciones como si procedieran de 200 personas independientes?

No necesariamente. En este ejemplo ficticio hay 20 usuarios y diez predicciones por usuario. Sus resultados pueden parecerse porque comparten contexto o características. Si remuestreamos predicciones individuales, ignoramos esa agrupación al construir cada réplica.

En [el artículo anterior sobre inferencia y bootstrap](/posts/inferencia-bootstrap-intervalos-confianza) dejamos como ejercicio remuestrear usuarios completos. Aquí lo resolvemos y comparamos ambos procedimientos sobre los mismos datos.

## Primero decide qué quieres estimar

Medimos la **accuracy global por predicción**: número total de aciertos dividido entre número total de predicciones. En la muestra son 133 aciertos de 200. No estamos estimando el porcentaje de usuarios para los que el modelo acierta siempre.

Como cada persona aporta exactamente diez predicciones, esa accuracy coincide aquí con la media de las accuracies individuales. Si los usuarios aportaran cantidades distintas, la accuracy global daría más peso a quienes tienen más predicciones. La media de accuracies por usuario daría el mismo peso a cada persona. Las dos responden a preguntas distintas.

Para ver la diferencia, considera dos personas: una acierta dos de dos y la otra cero de ocho. La accuracy por predicción es $2/10=20\%$; la media de las accuracies por persona es $(100\%+0\%)/2=50\%$. El laboratorio calcula ambas con `accuracy_summary` y comprueba también que coinciden cuando los grupos tienen igual tamaño. Son dos estimadores de la muestra, no dos intervalos ni una demostración de representatividad.

La unidad para remuestrear depende de cómo se han obtenido los datos y de la población a la que queremos generalizar. Para este ejemplo suponemos que los usuarios son unidades independientes entre sí y que cada uno aporta su conjunto de predicciones. Es una suposición del ejercicio, no algo que podamos confirmar con los 20 registros.

## Remuestrear filas y remuestrear usuarios

En un **bootstrap por predicción**, cada réplica toma 200 resultados individuales con reemplazo. Una predicción puede repetirse y otra quedar fuera. La réplica no conserva qué resultados pertenecían a la misma persona.

En un **bootstrap por usuario**, cada réplica elige 20 usuarios con reemplazo. Cuando se elige a una persona, se copian juntas todas sus predicciones. Si se elige dos veces, su grupo completo aparece dos veces; otras personas pueden quedar fuera.

<img src="/assets/visuals/cluster-bootstrap/resampling.svg" alt="Comparación de un remuestreo de predicciones individuales con otro que copia grupos completos de predicciones de cada usuario." width="900" height="430" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/cluster-bootstrap/resampling.svg).

El dibujo usa tres predicciones por persona para que sea fácil seguirlo. El laboratorio usa diez. Al mantener las observaciones juntas, el segundo procedimiento conserva la estructura observada dentro de cada grupo; no inventa usuarios nuevos ni corrige una muestra seleccionada de forma sesgada.

## Una comparación con datos sintéticos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/cluster-bootstrap) construye 20 usuarios con entre dos y diez aciertos cada uno. Sus resultados son ficticios y se han elegido para ilustrar diferencias entre personas. En ambos métodos se calcula la accuracy global en cada una de **5.000 réplicas** y se toman los percentiles 2,5 y 97,5, con interpolación lineal. La semilla es 17.

| Remuestreo | Estimación original | Intervalo percentile nominal del 95 % |
| --- | ---: | ---: |
| Predicciones individuales | 66,5 % | [60,0 %, 73,0 %] |
| Usuarios completos | 66,5 % | [57,0 %, 76,0 %] |

El mismo punto estimado aparece en las dos filas porque la muestra original no ha cambiado. Lo que cambia es cómo se forman las réplicas. Aquí, elegir varios usuarios con pocos o muchos aciertos hace variar la accuracy más que mezclar predicciones individuales.

Eso no significa que el intervalo por usuario sea **siempre** más ancho en cualquier muestra. La diferencia depende de los datos, el estimador, el método y la estructura de dependencia. Tampoco hemos medido la cobertura del procedimiento con múltiples muestras de una población conocida: estas cifras describen una ejecución del laboratorio.

## El código que conserva las observaciones de cada usuario

Este fragmento pertenece a `interval` en [bootstrap.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/cluster-bootstrap/bootstrap.py). `groups` contiene una lista de resultados por usuario y `rng` es un generador local con semilla fija:

```python
selected = rng.choices(groups, k=len(groups))
sample = [value for group in selected for value in group]
estimates.append(fmean(sample))
```

La primera línea selecciona tantos grupos como había inicialmente. La segunda los reúne sin separar antes las observaciones de la misma persona. La tercera calcula la proporción global de aciertos de esa réplica. El archivo completo también implementa el remuestreo por filas y la selección de percentiles.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/cluster-bootstrap
python3 bootstrap.py
python3 -m unittest -v
```

Las cinco pruebas comprueban reproducibilidad, interpolación, estimadores con grupos desiguales y un caso extremo en el que cada persona acierta siempre o falla siempre. No certifican que el intervalo tenga una cobertura determinada en una aplicación real.

## Qué no resuelve este intervalo

**Pocos grupos.** Aunque tengamos muchas predicciones, solo hay 20 usuarios distintos. El intervalo depende de las personas observadas y puede ser inestable. Aumentar el número de réplicas mejora la precisión del cálculo Monte Carlo, pero no añade usuarios a la muestra.

**Dependencia entre grupos.** Si varias personas pertenecen al mismo equipo o centro, quizá la unidad independiente esté en otro nivel. Un diseño jerárquico puede requerir otro procedimiento. El remuestreo debe reflejar el diseño de muestreo y la pregunta; no basta con agrupar siempre por usuario. El trabajo sobre [cluster bootstrap en datos de medidas repetidas](https://pmc.ncbi.nlm.nih.gov/articles/PMC7148287/) explica esta relación.

**Sesgo y cambios futuros.** Si solo se evalúan personas fáciles de clasificar, el intervalo no repara esa selección. Tampoco incluye la variación de entrenar de nuevo el modelo: en el laboratorio solo remuestreamos resultados ya obtenidos.

Antes de aplicar el ejemplo, escribe qué población te interesa, cómo se seleccionaron sus unidades y qué media quieres comunicar. Esa decisión determina si conservar cada grupo completo es adecuado y cómo interpretar el resultado.

## Referencias

- [Deen y de Rooij: cluster bootstrap para medidas repetidas](https://pmc.ncbi.nlm.nih.gov/articles/PMC7148287/).
- [Análisis de datos agrupados y bootstrap con pocos grupos](https://pmc.ncbi.nlm.nih.gov/articles/PMC5965657/).
- [NIST: interpretación de intervalos de confianza](https://www.itl.nist.gov/div898/handbook/prc/section1/prc14.htm).
