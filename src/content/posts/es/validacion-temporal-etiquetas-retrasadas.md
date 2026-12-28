---
id: ML-DELAYED-LABELS
title: 'Validación temporal con etiquetas retrasadas: qué datos conocía el modelo'
published: 2026-10-18T01:06:30Z
locale: es
translationKey: ml-delayed-label-availability
slug: validacion-temporal-etiquetas-retrasadas
draft: true
status: draft
math: false
level: intermedio
prerequisites: [P092]
description: 'Construye un corte temporal que tenga en cuenta cuándo se conoció cada etiqueta y evita entrenar con resultados que todavía no existían.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, evaluacion, data-leakage, series-temporales]
---

Un equipo quiere predecir el 1 de julio si un envío llegará con retraso. La fecha de cada envío está registrada, pero el resultado no se confirma hasta siete días después. Si entrenamos con todos los envíos anteriores al 1 de julio, estaremos usando algunas respuestas que el modelo todavía no podía conocer.

En [train, validation y test](/posts/validacion-temporal-cross-validation-seleccion) dejamos este problema como ejercicio. Vamos a resolverlo con un conjunto pequeño y fechas explícitas, antes de pensar en un pipeline de producción.

## La fecha del evento y la fecha de la etiqueta son distintas

Para cada registro nos interesan al menos dos momentos:

- **Fecha del evento:** cuándo se produjo el caso sobre el que queremos aprender.
- **Disponibilidad de la etiqueta:** cuándo supimos el resultado que usaríamos para entrenar.

En nuestro ejemplo hay un envío diario a las 00:00 UTC y su etiqueta se conoce exactamente siete días después, también a las 00:00 UTC. El modelo se entrena con un corte el **1 de julio de 2025 a las 00:00 UTC**. Suponemos que una etiqueta disponible exactamente en ese instante sí puede incorporarse y que el entrenamiento ocurre antes de utilizar el modelo para los casos posteriores al corte.

<img src="/assets/visuals/delayed-label-split/timeline.svg" alt="Antes del corte del 1 de julio, los eventos del 20 al 24 de junio tienen etiquetas disponibles; los del 25 al 30 todavía esperan confirmación." width="900" height="410" loading="lazy" style="width:100%;height:auto" />

[Ampliar la línea temporal](/assets/visuals/delayed-label-split/timeline.svg).

El envío del 24 de junio tiene resultado disponible justo en el corte. El del 25 de junio no se confirma hasta el 2 de julio. En un sistema real habría que comprobar si el proceso de ingestión y entrenamiento permite usar resultados que llegan en el mismo instante: una marca de tiempo igual no garantiza que el dato se haya procesado a tiempo.

## Compara dos filtros para el mismo corte

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/delayed-label-split) crea un registro diario ficticio entre el 20 de junio y el 3 de julio. Compara dos reglas:

| Regla de selección | Filas de entrenamiento |
| --- | ---: |
| Fecha del evento anterior al corte | 11 |
| Evento anterior y etiqueta disponible en el corte | 5 |

Las seis filas adicionales corresponden a eventos del 25 al 30 de junio. Son anteriores al corte, pero sus etiquetas aún no estaban disponibles. Seleccionarlas desde una tabla histórica que hoy ya contiene todos los resultados introduciría información futura en el entrenamiento simulado.

La comparación demuestra una diferencia de selección, **no una mejora o empeoramiento medido de accuracy**. El laboratorio no entrena un modelo y no cuantifica cuánto afectaría esa fuga a un conjunto real.

## Selecciona por disponibilidad, no solo por antigüedad

La función completa está en [split.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/delayed-label-split/split.py). Este es el filtro central; `cutoff` y las fechas incluyen zona horaria:

```python
if (record.event_at < cutoff and record.label is not None
        and record.label_available_at is not None
        and record.label_available_at <= cutoff):
    result.append(record)
```

La primera condición excluye eventos en el corte o posteriores. Las siguientes exigen una etiqueta conocida y una fecha de disponibilidad anterior o igual al corte. El criterio inclusivo es una decisión del ejemplo, no una regla que sirva para todos los sistemas.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/delayed-label-split
python3 split.py
python3 -m unittest -v
```

Las pruebas comprueban el límite exacto, etiquetas ausentes y retrasos desiguales. También rechazan un corte sin zona horaria, para no comparar por accidente horas locales ambiguas con UTC.

## Un gap de filas no siempre equivale a siete días

En un fixture con exactamente una fila al día y retraso constante, podemos relacionar posiciones y tiempo. En producción puede haber cientos de eventos una mañana y ninguno al día siguiente. Entonces excluir las últimas siete filas no equivale a excluir siete días.

Además, los resultados pueden confirmarse con retrasos distintos: un caso reciente podría estar cerrado mientras otro más antiguo sigue abierto. Por eso el laboratorio utiliza la fecha de disponibilidad de cada etiqueta. La prueba incluye un caso con retrasos desiguales para mostrar esa diferencia.

Una segunda prueba ordena diez registros ficticios y elimina las últimas siete **filas**, como si ese número representara el plazo de siete días. El resultado depende del número de eventos por periodo y de cuándo se confirman las etiquetas:

| Registro | Fecha del evento respecto al corte | Disponibilidad | Gap de siete filas | Filtro por disponibilidad |
| --- | --- | --- | --- | --- |
| `old-late` | 20 días antes | Un día después | Lo incluye | Lo excluye |
| `old-known` | 10 días antes | Un día antes | Lo incluye | Lo incluye |
| `recent-0` | Dos días antes | Un día después | Lo incluye | Lo excluye |
| `recent-7` | Dos días antes más siete horas | Una hora antes | Lo excluye | Lo incluye |

Los otros seis registros recientes también quedan fuera en ambos casos. En total, el gap conserva tres filas, dos con etiquetas futuras; el filtro conserva dos, ambas disponibles. Excluir una fila disponible puede ser una decisión conservadora deliberada, pero no sustituye detectar las dos etiquetas que todavía no podían usarse.

Este caso fuerza retrasos variables para ilustrar el mecanismo. No demuestra que un gap fijo sea siempre incorrecto: puede ser apropiado si su diseño cubre una demora conocida y se comprueba la disponibilidad real. Las cinco pruebas del laboratorio pasan con biblioteca estándar; no se ajusta ningún modelo.

El parámetro `gap` de [TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) se expresa en **número de muestras**, no en días. Puede ser útil con una estructura regular y un diseño apropiado, pero elegir su valor requiere entender qué representa cada fila. Un gap tampoco sustituye comprobar si las features estaban disponibles al predecir.

## Repite el corte para cada evaluación

En validación temporal, cada fold representa un momento de entrenamiento. Para cada uno debemos seleccionar solo etiquetas conocidas en ese momento y ajustar de nuevo las transformaciones y el modelo con los datos permitidos. Las etiquetas del periodo de evaluación pueden llegar más tarde: se usan para medir cuando estén disponibles, no para entrenar el modelo que produjo esa predicción.

Si el despliegue actualiza el modelo cada semana, la simulación debe reflejar esa frecuencia. Si lo entrena una sola vez y predice durante un mes, no sería fiel incorporar etiquetas nuevas cada día sin volver a entrenar el modelo simulado.

La disponibilidad también afecta a las **features**. Una columna que hoy contiene el estado final del envío no debería utilizarse al predecir al inicio, aunque aparezca en la tabla histórica. Google señala la importancia de comprobar qué información existe en el [momento de predicción](https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring).

## Límites del ejemplo

Aquí las fechas y etiquetas son inventadas y permanentes. Un sistema real puede recibir correcciones tardías, repetir entidades entre train y test o registrar una fecha de evento distinta de la fecha de ingestión. Para reconstruir el pasado quizá necesite conservar versiones históricas, no solo la última etiqueta y la última versión de cada feature.

También puede haber **sesgo por etiquetas pendientes**: si los casos difíciles tardan más en cerrarse, entrenar únicamente con los disponibles cambia la composición de la muestra. Excluir información futura es necesario, pero no garantiza que lo que queda represente bien el comportamiento futuro.

Como ejercicio, añade al fixture un envío del 20 de junio cuya etiqueta llegue el 3 de julio y otro del 29 que llegue el 30 de junio. Comprueba que el primero queda fuera y el segundo entra en el corte del 1 de julio. Después decide cómo registrarías una corrección posterior sin alterar lo que el modelo podía saber en esa fecha.

## Referencias

- [scikit-learn: TimeSeriesSplit y gap](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html).
- [Google: monitorización y disponibilidad de features](https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring).
- [scikit-learn: estrategias de validación cruzada](https://scikit-learn.org/stable/modules/cross_validation.html).
