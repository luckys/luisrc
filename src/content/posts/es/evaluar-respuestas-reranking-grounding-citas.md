---
id: "RERANK-EVALUATION"
title: "Evaluar reranking y respuestas: el contexto mejoró, el generador no cumplió"
published: "2026-11-05T15:00:00Z"
locale: "es"
translationKey: "rerank-evaluation"
slug: "evaluar-respuestas-reranking-grounding-citas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-NOANSWER"]
description: "Comparación real de ochenta escenarios con y sin reranking, 61 generaciones únicas, contratos fallidos y citas verificables. Qué puede concluirse y qué exige otro experimento."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

La evidencia recuperada por RRF mejoró después del reranking. La cantidad de respuestas válidas siguió en cero. Si hubiéramos terminado la evaluación en el contexto, habríamos descrito una mejora que el consumidor todavía no podía utilizar.

Una evaluación de RAG necesita observar varias etapas: candidatos, orden, selección de evidencia, respuesta y referencias. Cada medida debe corresponder a un comportamiento y conservar los fallos que otra métrica no recoge.

Cerramos la serie después de [abstención e incertidumbre](/posts/no-answer-abstencion-incertidumbre-rag), comparando respuestas reales con y sin cross encoder. Las salidas no se repararon ni se sustituyeron por ejemplos redactados para completar una historia favorable.

## El experimento fija qué cambia y qué permanece igual

Reutilizamos trece chunks de tres documentos sintéticos y veinte preguntas conocidas. Mantenemos versiones, rangos, gold y las primeras etapas BM25 y RRF de P113.

La segunda etapa usa **BGE reranker v2 m3**, q8 y CPU, sobre hasta diez candidatos. El generador es una conversión fijada de **Qwen2.5-0.5B-Instruct**, también q8 y CPU, con el mismo prompt, plantilla y presupuesto en ambas variantes.

El contexto admite como máximo tres chunks completos y 256 tokens renderizados. El mayor prompt completo ocupa 396 tokens y no se trunca. La salida tiene un límite de 160 tokens, con generación greedy.

Protocolo, prompt y rúbrica quedaron fijados antes de los scores y respuestas. Las anotaciones editoriales del asistente se guardaron después de leer todas las salidas y antes de calcular agregados de calidad. No son una revisión ciega ni una adjudicación entre varias personas.

<img src="/assets/visuals/reranking-grounding/RERANK-EVALUATION.svg" alt="Entradas y protocolo fijos alimentan las variantes con y sin reranking. Se conservan contexto, respuesta y referencias y se evalúan por separado evidencia, formato, apoyo y abstención." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Ochenta escenarios no significan ochenta inferencias independientes

Combinamos veinte preguntas, dos primeras etapas y dos variantes de reranking: **80 escenarios**. Cuando dos producen exactamente el mismo prompt y perfil, comparten una única generación conservada.

El resultado son **61 prompts únicos**, con 4930 tokens generados en total. La suma de tiempos de generación fue de unos 536,57 segundos en este equipo. Excluye descarga y carga del modelo y no representa una latencia de servicio ni ochenta tiempos independientes.

El cross encoder evaluó 215 pares lógicos en 27 lotes, con una posición repetida para completar el último lote. Los registros permiten distinguir trabajo compartido, padding técnico y variantes que realmente enviaron entradas diferentes.

No sumamos esas repeticiones como muestras nuevas para aparentar más evidencia estadística. Las veinte preguntas y el corpus ya eran conocidos.

## La cobertura de contexto y la respuesta se miden aparte

La cobertura de contexto comprueba qué unidades de los rangos gold están disponibles. Una pregunta con varios hechos necesita alguna alternativa completa para cada uno.

La respuesta requiere además formato aceptado, contenido suficiente y apoyo de sus afirmaciones. La validez del enlace se comprueba por identidad, revisión y rango; el apoyo semántico tiene una etiqueta editorial visible con razones.

Este extracto del [evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/evaluate.mjs) separa preguntas con respuesta de negativas para cada combinación:

```javascript
const all=rows.filter(r=>r.split===split&&r.method===method&&r.mode===mode),answerable=all.filter(r=>r.answerCoverage!==null),negatives=all.filter(r=>r.answerCoverage===null);
```

`split` identifica desarrollo o test conocido, `method` la primera etapa y `mode` la variante. Las negativas no reciben cobertura uno por no tener hechos que cubrir. Los rechazos tampoco se convierten en abstenciones acertadas.

## La evidencia test de RRF alcanza a la de BM25

Sobre las ocho preguntas test con respuesta, el top 3 de contexto produce esta comparación:

<div role="region" aria-label="Evidencia y respuestas con y sin reranking en ocho preguntas test" tabindex="0" style="max-width:100%;overflow-x:auto">

| Primera etapa | Reranking | Cobertura de contexto | Respuestas completas válidas |
| --- | --- | ---: | ---: |
| BM25 | Sin | 0,9792 | 0/8 |
| BM25 | Con | 0,9792 | 0/8 |
| RRF | Sin | 0,8542 | 0/8 |
| RRF | Con | 0,9792 | 0/8 |

</div>

<img src="/assets/interactive/reranking-grounding/answers-comparison.svg" alt="La cobertura de contexto RRF sube tras el reranking, pero ninguna variante produce una respuesta que cumpla el contrato fijado." width="360" height="560" loading="lazy" style="width:100%;height:auto" />

Q14 explica la mejora: el chunk con métricas de caché pasa del cuarto puesto híbrido al primero. BM25 ya lo encontraba primero. Mantener esa baseline evita atribuir al sistema más complejo una ventaja que no obtuvo frente a todas las alternativas.

Q18 continúa incompleta en contexto. Y una cobertura próxima a uno no demuestra que el generador conserve los datos al redactar.

## El contrato falló en las 61 salidas únicas

De las 61 generaciones, 58 no eran un JSON válido bajo el formato admitido y tres mezclaban `sin_respuesta` con afirmaciones. En 23 se alcanzó el límite de salida. Las restantes incluyen preguntas repetidas, texto ajeno e instrucciones copiadas.

Por tanto, los 80 escenarios terminan en rechazo técnico. No hay respuestas estructuradas aceptadas sobre las que declarar una mejora de respuesta final. La fila cero informa de un fallo operativo del contrato; no demuestra que cada palabra generada careciera de información correcta.

No podemos atribuir ese resultado a una sola causa ni extenderlo a todos los usos de Qwen. Esta captura fija una conversión, cuantización, prompt y política concretos. Investigar otra configuración exigiría un experimento nuevo, no reemplazar este resultado después de observarlo.

## Los diagnósticos semánticos siguen siendo útiles, con su alcance visible

Se revisaron las 61 salidas y se conservaron quince extractos como diagnósticos ilustrativos. No son una segmentación exhaustiva de toda afirmación en los textos rechazados ni respuestas promovidas a válidas.

En Q02, dos referencias apoyaban la retención de treinta días y una tercera, S11, solo resolvía a un texto sobre índices. En Q11 hubo un TTL correcto y una composición de clave inventada. En Q19 se inventó un índice glucémico que las fuentes no trataban.

Esos casos muestran por qué resolver una cita o mencionar un dato esperado no basta. Los enlaces y las bases de revisión pueden inspeccionarse, pero la relación semántica sigue siendo una etiqueta editorial discutible, no un verificador general demostrado por el programa.

## Las preguntas negativas y los enlaces tienen pruebas propias

Los ocho escenarios de las dos preguntas negativas también fallaron el contrato. Ninguno produjo una abstención conforme a la política. En Q20 hubo incluso contexto vacío con una salida ajena a la consulta.

Los diez controles de citas están separados de esas inferencias. Cubren alias ausente, contexto no suministrado, revisiones y rangos alterados. Tres resuelven a una fuente; solo uno está etiquetado como apoyo de su afirmación.

Los controles prueban las reglas declaradas del resolvedor. No miden precisión de citas en respuestas aceptadas, porque en esta captura no hubo ninguna. Una tasa sin denominador apropiado ocultaría el fallo más importante.

## Auditoría sin repetir la historia

El verificador contrasta hashes, pares y logits guardados, presupuestos, prompts, salidas, reglas de formato y enlaces. Con el tokenizer local puede reproducir las secuencias y los 240 contextos de presupuestos alternativos, sin ejecutar otra vez los modelos.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Evaluación por etapa, salidas rechazadas y citas con fuentes versionadas" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`, instala con pnpm y ejecuta:

```sh
pnpm --filter @luisrc-examples/reranking-grounding test
pnpm --filter @luisrc-examples/reranking-grounding verify
```

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva los [resultados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/results/evaluation.json) y sus límites. Las [model cards de BGE](https://huggingface.co/BAAI/bge-reranker-v2-m3) y [Qwen](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) son referencias de los modelos, no evidencia de que este sistema produzca respuestas fiables.

Como siguiente ejercicio, define una hipótesis para mejorar el contrato del generador y fija entradas, criterios y presupuesto antes de probarla. Conserva esta captura fallida para comparar. La siguiente ficha del roadmap estudia arquitecturas RAG: dónde colocar estas decisiones y cómo cambian con conversaciones, actualizaciones y permisos.
