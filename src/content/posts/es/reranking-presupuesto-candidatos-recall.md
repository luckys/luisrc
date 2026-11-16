---
id: "RERANK-CANDIDATES"
title: "Presupuesto de candidatos: el reranker no puede ordenar lo que no recibió"
published: "2026-11-05T09:00:00Z"
locale: "es"
translationKey: "rerank-candidates"
slug: "reranking-presupuesto-candidatos-recall"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P114"]
description: "Cómo separar candidatos, top k y contexto. Comparamos presupuestos de tres, seis y diez sin confundir cobertura disponible, trabajo y calidad de respuestas."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

El fragmento correcto ocupaba el cuarto puesto, pero el reranker solo recibió tres candidatos. Cambiar su orden no podía recuperar el dato que habíamos dejado fuera.

El **presupuesto de candidatos** limita qué textos puede examinar la segunda etapa. Es una decisión diferente del número de resultados que finalmente mostramos o enviamos al generador. Mezclar ambos límites dificulta explicar si falló la recuperación inicial o la ordenación posterior.

Después del [cross encoder](/posts/cross-encoder-reranking-consulta-fragmento), mantendremos sus scores y variaremos el prefijo de candidatos que tiene permitido ordenar. Así podremos estudiar la frontera que ningún reranker puede superar por sí solo.

## Hay varios tamaños en el mismo recorrido

La primera etapa encuentra una lista. De ella extraemos hasta **M candidatos** para puntuar con el cross encoder. Después elegimos hasta **k chunks**, y una política de contexto comprueba que quepan bajo su presupuesto de tokens.

```text
Ranking inicial → primeros M → reranking → hasta k → presupuesto de contexto
```

Un M de diez no significa que diez fragmentos vayan a llegar al generador. Un k de tres tampoco garantiza que quepan tres: un límite de longitud puede obligar a seleccionar menos o a descartar un candidato demasiado grande.

En este ensayo comparamos M = **3, 6 y 10**, con k = 3 para medir evidencia. Las respuestas del generador se comparan bajo M = 10 y la misma política de contexto. No ejecutamos una nueva colección de respuestas para cada tamaño y no presentamos sus costes como si lo hubiéramos hecho.

## La función solo puede devolver IDs del prefijo permitido

El límite se aplica antes de ordenar por logit. Cada ID necesita una puntuación real para su par con la pregunta. La función rechaza un score ausente en vez de inventarle un valor neutro:

```javascript
export function rerankCandidates(original,queryId,scores,budget){
 if(!Number.isInteger(budget)||budget<1)throw Error('Presupuesto de candidatos inválido');
 return original.slice(0,budget).map(row=>{const logit=scores.get(queryId+':'+row.id);if(!Number.isFinite(logit))throw Error('Falta logit del candidato');return {id:row.id,score:logit};}).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
}
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/core.mjs) utiliza IDs versionados heredados del corpus. La operación cambia posiciones; no busca documentos nuevos, expande vecinos ni añade texto que no estaba en sus candidatos.

Esta propiedad sirve como invariante de prueba: todos los resultados deben pertenecer al prefijo de entrada. Si aparece un ID externo, ya no estamos comprobando solo reranking.

<img src="/assets/visuals/reranking-grounding/RERANK-CANDIDATES.svg" alt="El ranking inicial contiene evidencia en una posición profunda. El prefijo M limita qué candidatos puede reordenar el cross encoder; el top k final solo puede proceder de ese conjunto." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Con tres candidatos no cambia la unión del top 3

Si M y k valen tres y los tres chunks caben, reordenarlos conserva la misma unión de texto. Puede cambiar qué fragmento aparece primero, pero no qué unidades están disponibles.

Por eso, en este contrato de cobertura por unidades, la métrica permanece igual con M = 3. Esa invariancia no indica que el modelo no haya hecho nada. Indica que la métrica elegida no mide orden dentro de un conjunto que se conserva entero.

Un generador podría responder de forma diferente al recibir esos mismos fragmentos en otro orden. Esa sería una pregunta experimental distinta. Aquí no deducimos calidad de respuesta a partir de una cobertura que solo registra presencia de evidencia.

## Q14 necesita ampliar el conjunto antes de poder mejorar

En la lista RRF, la evidencia sobre métricas de caché está cuarta. Con M = 3 queda excluida. Con M = 6 o 10 entra en el conjunto y el cross encoder la sitúa primera.

Sobre las ocho preguntas test con respuesta, RRF obtiene estos resultados en top 3:

<div role="region" aria-label="Presupuesto de candidatos y evidencia del top 3 híbrido" tabindex="0" style="max-width:100%;overflow-x:auto">

| Candidatos M | Cobertura sin rerank | Cobertura con rerank | Preguntas completas con rerank |
| ---: | ---: | ---: | ---: |
| 3 | 0,8542 | 0,8542 | 6/8 |
| 6 | 0,8542 | 0,9792 | 7/8 |
| 10 | 0,8542 | 0,9792 | 7/8 |

</div>

<img src="/assets/interactive/reranking-grounding/candidate-budgets.svg" alt="Con RRF, tres candidatos conservan la cobertura original y seis o diez permiten recuperar la evidencia adicional. BM25 no mejora su cobertura test con estos presupuestos." width="360" height="500" loading="lazy" style="width:100%;height:auto" />

Seis y diez empatan en esta media. No hemos demostrado que seis baste para cualquier corpus, que sea óptimo ni que diez no ayude en otras consultas. Un dato local sirve para formular una decisión y un nuevo ensayo, no para fijar una constante universal.

## Mantener BM25 evita atribuir toda mejora a la segunda etapa

Con BM25, la cobertura media test permanece en 0,9792 y la completitud en siete de ocho para los tres presupuestos. Esa primera etapa ya situaba bastante bien la evidencia de estas preguntas conocidas.

En desarrollo conservamos Q06, donde aparecen piezas complementarias necesarias para completar la afirmación sobre el snapshot. Algunas tienen logits muy negativos y aun así aportan parte de la evidencia etiquetada. Su utilidad para la respuesta no queda resumida por interpretar el signo del score como una etiqueta de verdad.

La primera etapa y la fragmentación imponen límites antes de cualquier ranking final. Si la evidencia no existe en el corpus, ningún presupuesto la creará. Si existe pero no entra en los candidatos, necesitamos revisar recuperación o profundidad, no pedir al generador que la deduzca.

## Más candidatos implican más pares que puntuar

Un cross encoder necesita examinar el par de consulta y fragmento. Aumentar M suele añadir pares, aunque compartir candidatos entre estrategias puede permitir reutilizar una inferencia ya guardada para el mismo par exacto.

El laboratorio ejecutó 215 pares únicos para cubrir los prefijos hasta diez de BM25 y RRF. Los resultados de los presupuestos menores se derivan de esos logits conservados; no son tres mediciones independientes de latencia.

La conversión usa lotes de ocho y registra la repetición técnica con la que se completa el último. El número de pares lógicos y el de posiciones físicas del lote no deben confundirse al explicar el trabajo realizado.

## Una lista corta necesita un estado explícito

M es un máximo. La consulta negativa Q20 no tiene candidatos BM25: recortar a tres o diez sigue produciendo una lista vacía. El código devuelve ese estado sin añadir un candidato artificial.

RRF sí aporta vecinos para esa pregunta, aunque no haya una respuesta en el corpus. Tener más candidatos no demuestra que alguno sea suficiente. El generador y la política de abstención tendrán que tratar esa situación.

El visor conserva preguntas sin respuesta y resultados incompletos. Excluirlos para que cada fila tenga siempre tres elementos ocultaría una parte del contrato del sistema.

## Visor y ejercicio de límites

En **Candidatos**, selecciona RRF, Q14 y M = 3. Comprueba que no aparece la fuente necesaria. Aumenta a seis y sigue el ID del fragmento hasta su nueva posición.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Prefijos de candidatos y evidencia disponible antes y después del reranking" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, construye una pregunta cuya evidencia necesite dos chunks y deja uno fuera del prefijo. Explica qué parte del problema puede solucionar el reranker y qué parte exige cambiar otra etapa. Mantén separados el conjunto disponible y el orden que decides darle.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva [los prefijos y sus métricas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/results/answer-inputs.json). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm. La [referencia de cross encoders](https://sbert.net/docs/cross_encoder/usage/usage.html) explica por qué se aplican sobre candidatos; el siguiente artículo aborda la [selección de evidencia y su presupuesto](/posts/seleccionar-evidencia-contexto-presupuesto-tokens).
