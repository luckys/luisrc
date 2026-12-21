---
id: P167-SUBGROUP-GATE
title: 'Una accuracy global igual puede ocultar una regresión en un subgrupo'
published: 2026-12-06T14:00:00Z
locale: es
translationKey: ml-promotion-subgroup-regressions
slug: ml-promocion-regresion-subgrupos
draft: true
status: draft
level: intermedio
prerequisites: [P167-ML-CICD, P166-SUBGROUPS]
description: 'Compara dos candidatos sobre los mismos ejemplos y diseña una puerta que no trate la falta de evidencia como éxito.'
author: 'Luis Ramírez Calle'
series: 'MLOps e inferencia'
tags: [mlops, evaluacion, metricas, modelos]
---

Un candidato obtiene exactamente la misma accuracy que el modelo de referencia sobre 100 ejemplos. Una puerta que solo vigila la media global lo aprobaría. Sin embargo, al examinar diez casos de una condición poco frecuente, sus aciertos bajan de ocho a tres.

La [puerta de promoción anterior](/posts/cicd-ct-modelos-validacion-promocion) detectaba una caída global; la entrega sobre [mezcla de subgrupos](/posts/ml-metricas-subgrupos-mezcla-datos) comparaba poblaciones distintas. Aquí evaluamos **ambos modelos sobre los mismos casos** y preguntamos qué evidencia exige una puerta antes de aprobar el cambio.

## Un empate que esconde cambios diferentes

Los datos siguientes son sintéticos y fueron construidos para mostrar el mecanismo; no proceden de usuarios ni de modelos entrenados.

| Condición | Casos | Referencia | Candidato | Cambio de accuracy |
| --- | ---: | ---: | ---: | ---: |
| Común | 90 | 80/90 | 85/90 | +5,6 puntos |
| Rara | 10 | 8/10 | 3/10 | −50 puntos |
| **Total** | **100** | **88/100** | **88/100** | **0 puntos** |

La mejora de cinco aciertos en la condición común compensa los cinco aciertos perdidos en la rara. Una media global correcta puede ser insuficiente para decidir una promoción.

```text
mismos 100 casos ──→ referencia ──→ 88 aciertos ──┐
                 └─→ candidato  ──→ 88 aciertos ──┴─→ global empata
                               condición rara: 8/10 → 3/10
```

<iframe src="/assets/interactive/ml-puerta-subgrupos/explorer.html" title="Resultados globales y por condición para una puerta de promoción" loading="lazy" width="100%" height="360" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/ml-puerta-subgrupos/explorer.html). Muestra resultados guardados del experimento local.

## Una política explícita y sus tres resultados

El [laboratorio](https://github.com/luckys/luisrc-blog/tree/main/examples/ml-puerta-subgrupos) aplica, para la métrica global y cada condición obligatoria, una caída máxima de **cinco puntos porcentuales** respecto a la referencia. Exige diez casos por condición. Ambos umbrales son deliberadamente ilustrativos: diez casos no proporcionan una estimación precisa.

| Situación | Resultado de la puerta |
| --- | --- |
| Hay suficientes casos y ninguna caída supera el límite | `pass` |
| Hay suficientes casos y alguna caída supera el límite | `reject` |
| Falta un grupo obligatorio o no alcanza el mínimo | `insufficient` |

Si coinciden una regresión y evidencia insuficiente, la implementación devuelve `insufficient` como decisión general y conserva el detalle de cada grupo. Ninguno de los dos resultados autoriza la promoción. En nuestro ejemplo, la métrica global pasa, pero el grupo raro falla y la decisión es `reject`.

Archivo: `examples/ml-puerta-subgrupos/gate.py`, regla aplicada a un conjunto no vacío.

```python
baseline = sum(r.baseline_correct for r in selected)
candidate = sum(r.candidate_correct for r in selected)
passes = Fraction(baseline - candidate, len(selected)) <= max_drop
```

La diferencia es absoluta, en proporción de ejemplos; cinco puntos equivalen a `Fraction(1, 20)`. Usar fracciones hace explícita la comparación en el límite para este ejemplo. Cada fila contiene el identificador, condición y resultado de ambos modelos para el mismo caso; se rechazan identificadores duplicados. Que estén en la misma fila es un **supuesto de entrada**, no una comprobación independiente de procedencia o correspondencia con los datos originales.

## Qué no demuestra pasar esta puerta

La accuracy no describe por sí sola el coste de falsos positivos y negativos, la calibración, la latencia o la justicia de un sistema. Las condiciones relevantes y los grupos que pueden verse afectados dependen del uso. Una diferencia observada tampoco identifica su causa; la [guía de evaluación de Google](https://developers.google.com/machine-learning/crash-course/fairness/evaluating-for-bias) explica por qué las métricas agregadas pueden ocultar resultados distintos entre grupos.

Diez casos permiten calcular `3/10`, pero un solo acierto cambia el resultado diez puntos. Una decisión real necesita un plan estadístico acorde al diseño, intervalos o pruebas apropiadas para resultados emparejados, muestras representativas y atención a observaciones dependientes. Comparar muchos grupos aumenta además las oportunidades de hallar diferencias por azar. No basta con copiar el mínimo o el umbral del ejemplo.

Si la condición es demasiado escasa o faltan etiquetas, conserva el estado de evidencia insuficiente y decide cómo obtener datos o escalar la revisión. Evita interpretar ausencia de medidas como cero errores. Tampoco promociones automáticamente solo por pasar estas comprobaciones: deben verificarse la identidad del artefacto evaluado, su compatibilidad con serving y las demás condiciones operativas.

## Reproducir

Con Python 3, desde la raíz del blog:

```bash
python3 examples/ml-puerta-subgrupos/run.py
python3 -m unittest discover -s examples/ml-puerta-subgrupos -p 'test_*.py' -v
```

Las cinco pruebas cubren la regresión oculta, grupos ausentes o pequeños, el límite exacto e identificadores duplicados. No entrenan modelos, no calculan incertidumbre ni ejecutan CI o despliegues.

**Ejercicio:** cambia el candidato de la condición rara a ocho aciertos de diez, mantén los casos comunes y comprueba que la puerta pasa. Después añade una condición obligatoria sin casos y comprueba que el resultado cambia a `insufficient`, no a `pass`.

## Referencias

Consultadas el 21 de diciembre de 2026: [Google: evaluación de sesgos por grupos](https://developers.google.com/machine-learning/crash-course/fairness/evaluating-for-bias) y [scikit-learn: métricas de evaluación](https://scikit-learn.org/stable/modules/model_evaluation.html#accuracy-score).
