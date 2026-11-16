---
id: "RETRIEVAL-DENSE"
title: "Retrieval denso: la similitud de embeddings también necesita una evaluación"
published: "2026-11-04T09:00:00Z"
locale: "es"
translationKey: "retrieval-dense"
slug: "retrieval-denso-embeddings-consultas-coseno"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P113"]
description: "Embeddings reales para consultas y chunks, coseno exacto y un caso donde la respuesta queda novena. Cómo mantener un perfil coherente e interpretar los resultados."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

La pregunta pedía las métricas de la caché. El chunk que contenía «hit ratio y latencia» quedó noveno en la búsqueda densa, mientras BM25 lo encontraba primero. El modelo produjo vectores válidos y el cálculo fue correcto; la evidencia útil quedó fuera del contexto.

El **retrieval denso** representa consultas y documentos mediante embeddings y los ordena por una medida de similitud. Puede relacionar textos que usan vocabulario diferente, pero su utilidad depende de qué relaciones aprendió el modelo y de cómo preparamos la entrada.

Continuamos la [baseline léxica](/posts/retrieval-lexico-bm25-chunks-evidencia) con los mismos 13 chunks y veinte preguntas. Así no atribuimos al encoder un cambio causado por otra partición del documento.

## Sparse y dense describen representaciones diferentes

En una representación **sparse** basada en términos, las dimensiones se relacionan con un vocabulario. Cada fragmento activa una parte de esas dimensiones. En BM25 podemos inspeccionar qué término aportó a una coincidencia.

Una representación **dense** utiliza un número fijo de componentes, en nuestro caso 384. Sus valores se aprenden a partir del entrenamiento del modelo. No asignamos a una componente una etiqueta humana como «restauración» o «caché» para explicar el resultado.

El encoder transforma texto en un punto de ese espacio. Si la representación resulta adecuada para la tarea, textos relevantes pueden quedar próximos incluso sin compartir todas las palabras. Esa posibilidad requiere evaluación: dos textos cercanos pueden compartir tema sin sostener el mismo dato o la misma condición.

## Consulta y documento deben compartir el perfil previsto

Usamos `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`, con pesos **q8**, CPU y **Transformers.js 3.8.1**. Mantenemos el perfil declarado en los ensayos anteriores, sin sustituirlo después de ver estas métricas.

La captura ejecuta **AutoModel**, obtiene representaciones de tokens y aplica **mean pooling** ponderado por attention mask, incluidos los special tokens activos. El padding queda fuera de la media. Cada salida tiene 384 componentes.

Todos esos detalles forman parte del contrato. Mismo número de dimensiones no significa mismo espacio: mezclar vectores de modelos o revisiones incompatibles puede producir números sin una interpretación útil para recuperar documentos. Algunos modelos requieren prefijos distintos para query y passage; habría que respetar ese contrato si eligiéramos uno de ellos.

En este ensayo codificamos **13 chunks y 20 consultas**, 33 entradas en total. Guardamos sus vectores, IDs de tokens, máscaras y runtime. Comprobamos la longitud completa antes de inferir y no truncamos. El límite de trabajo es 128 tokens, una decisión del experimento.

## El coseno compara direcciones

La **similitud coseno** divide el producto escalar por el producto de las normas. Al hacerlo evita que una simple multiplicación de todos los componentes por una constante positiva cambie la similitud de ese vector.

```text
coseno(q, d) = suma(q[i] × d[i]) / (norma(q) × norma(d))
```

Una dirección idéntica tiene coseno uno; vectores ortogonales dan cero. Puede haber valores negativos. El número describe la relación geométrica bajo el perfil elegido, no una probabilidad de que el fragmento responda a la pregunta. La [documentación de Sentence Transformers](https://sbert.net/docs/sentence_transformer/usage/semantic_textual_similarity.html) muestra distintas medidas y ejemplos de similitud entre pares de textos.

La función del laboratorio valida las entradas antes de calcular:

```javascript
export function cosine(a,b){
 if(!a.length||a.length!==b.length||![...a,...b].every(Number.isFinite))throw Error('Vectores incompatibles');
 const denominator=Math.hypot(...a)*Math.hypot(...b);if(!denominator)throw Error('Norma nula');
 return a.reduce((sum,value,i)=>sum+value*b[i],0)/denominator;
}
```

El [archivo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/ranking.mjs) también ordena los candidatos y resuelve empates por ID. Rechazar un vector nulo o una dimensión distinta evita convertir una entrada inválida en un ranking aparentemente normal.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-DENSE.svg" alt="Chunks y consultas se codifican con el mismo perfil declarado. Los vectores de 384 dimensiones se comparan por coseno exacto y el top 3 se contrasta con evidencia de fuente." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Aquí buscamos de forma exacta, sin ANN

Para cada consulta calculamos el coseno con los trece chunks y ordenamos todos. Con este corpus pequeño no necesitamos introducir un índice aproximado para explicar el comportamiento del retriever.

Así, si un chunk relevante queda noveno, no podemos culpar a un vecino omitido por ANN. Está entre los candidatos; su posición procede de la representación y la medida utilizadas. La calidad del encoder para esta consulta y la calidad del índice aproximado son problemas distintos.

No descartamos candidatos mediante un umbral de similitud. Siempre hay vecinos ordenables, incluso cuando ninguno contiene la respuesta. Esto hace visible un riesgo que un servicio final tendría que tratar de forma explícita.

## Q14 permite seguir un fallo hasta su posición

Q14 pregunta qué métricas medir para la caché. El primer resultado denso es RUNBOOK `[128,160)`, con coseno aproximado **0,2980**. El fragmento con la evidencia etiquetada, COLUMNS `[64,96)`, obtiene **0,1391** y queda noveno.

<img src="/assets/interactive/retrieval-strategies/dense-evidence.svg" alt="Los trece chunks ordenados por coseno para Q14. COL 64, resaltado en verde, contiene la evidencia y ocupa el noveno puesto. RUN, COL y HTML indican la fuente y el primer ordinal." width="360" height="720" loading="lazy" style="width:100%;height:auto" />

La consulta y el resultado pueden compartir asociaciones que no bastan para responder. No tenemos una explicación causal del fallo interno del encoder a partir de esos dos scores. Sí podemos comprobar una consecuencia: el top 3 no contiene las unidades gold y su cobertura es cero.

Este caso tampoco demuestra que todos los modelos densos rindan peor. Cambiar el modelo, el pooling, la tarea de entrenamiento o las entradas requeriría otro experimento. Aquí conservamos el perfil fijado y el resultado que produjo.

## El promedio no sustituye los casos individuales

En las ocho preguntas test con respuesta, la cobertura media densa es **0,7792** y completa cinco preguntas. BM25 alcanza 0,9792 y siete. En Q12 la búsqueda densa recupera solo 0,4 de la evidencia; en Q18 ambas quedan en 0,8333.

También hay preguntas donde la búsqueda densa encuentra todo lo requerido. Q17, sobre reconstrucción y cambio de referencia del índice, obtiene cobertura uno. Conservar esos casos evita convertir una regresión concreta en una descripción universal de la tecnología.

En Q20, sin respuesta etiquetada y sin coincidencias léxicas, el retriever denso devuelve tres vecinos en top 3. Encontrar un vecino más cercano que los demás no demuestra que sea suficientemente relevante.

## Visor: separa la geometría de la evidencia

En **Comparar**, elige Denso y Q14. Lee los tres textos antes de abrir los hechos requeridos. Después selecciona COLUMNS `[64,96)` en el diagnóstico de pares: verás producto escalar, normas y coseno calculados desde los vectores guardados.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Retrieval denso con vecinos reales, cálculo de coseno y evidencia etiquetada" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El navegador inspecciona datos, no ejecuta el encoder. Como ejercicio, busca una pregunta donde BM25 y denso recuperen toda la evidencia pero ordenen fragmentos diferentes. Comprueba si esa diferencia afecta al resultado cuando reduces k.

## Auditar sin repetir la inferencia

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) conserva los [33 vectores originales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/results/embeddings.json), modelo fijado y entradas previas. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README.

```sh
pnpm --filter @luisrc-examples/retrieval-strategies test
pnpm --filter @luisrc-examples/retrieval-strategies verify
```

La auditoría recalcula similitudes y rankings desde los vectores. No vuelve a ejecutar el modelo. La siguiente entrega combina esta señal con BM25 mediante [Reciprocal Rank Fusion](/posts/rrf-fusion-rankings-bm25-vectores), conservando sus desacuerdos para comprobar qué hace realmente la fusión.
