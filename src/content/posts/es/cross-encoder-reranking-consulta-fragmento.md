---
id: "P114"
title: "Cross encoder: volver a leer la consulta y el fragmento para ordenar candidatos"
published: "2026-11-05T08:00:00Z"
locale: "es"
translationKey: "p114"
slug: "cross-encoder-reranking-consulta-fragmento"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P113"]
description: "Cómo funciona un cross encoder frente a un bi-encoder, qué significa su logit y qué demuestra una mejora de contexto. Inferencia local real con BGE multilingüe."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

El fragmento que respondía a la pregunta había quedado cuarto en el ranking híbrido. Un segundo modelo lo colocó primero y recuperamos la evidencia del top 3. Habíamos mejorado el contexto disponible; todavía faltaba comprobar qué respuesta produciría el generador con él.

Un **reranker** vuelve a ordenar candidatos que ya ha encontrado otro sistema. En esta serie utilizaremos un **cross encoder**, que procesa juntos la consulta y cada fragmento. Su trabajo empieza después de recuperar candidatos, y termina antes de elegir qué texto entregamos al generador.

Continuamos la [comparación de retrieval léxico, denso e híbrido](/posts/evaluar-retrievers-lexico-denso-hibrido-gold), manteniendo el corpus y las preguntas. Añadiremos una etapa nueva y comprobaremos sus efectos por separado: ranking, selección de contexto, respuesta y citas.

## Un bi-encoder y un cross encoder reciben información diferente

En el **bi-encoder** de la serie anterior, codificábamos la consulta y el documento por separado. Después comparábamos sus vectores mediante coseno. Esa separación permite conservar los vectores de los documentos y reutilizarlos para consultas distintas.

Un **cross encoder** recibe un par: pregunta y fragmento dentro de una misma entrada. Las representaciones internas pueden relacionar tokens de los dos textos durante el procesamiento. La salida de este modelo es un score de relevancia para ese par, no un vector de documento preparado para cualquier pregunta.

Si cambia la consulta, hay que evaluar sus nuevos pares. Esa diferencia explica por qué suele utilizarse sobre una selección de candidatos. La [documentación de Sentence Transformers](https://sbert.net/docs/cross_encoder/usage/usage.html) describe esta combinación de recuperación inicial y reranking.

Procesar ambos textos juntos ofrece otra señal. No convierte el modelo en un comprobador de verdad ni garantiza que conserve una negación, una condición o una cifra de la forma que necesita la aplicación.

## La entrada es el par completo, con una longitud comprobada

Usamos **BGE reranker v2 m3**, un modelo multilingüe según su [model card](https://huggingface.co/BAAI/bge-reranker-v2-m3), mediante una conversión ONNX fijada por revisión. La ejecución utiliza pesos **q8**, CPU y **Transformers.js 3.8.1**.

La revisión de la conversión es `6f5ff65298512715a1e669753bc754d2bc8f367b`. Conservamos hashes del grafo y del tokenizer antes de inferir. El nombre de un repositorio por sí solo no fija los bytes que se ejecutaron.

Esta expresión del colector prepara consulta y passage como dos partes de la misma entrada:

```javascript
tokenizer(queries,{text_pair:passages,padding:true,truncation:false})
```

El [colector completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/capture-reranker.mjs) cuenta primero las secuencias sin padding, comprueba su longitud y ejecuta `AutoModelForSequenceClassification`. No recorta un texto para que pase el control mientras sigue afirmando que evaluó el fragmento entero.

El límite de trabajo es **192 tokens por par**; el máximo observado fue 71. Ese presupuesto pertenece al ensayo, no pretende describir la capacidad máxima de cualquier configuración del modelo.

## Un logit mayor ordena por delante, sin expresar confianza calibrada

La cabeza del modelo devuelve un único **logit** por par. En los 215 pares lógicos del laboratorio observamos valores entre aproximadamente **−11,0310 y 8,1189**. Ordenamos de mayor a menor y resolvemos empates por ID de chunk.

Podríamos aplicar una función sigmoide para llevar los valores al intervalo de cero a uno. Esa transformación conserva el orden, pero no demuestra que un 0,8 signifique un 80% de probabilidad de respuesta correcta.

El modelo puntúa relevancia de un par bajo su entrenamiento. La corrección de una respuesta posterior también depende de la información que falta, del contexto seleccionado, del generador y de si las citas sostienen sus afirmaciones.

<img src="/assets/visuals/reranking-grounding/P114.svg" alt="Un retriever entrega candidatos. El cross encoder evalúa cada par de consulta y fragmento, ordena por logit y entrega una selección al generador, cuya respuesta se comprueba por separado." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El laboratorio evalúa pares, no inventa scores de ejemplo

Partimos de trece chunks versionados y veinte preguntas conocidas. Conservamos como primeras etapas **BM25** y **RRF**; no seleccionamos únicamente la baseline más débil para contar una mejora.

Tomamos hasta diez candidatos de cada lista y reunimos los pares repetidos entre ambas estrategias. El resultado son **215 pares únicos**. La conversión se ejecuta en lotes de ocho; completamos el último repitiendo su último par y descartamos esa posición adicional al ordenar.

Se conservan 27 lotes y 216 salidas físicas, incluidas la entrada repetida, sus máscaras y sus logits. La repetición técnica no cuenta como otro documento ni como una segunda opinión del modelo. Esta distinción permite comprobar qué se ejecutó realmente.

Los tiempos de las llamadas del modelo sumaron unos 11,72 segundos en este equipo y configuración. Ese contador excluye descarga, carga del modelo, tokenización y generación de respuestas. Es un diagnóstico de esta captura, no una estimación de la latencia de un servicio.

## Q14 recupera la evidencia que RRF dejó fuera

Q14 pregunta qué métricas medir para la caché. La fuente contiene «Medir hit ratio y latencia». BM25 la situaba primero, mientras RRF la dejaba cuarta y su top 3 perdía esa evidencia.

Con diez candidatos, el cross encoder coloca primero el chunk COLUMNS `[64,96)`, con logit aproximado **1,093**. La cobertura del contexto top 3 híbrido pasa de cero a uno.

<img src="/assets/interactive/reranking-grounding/reranker-order.svg" alt="Q14 sobre la lista híbrida: el chunk con evidencia pasa del cuarto puesto al primero después del reranking. Los candidatos pertenecen al mismo conjunto de diez." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

Ese cambio identifica un fallo de ordenación que una segunda señal logró corregir. No demuestra que la respuesta generada sea fiel. Si el generador ignora la fuente, cambia una unidad o cita otro fragmento, el problema estará en una etapa posterior que también debemos medir.

## La baseline léxica sigue siendo una referencia necesaria

En las ocho preguntas test con respuesta, BM25 mantiene cobertura media 0,9792 y siete preguntas completas antes y después del reranking. Sobre RRF, la cobertura sube de 0,8542 a 0,9792 y la completitud de seis a siete.

El reranker alcanza la evidencia que BM25 ya recuperaba en ese conjunto. Presentar solo el salto frente a RRF ocultaría esa comparación. En desarrollo también conservamos mejoras concretas, como Q06, sin atribuirlas a consultas nuevas o a un test ciego.

Los datos proceden de un corpus pequeño, sintético y conocido. El modelo, el presupuesto y las preguntas quedaron fijados antes de sus scores. No hemos reajustado el perfil para producir una tabla más favorable.

## Visor: separa el candidato, el score y la respuesta

En **Reranking**, selecciona Q14 y la primera etapa RRF. Compara la posición original, el logit y la nueva posición. Después inspecciona qué texto entró en el contexto y qué respondió el generador.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Scores reales del cross encoder, cambios de orden y evidencia de origen" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, busca un fragmento con logit negativo que aporte parte de una respuesta. Explica por qué convertir cero en un umbral de relevancia sin evaluar la política podría eliminar evidencia útil.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva protocolo, modelos fijados y [salidas originales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/results/reranker.json). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README.

```sh
pnpm --filter @luisrc-examples/reranking-grounding test
pnpm --filter @luisrc-examples/reranking-grounding verify
```

La siguiente entrega estudia el [presupuesto de candidatos](/posts/reranking-presupuesto-candidatos-recall), porque un fragmento fuera de ese conjunto no puede subir al primer puesto por mucho que mejore el modelo.
