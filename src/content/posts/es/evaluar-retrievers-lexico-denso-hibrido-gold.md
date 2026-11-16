---
id: "RETRIEVAL-EVALUATION"
title: "Evaluar BM25, denso e híbrido: qué demuestra realmente el top k"
published: "2026-11-04T14:00:00Z"
locale: "es"
translationKey: "retrieval-evaluation"
slug: "evaluar-retrievers-lexico-denso-hibrido-gold"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RETRIEVAL-REWRITE"]
description: "Comparación reproducible de tres retrievers con el mismo corpus y gold versionado. Cobertura, completitud, negativos y regresiones sin elegir un ganador universal."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

La búsqueda híbrida mejoró a la densa, pero no a la baseline léxica. Si hubiéramos mostrado únicamente esa primera comparación, el artículo habría contado una historia favorable y dejado fuera el resultado más útil para decidir.

Evaluar un **retriever** consiste en comprobar qué información pone a disposición de la siguiente etapa. Necesitamos una necesidad de información, evidencia aceptable y un presupuesto de resultados. Un score alto o una lista que parece razonable al leerla no sustituyen esa comprobación.

Cerramos esta serie después de [query rewriting](/posts/query-rewriting-intencion-restricciones-retrieval). Separaremos las señales principales de sus controles de filtros y formulación, y mantendremos los casos donde añadir complejidad no ayudó.

## La comparación empieza por lo que mantenemos fijo

Las tres estrategias usan los mismos trece chunks de tres documentos sintéticos, con la partición size32 heredada de P112. Conservan textos, IDs, representaciones y versiones. El título no se añade al cuerpo indexado.

BM25 mantiene analizador fold, k1 = 1,2 y b = 0,75. La búsqueda densa calcula coseno exacto entre embeddings reales de consultas y chunks con el perfil MiniLM declarado. RRF combina ambas listas con constante 60 y ventana diez.

El protocolo quedó fijado antes de esta inferencia y estos rankings. No cambiamos el encoder, el pooling, la ventana ni las etiquetas después para obtener una mejora. El **top k de evaluación es tres** para todos.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-EVALUATION.svg" alt="Corpus y preguntas gold fijos alimentan BM25, coseno y RRF. Se conservan tres rankings por pregunta y se evalúa la evidencia del top 3, con negativos y controles separados." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El gold exige hechos y permite alternativas de fuente

Una pregunta puede necesitar varios datos. Q04 exige un destino aislado de restauración y la condición sobre producción. Recuperar solo uno deja una respuesta incompleta aunque el fragmento encontrado sea relevante.

Cada hecho tiene uno o más rangos aceptables en fuentes versionadas. Si RUNBOOK y COLUMNS contienen el mismo dato etiquetado, basta una de las alternativas. No exigimos recuperar ambas por escribirlo con otras palabras.

Los rangos se resuelven hasta unidades canónicas identificadas por **representationId y ordinal**. Cambiar de versión no permite reutilizar sin más la evidencia de los mismos números de unidad.

Este contrato hereda la [evaluación de chunking](/posts/evaluar-chunking-bm25-cobertura-evidencia-rag). Ahora la partición permanece fija y cambia el retriever. Comparar con esa separación ayuda a localizar de dónde viene la diferencia.

## Cobertura y completitud se calculan sobre la unión del contexto

La **cobertura** de una alternativa es la fracción de unidades requeridas presentes en los resultados. Para cada hecho elegimos la mayor cobertura de sus alternativas y promediamos los hechos de la pregunta.

La **completitud** exige que todos los hechos tengan una alternativa cubierta por entero. Dos chunks pueden aportar partes de la misma evidencia; no hace falta que una respuesta multifactor quepa en un único resultado.

El evaluador utiliza la misma función para las tres señales:

```javascript
for(const [method,ranking]of Object.entries({bm25,dense,rrf}))rows.push({queryId:query.id,method,split:query.split,ranking,metrics:measure(ranking,query)});
```

La [implementación auditada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/evaluate.mjs) conserva el ranking completo y recorta únicamente al medir top 3. Esto permite investigar el cuarto o noveno resultado sin repetir la búsqueda.

La métrica no entiende cualquier paráfrasis posible. Depende de los rangos que etiquetamos y puede exigir palabras que una persona consideraría prescindibles. Por eso las citas y los casos individuales forman parte de la evidencia de la comparación.

## Veinte preguntas conocidas no constituyen un test ciego

Reutilizamos las veinte preguntas de P112: diez de desarrollo, ocho test con respuesta y dos negativas test. Conservar la separación facilita leer resultados, pero el corpus y las preguntas ya eran conocidos.

No afirmamos independencia estadística ni calidad esperable para usuarios nuevos. La tabla ayuda a entender este sistema y a diseñar otro ensayo; no estima por sí sola el comportamiento de un servicio en producción.

El conjunto pequeño también vuelve visible el efecto de cada fallo. En ocho preguntas, una respuesta completa representa 12,5 puntos porcentuales. Mostrar el denominador evita que una diferencia local parezca una mejora general muy precisa.

## BM25 obtiene más evidencia en este ensayo

Estos resultados incluyen solo las ocho preguntas test con respuesta:

<div role="region" aria-label="Comparación de tres retrievers en ocho preguntas test" tabindex="0" style="max-width:100%;overflow-x:auto">

| Retriever | Cobertura media | Preguntas completas en top 3 |
| --- | ---: | ---: |
| BM25 | 0,9792 | 7/8 |
| Denso, coseno exacto | 0,7792 | 5/8 |
| Híbrido, RRF 60/10 | 0,8542 | 6/8 |

</div>

<img src="/assets/interactive/retrieval-strategies/retriever-evidence.svg" alt="Cobertura y completitud test: BM25 97,9% y 87,5%; denso 77,9% y 62,5%; RRF 85,4% y 75%. Ocho preguntas conocidas con respuesta." width="360" height="500" loading="lazy" style="width:100%;height:auto" />

En desarrollo, BM25 obtiene cobertura 0,9875 y nueve preguntas completas de diez. Denso y RRF obtienen 0,9161 y ocho completas. No hemos usado esos datos para escoger otra configuración y volver a presentar este mismo test como evidencia nueva.

La baseline resulta difícil de superar en estas preguntas, que comparten bastante vocabulario con los documentos. Eso no equivale a demostrar que el retrieval léxico resuelva mejor cualquier paráfrasis o dominio. Para justificar otra decisión necesitaríamos datos representativos de la aplicación que queremos construir.

## Los casos explican más que una clasificación de tecnologías

En Q12, denso cubre 0,4 y RRF recupera toda la evidencia. Es una mejora concreta de la fusión respecto a esa señal.

En Q14, BM25 sitúa primero el chunk con las métricas de caché, denso lo deja noveno y RRF cuarto. Ambos pierden el dato al recortar a tres. La fusión tiene el candidato, pero no conserva su posición suficiente.

Q18 queda en 0,8333 para los tres métodos. Q06 también sigue incompleta con las tres señales. Esos casos sugieren investigar el presupuesto o la distribución de evidencia antes de asumir que otra combinación resolverá la pregunta.

## Los negativos muestran diferencias que la media no recoge

Q19, sobre el índice glucémico del pan, devuelve tres resultados en top 3 con los tres métodos. Ninguno dispone de una respuesta gold en este corpus.

Q20 no obtiene resultados léxicos, pero sí tres con denso y RRF. El híbrido hereda candidatos de la señal densa aunque la lista BM25 esté vacía. Un vecino ordenable no equivale a una fuente válida para responder.

Cobertura y completitud de los negativos son null, y se mantienen fuera de la media de preguntas con respuesta. Conservamos sus resultados y el número devuelto. Dos negativos no bastan para fijar un umbral de abstención fiable.

## Los controles de consulta miden problemas adicionales

Los 36 resultados de filtros muestran que elegir top k antes de eliminar candidatos puede dejar cero resultados aunque haya fuentes elegibles. No son una prueba de rendimiento de un motor ANN.

Multi-query pierde toda la evidencia de Q08 al combinar tres listas, aunque la original era completa. Los otros casos se conservan, sin seleccionar solo una variante que funcionase bien.

En rewriting, la protección literal acepta un control alterado de Q13. El retrieval sigue con cobertura uno, lo que demuestra que esa métrica no detecta por sí sola la fidelidad de la pregunta transformada.

No mezclamos estos controles con la tabla de tres retrievers para crear un único score sin significado claro. Cada decisión necesita un criterio que corresponda a lo que intenta mejorar.

## Visor y comprobaciones reproducibles

En **Evaluación** están los dos conjuntos y los negativos. En **Comparar**, inspecciona Q12, Q14 y Q20 con cada método. Reducir o aumentar k recorre rankings guardados; la tabla fija sigue en top 3.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Evaluación de BM25, denso y RRF con gold, negativos y rankings completos" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) conserva 33 embeddings, 60 rankings principales, controles y [auditoría de solo lectura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/verify.mjs). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm.

```sh
pnpm --filter @luisrc-examples/retrieval-strategies test
pnpm --filter @luisrc-examples/retrieval-strategies verify
```

El verificador reconstruye scores y métricas desde las salidas guardadas, sin inferencia nueva. Como siguiente ejercicio, fija preguntas nuevas y sus rangos antes de probar otra configuración. La próxima ficha del roadmap, reranking y grounding, partirá de una pregunta concreta: qué hacer con candidatos disponibles que aún no ocupan una posición útil, conservando siempre sus fuentes.

Como referencia de las reglas, consulta la [documentación de BM25](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity) y la [formulación de RRF](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion). Los resultados de este artículo proceden del laboratorio conservado, no de una prueba de esos servicios.
