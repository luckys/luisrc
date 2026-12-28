---
id: "RAG-LATENCY-COST"
title: "Latencia, tokens y coste en un RAG: medir sin confundir tiempos ni inventar facturas"
published: "2026-11-07T16:00:00Z"
locale: "es"
translationKey: "rag-latency-tokens-cost-measurement"
slug: "rag-latencia-tokens-coste-medicion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-AB-BENCHMARK"]
description: "Cómo separar carga en frío, prefill y generación, leer percentiles y consumo de tokens reales sin inventar costes cloud, y cuantificar el gasto de respuestas inválidas."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "latency", "cost", "benchmark", "evaluation"]
---

En nuestra [comparación A/B](/posts/rag-comparacion-ab-modelos-protocolo), el modelo B (`Qwen2.5-1.5B-Instruct`) tardó una mediana de 61,8 segundos por consulta y consumió 3.840 tokens de salida en veinte preguntas. El modelo A (`Qwen2.5-0.5B-Instruct`) tardó 29,0 segundos de mediana y generó 3.384 tokens en diecinueve preguntas. Ninguno produjo una sola respuesta JSON válida.

Ese dato muestra por qué medir latencia y coste junto con la validez técnica importa. Una respuesta que falla el contrato también consume tiempo de ejecución y recursos. Los reintentos pueden aumentar el trabajo por respuesta útil, pero su efecto depende de la política, la duración y la probabilidad de éxito de cada intento.

Para que las cifras de rendimiento sirvan para decidir, primero hay que declarar exactamente qué reloj se usó, qué fases entran dentro del cronómetro y qué cosas **no** se midieron en el experimento.

## Qué entra en el cronómetro y qué queda fuera

Un número suelto como «tarda 30 segundos» es ambiguo si no especifica dónde empezó y dónde terminó la medición. En [generation-protocol.v1.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/generation-protocol.v1.json) cada ejecución registra marcas independientes con `performance.now()` dentro del mismo proceso Node:

```text
[Arranque de sesión]
  modelLoadMs ──────────► Carga local de pesos ONNX (una vez por sesión)

[Por cada pregunta Q001..Q020]
  prepareInputMs ───────► Re-tokenizar prompt y verificar inputIds exactos
  generateMs ───────────► Llamada completa a model.generate (prefill + decode)
  decodeMs ─────────────► Decodificar tokens a texto (con y sin especiales)
  validateMs ───────────► Validar contrato JSON estricto
  ──────────────────────────────────────────────────────────
  caseTotalMs = prepareInputMs + generateMs + decodeMs + validateMs
```

Declarar explícitamente qué queda fuera evita comparaciones tramposas:

- **`modelLoadMs` no se suma a `caseTotalMs`:** se registra en archivos separados (`load-A-01.json`, `load-A-02.json` y `load-B-01.json`). En un servicio persistente la carga en frío se amortiza entre miles de peticiones; en un worker efímero o en pruebas que reinician el proceso, domina el tiempo inicial.
- **No hay TTFT ni streaming:** `generateMs` mide la llamada completa hasta que termina el último token. No medimos el tiempo hasta el primer token (*Time To First Token*) porque la ejecución fue bloqueante y sin streaming.
- **No incluye red, retrieval ni disco:** el tiempo de búsqueda BM25, el empaquetado de contexto de [context relevance](/posts/rag-context-relevance-evidencia-seleccionada) y la escritura de archivos JSON en disco están fuera de `caseTotalMs`.
- **No hay warmup ni afinidad de CPU:** el primer caso de cada sesión puede absorber inicialización interna de kernels, y `intraOpNumThreads = 1` fija un único hilo de cómputo para mantener acotado el experimento local.

## Los números reales de A y B en CPU local

Las mediciones siguientes proceden de las 19 generaciones guardadas de A en `v1` (el caso `A-Q011` quedó `interrupted_unknown` sin tiempos) y las 20 generaciones de B en `v2`, ejecutadas en Linux x64 (`Intel Core Ultra 9 285H`, Node `v24.19.0`, `@huggingface/transformers` `3.8.1`, un hilo CPU):

| Medida | Modelo A (`0.5B`, n = 19) | Modelo B (`1.5B`, n = 20) |
| --- | ---: | ---: |
| Carga de modelo (`modelLoadMs`) | 2.355,7 ms (`A-01`) / 2.726,8 ms (`A-02`) | 6.781,5 ms (`B-01`) |
| Tokens de entrada (mín / p50 / máx / total) | 320 / 370 / 383 / 6.971 | 320 / 368 / 383 / 7.339 |
| Tokens de salida (mín / p50 / máx / total) | 71 / 192 / 192 / 3.384 | 192 / 192 / 192 / 3.840 |
| Casos que tocaron `max_new_tokens = 192` | 14 de 19 (73,7 %) | 20 de 20 (100 %) |
| `generateMs` mínimo | 12.059,4 ms | 56.825,7 ms |
| `generateMs` mediana (p50) | 28.974,2 ms | 61.766,7 ms |
| `generateMs` p95 | 30.423,0 ms | 62.771,0 ms |
| `generateMs` máximo | 30.423,0 ms | 63.768,8 ms |
| Suma total de `caseTotalMs` | 518,0 s (~8 min 38 s) | 1.225,3 s (~20 min 25 s) |
| Velocidad mediana (`tokens / s`) | 6,6 tok/s | 3,1 tok/s |
| RSS máximo tras generar (`rssAfterBytes`) | ~2,21 GB (`A-Q001`) | ~4,84 GB (`B-Q001`) |

El desglose por fases muestra que `prepareInputMs` ronda los 4 a 5 ms, `decodeMs` entre 0,8 y 7,4 ms y `validateMs` apenas 0,1 a 0,3 ms. La llamada de generación domina el tiempo observado. Optimizar esas fases pequeñas tendría un efecto limitado sobre el total medido; no hemos cronometrado una implementación optimizada.

En esta captura, la carga en frío de B fue aproximadamente 2,5 a 2,9 veces la de las dos sesiones de A; la RSS muestreada pasó de unos 2,2 GB a 4,8 GB y la mediana de `generateMs` fue unas 2,13 veces mayor. La tasa mediana observada también bajó de 6,6 a 3,1 tokens por segundo. Los casos guardados, las sesiones y las longitudes no son idénticos, así que esas relaciones describen la captura y no aíslan una causa única.

## El tope de `max_new_tokens` censura la distribución de latencia

Mira con cuidado los percentiles de salida: en el modelo A, p50 y p95 de tokens generados son exactamente `192`, y en el modelo B los veinte casos sin excepción terminan en `192`. Eso significa que la distribución de tiempos está **censurada por la derecha**.

Cuando un modelo entra en prosa libre y nunca emite el token de fin de secuencia antes del límite, `generateMs` deja de reflejar cuánto tarda en responder una pregunta y pasa a reflejar cuánto tarda ese hardware en emitir exactamente 192 tokens. Por eso `generateMs` en B apenas varía entre 56,8 s y 63,8 s: todos los casos están pegados contra el mismo techo.

En [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs) el resumen de latencia y tokens siempre informa `reachedTokenLimit` junto a los percentiles:

```javascript
  return {
    planned: records.length,
    generated: generated.length,
    valid: validCount,
    reachedTokenLimit: generated.filter(r => r.reachedTokenLimit).length,
    totalInputTokens: inputTokens,
    totalOutputTokens: outputTokens,
    generateMs: {
      min: generateMs.length ? Math.min(...generateMs) : null,
      p50: percentile(generateMs, 0.5),
      p95: percentile(generateMs, 0.95),
      max: generateMs.length ? Math.max(...generateMs) : null
    },
```

Si presentáramos sólo `p50 = 61,8 s` sin avisar de que todos los casos alcanzaron el tope, ocultaríamos que medimos generaciones limitadas a 192 tokens. No sabemos cuántos tokens adicionales habrían producido ni cuánto habrían tardado con un límite de 512: para responderlo hace falta otro ensayo.

También hay que vigilar el tamaño de la muestra al leer `p95`: con `n = 19` o `n = 20`, el percentil 95 coincide prácticamente con el máximo (la posición 19 de 19 en A y la posición 19 de 20 en B). Con veinte consultas no estás estimando una cola de producción; sólo estás resumiendo los veinte casos observados.

## Separar tokens medidos de precios hipotéticos

Este experimento corrió en local con pesos descargados en disco. **No existe una factura cloud real** detrás de estas ejecuciones, y presentar una cifra en dólares como si fuera un coste facturado sería falso.

Lo que sí podemos hacer es separar dos capas limpias:

1. **Consumo observado:** tokens de entrada (`6.971` en A, `7.339` en B), tokens de salida (`3.384` en A, `3.840` en B), tiempo transcurrido registrado y memoria residente muestreada. El reloj no mide tiempo de CPU consumido.
2. **Proyección tarifaria hipotética (fórmula explícita):** si quisiéramos estimar cuánto costarían esos mismos volúmenes de tokens bajo una tarifa por millón de tokens de una API externa, aplicamos una función etiquetada expresamente como proyección hipotética.

En [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs), el estimador exige declarar ambas tarifas por separado, porque pueden ser diferentes:

```javascript
export function estimateHypotheticalTokenCost({
  inputTokens,
  outputTokens,
  inputPerMillionUsd,
  outputPerMillionUsd
}) {
  assert.ok(inputTokens >= 0 && outputTokens >= 0, 'token counts must be non-negative');
  assert.ok(inputPerMillionUsd >= 0 && outputPerMillionUsd >= 0, 'rates must be non-negative');
  const inputCostUsd = (inputTokens / 1_000_000) * inputPerMillionUsd;
  const outputCostUsd = (outputTokens / 1_000_000) * outputPerMillionUsd;
  return {
    kind: 'hypothetical_tariff_projection_not_cloud_bill',
    inputCostUsd,
    outputCostUsd,
    totalCostUsd: inputCostUsd + outputCostUsd
  };
}
```

Con una tarifa **ilustrativa e hipotética** de 0,15 USD por millón de tokens de entrada y 0,60 USD por millón de salida, los 20 casos de B (`7.339` entrada y `3.840` salida) equivaldrían a `0,00110 USD + 0,00230 USD = 0,00340 USD` en esa corrida pequeña. Fíjate en el reparto: aunque el prompt de entrada tiene casi el doble de tokens que la salida (`7.339` frente a `3.840`), la salida concentraría más de dos tercios del coste bajo esa proporción de precios.

En un RAG real, los costes que olvidan las hojas de cálculo simplistas suelen pesar más que el precio nominal por token:

- **Coste por respuesta válida:** depende del número de intentos y de sus costes. Con 0 respuestas válidas en nuestra captura, el coste observado por respuesta válida es **indefinido** (división entre cero), no cero.
- **Caché de prefijo y contexto repetido:** el bloque de instrucciones del sistema se envía en cada consulta. Algunos proveedores descuentan prefijos cacheados; en local sin caché compartida entre procesos, ese prefill se paga en cada llamada.
- **Infraestructura fija frente a pago por token:** en despliegue propio sobre GPU o CPU reservada, el coste depende de la utilización y la concurrencia por segundo, no de una tarifa lineal por token.

### Un reintento no duplica automáticamente la latencia media

Como control matemático, supongamos que cada intento tiene un 50 % de probabilidad de éxito, independientemente de los anteriores, y el mismo coste. Permitimos un intento inicial y **como máximo un reintento** si falla el primero.

La mitad de las solicitudes necesita un intento; la otra mitad, dos. El promedio es **1,5 intentos por solicitud**. La probabilidad de obtener una respuesta válida es `0,5 + 0,5 × 0,5 = 0,75`; el 25 % restante falla ambos intentos. El trabajo total esperado dividido entre respuestas válidas es `1,5 / 0,75 = 2` intentos por éxito, incluyendo el trabajo gastado en solicitudes que fallan. Entre las solicitudes que sí terminan con éxito, el promedio es `4/3` intentos.

Si cada intento durara exactamente lo mismo y no hubiera esperas adicionales, la latencia media por solicitud sería 1,5 veces la de un intento, no el doble. En un sistema real, fallos correlacionados, duraciones distintas, límites y esperas pueden cambiar estas cifras. El [control ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/retry-expectation.mjs) calcula el caso bajo las hipótesis declaradas; no aplica esos supuestos a las 39 generaciones observadas, que no incluyeron esta política de reintentos.

## Qué no demuestra esta medición local

Para no extraer conclusiones falsas de estas cifras, conviene respetar cuatro límites:

- **CPU de 1 hilo no predice GPU ni servidores con batching:** la relación de 2,1x entre 0,5B y 1,5B en ONNX sobre un hilo de CPU portátil no se traslada automáticamente a vLLM, TensorRT-LLM o APIs gestionadas con *continuous batching*.
- **RSS muestreado antes y después no es el pico real de memoria:** `process.memoryUsage().rss` se toma en dos instantes y además incluye todo el proceso Node, no sólo los tensores del modelo.
- **No se midió concurrencia ni colas:** las veinte peticiones se ejecutaron en serie. Bajo tráfico concurrente aparecen tiempos de espera en cola que pueden superar al propio `generateMs`.
- **Dos sesiones en A y una en B:** `A-01` y `A-02` cargaron el modelo dos veces por la interrupción en `A-Q011`. No atribuimos diferencias finas entre sesiones al tamaño del modelo sin controlar caché de disco y temperatura térmica.

En la [última entrega de la serie sobre regression gates](/posts/rag-regression-gates-denominadores-incertidumbre) juntaremos calidad emparejada, validez técnica, latencia e incertidumbre estadística para decidir cuándo bloquear o aprobar un cambio en un RAG.

## Recalcula percentiles y proyecciones sobre las capturas reales

Clona el laboratorio con `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecuta `pnpm --filter @luisrc-examples/rag-evaluation test` para verificar los cálculos de [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs).

Como ejercicio, toma los recuentos reales de tokens de B (`7.339` de entrada y `3.840` de salida) y calcula con `estimateHypotheticalTokenCost` cuánto cambia la proyección si un cambio en el prompt duplica la entrada (`14.678` tokens) frente a un cambio que duplica la salida (`7.680` tokens) bajo una proporción de precios 1:4 entre entrada y salida. Después calcula qué ocurre con el coste efectivo por respuesta útil si la tasa de JSON válido cae del 95 % al 60 % con un reintento automático.
