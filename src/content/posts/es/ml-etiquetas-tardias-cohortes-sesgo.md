---
id: "P162-DELAYED"
title: "Etiquetas tardías en ML: por qué una accuracy temprana puede engañar"
published: "2026-11-30T13:30:00Z"
locale: "es"
translationKey: "ml-delayed-labels-cohorts-selection-bias"
slug: "ml-etiquetas-tardias-cohortes-sesgo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P092", "P162-DRIFT"]
description: "Sigue una cohorte sintética para entender cómo la llegada desigual de etiquetas afecta a las métricas de un modelo."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "monitorizacion", "etiquetas", "evaluacion"]
---

El panel de un modelo indica una accuracy del 100 %. Una semana después, la cifra para las mismas predicciones baja al 70 %. El modelo no ha cambiado y tampoco ha rehecho ninguna predicción: lo que ha cambiado es la cantidad de resultados conocidos.

En muchos problemas, la respuesta correcta no está disponible en el momento de predecir. Una incidencia puede tardar días en resolverse y algunos casos pueden no recibir nunca una etiqueta. Si medimos solo los casos que ya tienen respuesta, la métrica describe ese subconjunto, que no siempre representa al resto.

Vamos a seguir una cohorte pequeña y ficticia para entender el problema. No es una estimación de un sistema real: hemos elegido deliberadamente los tiempos y resultados para hacer visible el sesgo.

## Tres momentos diferentes

Para cada predicción necesitamos distinguir al menos:

1. **Cuándo se hizo la predicción.** Determina a qué cohorte pertenece.
2. **Cuándo se produjo o verificó el resultado.** Depende de la definición del problema.
3. **Cuándo estuvo disponible la etiqueta para calcular la métrica.** Puede ser posterior al resultado por revisiones, cargas o retrasos de integración.

```text
predicción ───────────── resultado ────────── etiqueta disponible
     │                                                │
     └──── cohorte por fecha                          └─ entra en la métrica
```

El instante en que ejecutamos el informe es el **corte de evaluación**. Una etiqueta que llega después de ese corte no estaba disponible para el informe anterior, aunque hoy conozcamos su valor. Para reproducir informes históricos debemos conservar o reconstruir esa información de disponibilidad y sus versiones.

## Diez predicciones, dos informes

Un modelo ficticio hace diez predicciones el 1 de enero. El ejercicio construye dos grupos de llegada:

| Etiquetas | Cuándo están disponibles | Aciertos entre ellas |
| --- | --- | ---: |
| Primeras cinco | 3 de enero | 5 de 5 |
| Otras cinco | 13 de enero | 2 de 5 |

Comparamos dos cortes para la **misma cohorte** de predicciones del 1 de enero. No tratamos las etiquetas pendientes como aciertos ni como errores:

| Corte del informe | Etiquetas disponibles | Cobertura | Accuracy entre casos etiquetados |
| --- | ---: | ---: | ---: |
| 4 de enero | 5 de 10 | 50 % | 5/5 = 100 % |
| 16 de enero | 10 de 10 | 100 % | 7/10 = 70 % |

En el primer corte, el `100 %` es correcto **para las cinco etiquetas disponibles**. Sería incorrecto presentarlo como accuracy de las diez predicciones: aún faltaban cinco resultados, y en este ejemplo precisamente los casos tardíos concentran tres errores. Una cobertura del `50 %` no nos dice por sí sola cuál será la accuracy final ni la dirección del cambio.

Tampoco podemos concluir que el modelo empeoró entre los dos informes. Estamos evaluando las mismas predicciones; cambió el conjunto de casos para los que conocemos la respuesta. Con diez ejemplos, incluso el resultado completo es demasiado pequeño para sacar conclusiones generales sobre el modelo.

## Madurar una cohorte ayuda, pero no resuelve todo

Una opción es esperar un plazo antes de publicar la métrica principal: por ejemplo, evaluar predicciones con al menos catorce días de antigüedad. Para elegir ese plazo hay que estudiar los retrasos reales y el significado de la etiqueta, no tomar el número de este ejercicio como regla universal.

En nuestro escenario todas las etiquetas llegan antes de que transcurran catorce días. En la práctica, algunas pueden tardar más, llegar corregidas o no aparecer nunca. Por eso una ventana de maduración debe acompañarse de **cobertura**, fecha de corte y una política para actualizar informes. Etiqueta pendiente no significa automáticamente etiqueta negativa.

La cobertura global también puede ocultar diferencias. Si ciertos tipos de caso se revisan más despacio o solo se etiquetan las decisiones que alguien impugna, la muestra observada puede estar seleccionada. Comparar cobertura y resultados por grupos pertinentes puede revelar problemas, siempre que haya datos suficientes y se respeten los requisitos de privacidad. Incluso con cobertura alta, conviene entender qué casos faltan y por qué.

## De la predicción a la métrica

Una implementación necesita una forma estable de asociar cada resultado con la predicción y la versión de modelo correspondientes. Además del tiempo, conviene definir qué hacer ante etiquetas duplicadas, correcciones, cambios de definición y predicciones sin resultado. Si una corrección modifica un informe anterior, debe quedar claro qué versión y corte se están consultando.

El núcleo del ejercicio selecciona primero la cohorte y después filtra por disponibilidad:

```python
cohort = [r for r in rows if start <= r.predicted_at < end]
labeled = [r for r in cohort if r.label_available_at <= as_of]
correct = sum(r.prediction == r.label for r in labeled)
accuracy = correct / len(labeled) if labeled else None
coverage = len(labeled) / len(cohort) if cohort else None
```

Los intervalos de cohorte incluyen el inicio y excluyen el final; la disponibilidad en el instante exacto del corte sí se incluye. Sin etiquetas disponibles, la accuracy está **sin definir**, no es cero. Si la cohorte está vacía, tampoco hay una cobertura que calcular.

## Qué observar mientras esperamos

Podemos vigilar disponibilidad del servicio, errores de esquema, características de entrada, volumen y distribución de predicciones. Son señales útiles para investigar, pero no sustituyen una medición de calidad con etiquetas. Un cambio en las entradas puede coexistir con calidad estable, y una distribución de entradas estable no demuestra que las predicciones sigan siendo correctas, como vimos en la [entrega sobre drift](/posts/monitorizacion-ml-drift-etiquetas-tardias).

Para interpretar cualquier métrica, informa del tamaño de la cohorte, número de etiquetas, cobertura, versión del modelo y corte. Añade incertidumbre y desgloses adecuados cuando el volumen lo permita. Si una alerta temprana se basa en casos parciales, debe identificarse como provisional y revisarse cuando maduren más etiquetas.

## Reproducir el laboratorio

El [código de ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/delayed-label-monitoring) construye las diez predicciones ficticias y calcula ambos informes sin dependencias externas:

```bash
cd packages/delayed-label-monitoring
python3 cohort.py
python3 -m unittest -v test_cohort.py
```

Las pruebas comprueban los dos cortes, el límite de disponibilidad, las métricas sin denominador y el rechazo de una cohorte aún sin cerrar. El ejemplo conserva todas las etiquetas futuras para simular su llegada; un servicio real no las conoce antes de que estén disponibles. Tampoco implementa almacenamiento versionado, correcciones ni un mecanismo de unión de eventos.

## Para seguir aprendiendo

- [Google: capturar resultados en pipelines de ML](https://developers.google.com/machine-learning/managing-ml-projects/pipelines), sobre etiquetas que llegan después y límites de la retroalimentación.
- [Google: monitorizar sistemas de ML](https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring), sobre la dificultad de medir calidad en datos sin etiquetar.
- [Código y pruebas de la cohorte sintética](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/delayed-label-monitoring).
- [Detectar drift sin confundirlo con pérdida de calidad](/posts/monitorizacion-ml-drift-etiquetas-tardias), la entrega anterior.
