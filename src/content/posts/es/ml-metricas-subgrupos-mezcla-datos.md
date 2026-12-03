---
id: "P166-SUBGROUPS"
title: "Métricas por subgrupo: cuándo una media global no cuenta toda la historia"
published: "2026-12-04T13:30:00Z"
locale: "es"
translationKey: "ml-subgroup-metrics-data-mix"
slug: "ml-metricas-subgrupos-mezcla-datos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P093", "P166-RESPONSIBLE"]
description: "Compara métricas por condición y descubre cómo la mezcla de datos puede cambiar una accuracy global."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "evaluacion", "metricas", "ia-responsable"]
---

Dos informes evalúan un sistema de reconocimiento en entornos distintos. Uno muestra una accuracy cercana al 84 % y el otro, al 26 %. La diferencia parece enorme. Antes de concluir que uno de los sistemas es mejor, conviene preguntar qué tipo de grabaciones contiene cada evaluación.

En este artículo construiremos un ejemplo ficticio donde el rendimiento observado es igual dentro de cada condición, pero las medias globales difieren porque la proporción de casos cambia. Después veremos qué puede y qué no puede responder una comparación por subgrupos.

## Qué es un subgrupo de evaluación

Un **subgrupo** o *slice* reúne ejemplos que comparten una característica relevante para la pregunta: idioma, tipo de dispositivo, nivel de ruido o región, entre muchas otras. La [model card](/posts/ia-responsable-model-card-riesgos) puede recoger esos resultados junto con el tamaño de cada muestra y las limitaciones conocidas.

La elección no es automática. Si una aplicación transcribe conversaciones en entornos ruidosos, una media global puede ocultar un mal resultado en esos entornos. Si afecta a personas, también puede ser necesario evaluar diferencias entre grupos pertinentes, con cuidado de no exponer datos sensibles y de contar con contexto suficiente para interpretar la comparación.

## Dos evaluaciones con mezclas distintas

Imaginemos dos evaluaciones independientes, A y B. Las grabaciones se clasifican en dos condiciones definidas de antemano: **claras** y **ruidosas**. Los recuentos están fabricados para el ejemplo; no proceden de un modelo ni de usuarios reales.

| Evaluación | Claras: aciertos / total | Accuracy en claras | Ruidosas: aciertos / total | Accuracy en ruidosas |
| --- | ---: | ---: | ---: | ---: |
| A | 90 / 100 | 90 % | 2 / 10 | 20 % |
| B | 9 / 10 | 90 % | 20 / 100 | 20 % |

Dentro de cada condición las tasas observadas son iguales. Sin embargo, A contiene muchas más grabaciones claras, mientras que B contiene muchas más ruidosas. Al sumar aciertos y casos obtenemos:

```text
A: (90 + 2) / (100 + 10) = 92/110 ≈ 83,6 %
B: (9 + 20) / (10 + 100) = 29/110 ≈ 26,4 %
```

La media global de cada evaluación pondera cada condición según su presencia en esa muestra. Como la condición clara tiene una tasa mayor en ambas evaluaciones, la evaluación que incluye más casos claros obtiene una media mayor.

```text
A: 100 claras +  10 ruidosas ──→ mayor peso de la condición clara
B:  10 claras + 100 ruidosas ──→ mayor peso de la condición ruidosa
```

En estos datos, la diferencia global se explica aritméticamente por la mezcla elegida. No hemos demostrado que un modelo cause mejores o peores resultados en la realidad. Tampoco es una comparación justa de dos modelos sobre los mismos ejemplos: las evaluaciones usan poblaciones distintas.

## Usar una mezcla común como pregunta hipotética

Podemos plantear otra pregunta: «¿Qué media obtendríamos si ambas evaluaciones tuvieran mitad de casos claros y mitad ruidosos, manteniendo estas tasas observadas?». Aplicando pesos iguales:

```text
0,5 × 90 % + 0,5 × 20 % = 55 %
```

El resultado es `55 %` para A y B porque sus tasas por condición coinciden. Esta cifra **no reemplaza** la accuracy observada de ninguna de las dos muestras: responde a una mezcla hipotética. Una mezcla `50/50` no es necesariamente la adecuada para el uso real. Elegir otra población de referencia produciría otra media y hay que explicar por qué se han elegido esos pesos.

Además, ponderar no corrige automáticamente errores de etiqueta, diferencias dentro de cada condición ni factores que no hemos medido. Para comparar candidatos, cuando sea posible conviene evaluarlos también sobre los mismos ejemplos reservados y registrar qué condiciones representa ese conjunto.

El siguiente visor permite cambiar la proporción de casos claros en cada evaluación, manteniendo fijas las tasas de cada condición. Para mezclas diferentes de las originales, las medias son cálculos hipotéticos, no resultados observados.

<iframe src="/assets/interactive/subgroup-mix/explorer.html" title="Comparación interactiva de mezclas de subgrupos" loading="lazy" style="width:100%;height:850px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la comparación en una pestaña](/assets/interactive/subgroup-mix/explorer.html).

## El tamaño de cada grupo importa

En la tabla, `9/10` y `90/100` son ambos `90 %`, pero no contienen la misma cantidad de evidencia. Un acierto más o menos entre diez ejemplos cambia diez puntos porcentuales; entre cien cambia un punto. Que dos porcentajes observados coincidan no demuestra que sus rendimientos reales sean idénticos.

Por eso publicamos **numerador y denominador**, no solo porcentajes. En una evaluación real conviene acompañar las estimaciones de intervalos de incertidumbre apropiados para el diseño y tener en cuenta dependencias: varias grabaciones de una misma persona o dispositivo pueden no ser observaciones independientes. Si un grupo tiene muy pocos casos, la respuesta responsable puede ser «no hay evidencia suficiente» y planificar una recogida mejor.

## Una métrica no responde a todas las preguntas

La accuracy cuenta todos los aciertos, pero puede ocultar clases poco frecuentes o errores de distinto coste. Según la tarea puede interesar revisar **recall**, **precision**, falsos positivos, falsos negativos o métricas específicas por condición. Hay que describir qué representa cada denominador y cómo se obtuvieron las etiquetas.

Tampoco existe una única cifra que demuestre que un sistema es justo. Los grupos y métricas relevantes dependen del contexto, del daño posible y de las personas afectadas. Una diferencia observada merece investigación; por sí sola no identifica su causa. La [guía de Google sobre evaluación de sesgos](https://developers.google.com/machine-learning/crash-course/fairness/evaluating-for-bias) presenta varias preguntas y métricas que pueden ser pertinentes según el caso.

## Reproducir la comparación

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/subgroup-mix-metrics) guarda los cuatro pares de recuentos y calcula tanto las medias observadas como la media con pesos iguales:

```python
total_correct = sum(group.correct for group in groups.values())
total_examples = sum(group.total for group in groups.values())
overall = total_correct / total_examples
common_mix = sum(groups[name].accuracy * weights[name] for name in groups)
```

Desde la raíz del repositorio de ejemplos:

```bash
cd packages/subgroup-mix-metrics
python3 mix.py
python3 -m unittest -v test_mix.py
```

Las pruebas verifican los recuentos, las tasas por condición y la mezcla común, y rechazan recuentos o pesos inválidos. El ejemplo no entrena un modelo, no calcula intervalos y no evalúa equidad de un producto; sirve para practicar la lectura de una tabla.

## Para seguir aprendiendo

- [Google: analizar datos por subgrupos y cambios en la mezcla](https://developers.google.com/machine-learning/guides/good-data-analysis), sobre denominadores y análisis por segmentos.
- [Google: evaluar sesgos](https://developers.google.com/machine-learning/crash-course/fairness/evaluating-for-bias), para explorar métricas según el contexto.
- [Código y pruebas del ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/subgroup-mix-metrics).
- [Model cards y límites de un modelo](/posts/ia-responsable-model-card-riesgos), la entrega anterior.
