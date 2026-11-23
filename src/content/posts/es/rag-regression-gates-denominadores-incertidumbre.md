---
id: "RAG-REGRESSION-GATES"
title: "Regression gates en un RAG: decidir con diferencias por caso, denominadores e incertidumbre"
published: "2026-11-07T17:00:00Z"
locale: "es"
translationKey: "rag-regression-gates-denominators-uncertainty"
slug: "rag-regression-gates-denominadores-incertidumbre"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-LATENCY-COST"]
description: "Cómo diseñar un gate de regresión para un RAG combinando validez técnica, diferencias emparejadas por consulta, presupuesto de latencia y límites de incertidumbre en muestras pequeñas."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "regression", "evaluation", "statistics", "ci"]
---

Un cambio de modelo o de prompt puede mantener intacta la media global de completitud y, aun así, romper tres preguntas críticas que antes funcionaban bien. También puede ocurrir lo contrario: que el candidato muestre un «0 regresiones» porque casi todas sus salidas fallaron el parser JSON y nadie comprobó cuántas respuestas llegaron realmente al comparador semántico.

Un **regression gate** es la regla explícita que convierte las métricas de un benchmark en una decisión operativa: aprobar, rechazar o declarar que todavía no hay evidencia suficiente para decidir. Sin esa tercera salida, cualquier pipeline automatizado acaba tomando decisiones fuertes sobre denominadores rotos o muestras demasiado pequeñas.

A lo largo de esta serie construimos el [gold dataset](/posts/evaluar-rag-gold-dataset-splits-etiquetas), medimos recuperación, contexto, [faithfulness](/posts/rag-faithfulness-afirmaciones-fuentes-citas), [completitud](/posts/rag-completeness-hechos-requeridos-omisiones), [comparación A/B](/posts/rag-comparacion-ab-modelos-protocolo) y [latencia y coste](/posts/rag-latencia-tokens-coste-medicion). Esta última entrega cierra el ciclo: cómo combinar todas esas señales en una puerta de decisión honesta.

## Por qué una media global no basta para un gate

Supón un control sencillo con cuatro preguntas de `test` (`Q1` a `Q4`). El modelo base acierta `Q1` y `Q2` y falla `Q3` y `Q4`: media `0,50`. El candidato falla `Q1` y `Q2` y acierta `Q3` y `Q4`: también media `0,50`.

Si el gate sólo exige `media(B) >= media(A)`, deja pasar el cambio sin avisar. En realidad el despliegue acaba de introducir dos regresiones netas sobre casos que antes tenían respuesta correcta, compensadas por dos aciertos en otros casos. En un producto real, que ahora contestes bien a una pregunta sobre exportaciones CSV no borra que hayas roto una pregunta sobre política de copias de seguridad.

Por eso un gate de RAG no debe colapsar todo en un único promedio. Necesita mirar **diferencias emparejadas por caso**:

- **Mejoras (`bWins`):** preguntas donde el candidato supera a la línea base.
- **Regresiones (`aWins`):** preguntas donde el candidato empeora respecto a la línea base.
- **Empates (`ties`):** preguntas con el mismo resultado en ambos.
- **No comparables (`unpaired`):** preguntas donde falta una salida válida en al menos uno de los dos modelos.

Separar estas cuatro cifras permite poner un límite explícito a `aWins` (por ejemplo, cero regresiones en preguntas críticas o un techo acotado que exige revisión manual antes de desplegar).

## Tres veredictos posibles: `pass`, `fail` e `insufficient_evidence`

Un fallo de diseño muy común en CI es programar el gate como un booleano (`pass` o `fail`) que sólo falla si detecta una caída de calidad. Cuando el conjunto evaluable se queda casi vacío por errores de formato o timeouts, el bucle de regresiones cuenta cero derrotas y devuelve `pass` por omisión.

Un gate defensivo distingue tres resultados:

```text
Candidato evaluado sobre split fijado
        │
        ├─► ¿Validez de contrato < suelo mínimo? ───────► FAIL
        ├─► ¿Latencia p95 > presupuesto máximo? ────────► FAIL
        ├─► ¿Regresiones emparejadas (aWins) > límite? ─► FAIL
        │
        ├─► ¿Pares válidos (pairedValid) < mínimo? ─────► INSUFFICIENT_EVIDENCE
        │
        └─► Todo dentro de contrato y denominador suficiente ─► PASS
```

En [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs), esta lógica se implementa sin mezclar los fallos duros con la falta de denominador:

```javascript
export function evaluateRegressionGate({
  pairedSummary,
  candidateValidRate,
  minValidRate,
  minPairedEligible,
  maxAllowedLosses,
  candidateP95Ms,
  maxP95Ms
}) {
  const reasons = [];
  if (candidateValidRate < minValidRate) {
    reasons.push('contract_validity_below_floor');
  }
  if (candidateP95Ms !== null && candidateP95Ms > maxP95Ms) {
    reasons.push('latency_p95_above_budget');
  }
  if (pairedSummary.counts.aWins > maxAllowedLosses) {
    reasons.push('paired_regressions_exceed_limit');
  }
  if (reasons.length > 0) {
    return {decision: 'fail', reasons};
  }
  if (pairedSummary.counts.pairedValid < minPairedEligible) {
    return {decision: 'insufficient_evidence', reasons: ['paired_eligible_below_minimum']};
  }
  return {decision: 'pass', reasons: []};
}
```

El orden de las comprobaciones importa:

1. **Primero se verifican las barreras duras:** si la validez técnica cae por debajo del suelo (`contract_validity_below_floor`), la latencia p95 rompe el presupuesto (`latency_p95_above_budget`) o hay más regresiones por caso de las permitidas (`paired_regressions_exceed_limit`), el veredicto es `fail` con todas las razones acumuladas, no sólo la primera.
2. **Después se comprueba el denominador emparejado:** aunque no haya ninguna derrota registrada (`aWins = 0`), si sólo hubo 2 pares válidos frente a un mínimo de 10, el gate devuelve `insufficient_evidence`. Nunca promociona un cambio por falta de datos.
3. **Sólo al final se devuelve `pass`:** cuando la calidad técnica, el presupuesto de latencia, las regresiones emparejadas y el tamaño mínimo del denominador se cumplen simultáneamente.

## Qué veredicto reciben nuestras capturas reales A/B

Si aplicamos este gate a la captura conjunta de nuestro laboratorio (modelo A en `v1` frente a modelo B en `v2`, sobre las 20 preguntas fijadas), el resultado es inmediato y sin ambigüedad:

| Comprobación del gate | Observado en B (`v2`) | Resultado |
| --- | --- | --- |
| Validez técnica de contrato | `0 / 20` (0,0 %) | **Falla** (`contract_validity_below_floor`) |
| Pares comparables para semántica | `0 / 20` (`A-Q011` interrumpida, 39 JSON inválidos) | Denominador insuficiente |
| Regresiones semánticas emparejadas (`aWins`) | `0` (sobre 0 pares) | No interpretable como «sin regresiones» |
| Latencia `generateMs` p95 | `62.771,0 ms` (2,1x frente a A) | Rompe cualquier presupuesto interactivo |

El gate devuelve **`fail`** desde la primera barrera, antes siquiera de discutir si B es más fiel o más completo que A. Y si alguien intentara evaluar sólo el bloque semántico aislado ignorando la validez técnica, el segundo filtro impediría declarar un empate favorable al exigir un `minPairedEligible` mayor que cero.

## Incertidumbre en muestras pequeñas: cuánto dice realmente `n = 15`

Incluso cuando el 100 % de las salidas son JSON válido y todas entran al evaluador semántico, un split de test de 15 preguntas tiene un margen de incertidumbre muy ancho. Un cambio de 11/15 (73,3 %) a 13/15 (86,7 %) parece un salto enorme de 13,4 puntos porcentuales, pero depende únicamente de dos preguntas.

Para no sobreinterpretar tasas sobre denominadores pequeños, conviene acompañar cada proporción con un intervalo de confianza. Para tasas binarias con muestras reducidas, el intervalo de **Wilson** (propuesto originalmente por Edwin B. Wilson en 1927 y estándar en estadística aplicada frente a la aproximación normal simple que se rompe cerca de 0 o 1) da una lectura rápida del rango compatible con los datos.

En [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs) calculamos ese intervalo junto a la estimación puntual:

```javascript
export function wilsonInterval(successes, total, z = 1.96) {
  if (!total) return {lower: null, upper: null, point: null};
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    point: p,
    lower: Math.max(0, center - half),
    upper: Math.min(1, center + half)
  };
}
```

Mira qué ocurre al aplicar `wilsonInterval` con `z = 1,96` (nivel nominal del 95 %) a distintos tamaños de muestra manteniendo fija una tasa observada del 80 %:

| Aciertos / Total | Tasa observada | Intervalo de Wilson (95 %) | Anchura del intervalo |
| --- | ---: | ---: | ---: |
| 4 / 5 (`dev` completo) | 80,0 % | 37,6 % a 96,4 % | 58,8 puntos |
| 12 / 15 (`test` completo) | 80,0 % | 54,8 % a 93,0 % | 38,2 puntos |
| 80 / 100 | 80,0 % | 71,1 % a 86,7 % | 15,6 puntos |
| 400 / 500 | 80,0 % | 76,3 % a 83,3 % | 7,0 puntos |

Con `n = 15`, un 80 % observado es estadísticamente compatible con una tasa real cercana al 55 % y también con una del 93 %. Y en comparaciones emparejadas, la evidencia sobre qué modelo gana depende sólo de los **casos discordantes** (`bWins` frente a `aWins`, la misma lógica que la prueba de McNemar o el test de signos): si dos modelos empatan en 13 preguntas y discrepan en 2, tienes una muestra efectiva de 2 decisiones, no de 15.

Por eso un benchmark de 15 o 20 preguntas es excelente como **red de seguridad determinista** contra roturas claras (caídas de contrato, pérdida de citas, regresiones evidentes en casos conocidos), pero **no sirve** para declarar mejoras finas de 2 o 3 puntos porcentuales entre dos modelos competitivos.

## Política operativa: cuándo bloquear, cuándo avisar y cuándo revisar

Un buen regression gate no tiene por qué detener el despliegue con la misma dureza ante cualquier señal. En práctica, suele funcionar mejor dividir las reglas en tres niveles:

1. **Bloqueo automático (`fail`):** rotura de contrato JSON o de citas permitidas, caída por debajo del suelo de abstención en preguntas unanswerable críticas, regresión en casos canónicos fijados o superación del presupuesto de latencia p95.
2. **Bloqueo por falta de evidencia (`insufficient_evidence`):** denominador de pares válidos por debajo del mínimo, interrupciones sin salida recuperable o cambios en el corpus/gold sin nueva versión de referencia.
3. **Revisión humana obligatoria:** empate en tasa global con casos discordantes (`bWins > 0` y `aWins > 0`), o mejoras dentro del margen de incertidumbre donde el coste o la latencia suben de forma apreciable.

Hay una regla de disciplina que protege todo el sistema: **los umbrales del gate se fijan antes de ver los resultados de `test`**. Si un candidato falla por una pregunta de `test` y decides relajar `maxAllowedLosses` de 0 a 1 para que el pipeline pase en verde, el gate ha dejado de medir regresiones y se ha convertido en un trámite decorativo.

## Cierre de la serie y qué queda fuera de alcance

Con esta décima entrega cerramos el recorrido completo de evaluación cuantitativa de un RAG sobre un mismo laboratorio verificable:

- **Datos y splits:** corpus, preguntas, juicios exhaustivos y hashes en `dataset-manifest.json`.
- **Recuperación y contexto:** Recall@k, Precision@k, MRR, nDCG y presupuestos reales de tokenizer.
- **Generación y comparación:** contrato estricto, rúbrica de faithfulness y completitud, capturas A/B con fallos preservados, medición de tiempos y tokens, y puertas de decisión con incertidumbre explícita.

Dos límites deliberados siguen abiertos al cerrar esta serie: no hemos introducido todavía evaluación automática con **LLM-as-a-judge** ni medido **acuerdo entre anotadores humanos** (como kappa de Cohen o alfa de Krippendorff), que requieren su propio protocolo de calibración para no confiar ciegamente en un modelo evaluando a otro. Tampoco hemos sustituido el resultado negativo real de A y B (`0/19` y `0/20` JSON válidos) por salidas fabricadas.

## Prueba el gate y rompe un umbral a propósito

Clona el laboratorio con `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecuta:

```bash
pnpm --filter @luisrc-examples/rag-evaluation test
```

Las pruebas de [ab-analysis.test.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/tests/ab-analysis.test.mjs) cubren la verificación de `generation.v2.json`, la cancelación de medias globales en controles emparejados, el veredicto `insufficient_evidence` y el intervalo de Wilson.

Como ejercicio, modifica uno de los controles en `tests/ab-analysis.test.mjs` para simular un benchmark de 15 preguntas donde B gana en 3 casos, pierde en 1 y empata en 11, mientras su latencia p95 pasa de 450 ms a 1.150 ms frente a un presupuesto de 1.000 ms. Comprueba qué veredicto devuelve `evaluateRegressionGate`, calcula el intervalo de Wilson para ambos modelos y escribe qué criterio de negocio necesitarías antes de decidir si aceptar ese intercambio entre aciertos y latencia.
