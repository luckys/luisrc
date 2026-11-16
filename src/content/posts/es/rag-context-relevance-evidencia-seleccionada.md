---
id: "RAG-CONTEXT-RELEVANCE"
title: "Context relevance: qué evidencia llega de verdad al modelo"
published: "2026-11-07T12:00:00Z"
locale: "es"
translationKey: "rag-context-relevance-selected-evidence"
slug: "rag-context-relevance-evidencia-seleccionada"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-NDCG"]
description: "Cómo evaluar la evidencia que permanece en la entrada después de seleccionar fuentes, separar documentos de hechos y medir presupuestos con tokenizers reales."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "context-relevance", "evaluation", "tokenization"]
---

La búsqueda de Q008 encuentra las dos fuentes necesarias para explicar el separador del CSV y la zona horaria de sus fechas. Pero, cuando limitamos la entrada a 256 tokens, ninguna fuente completa cabe junto a las instrucciones y la pregunta. El prompt admitido tiene 221 tokens y cero documentos.

El ranking conserva sus aciertos. Lo que ha cambiado es la entrada que prepararíamos para el generador. Evaluar sólo retrieval nos dejaría sin observar esa pérdida.

Después de [medir el orden con nDCG](/posts/rag-ndcg-orden-grados-ideal), necesitamos comprobar qué información permanece en el contexto seleccionado. Ese es el problema de **context relevance**, con una precaución: «relevancia del contexto» no define por sí sola una métrica única.

## Ranking y contexto son dos artefactos diferentes

El retriever devuelve candidatos ordenados. Otro componente prepara los mensajes, selecciona fuentes y comprueba que la entrada respete su presupuesto. Entre ambas etapas puede desaparecer evidencia, cambiar el orden o incorporarse información que no ayuda a contestar.

En este laboratorio partimos de hasta tres documentos de la captura BM25 anterior. El **context packing** intenta añadir cada fuente completa en ese orden y mide el chat resultante. Si no cabe, prueba el siguiente candidato. No busca documentos por debajo de esos tres para rellenar el espacio.

Conservamos por separado candidatos, fuentes seleccionadas, intentos, mensajes y token IDs. Así podemos distinguir una fuente que nunca apareció en retrieval de otra que apareció, pero no llegó al prompt.

El constructor no recibe los juicios ni los hechos esperados del **gold**. Sólo después de preparar la entrada, un evaluador consulta esas anotaciones. Si seleccionáramos las fuentes conociendo las respuestas de referencia, estaríamos evaluando otro sistema.

<img src="/assets/visuals/rag-evaluation/RAG-CONTEXT-RELEVANCE.svg" alt="El constructor recibe candidatos y mide el chat completo sin gold. Después se evalúan las fuentes seleccionadas con documentos, hechos y rangos anotados. No se ejecuta el generador." width="360" height="850" loading="lazy" style="width:100%;height:auto" />

## Qué entendemos aquí por context relevance

El [trabajo de Ragas](https://arxiv.org/html/2309.15217v2) estudia hasta qué punto el contexto contiene información necesaria para responder. Su estimación de context relevance utiliza un LLM para extraer frases relevantes y relacionarlas con las frases totales.

Nosotros no ejecutamos ese evaluador ni llamamos «score Ragas» a otro cálculo. Utilizamos tres indicadores observables con el gold de esta colección:

- Fracción de documentos seleccionados que aportan algún hecho requerido.
- Cobertura de los hechos requeridos que quedan disponibles.
- Fracción del texto de fuentes ocupada por las citas literales anotadas como necesarias.

Los tres responden a preguntas diferentes. El primero trata documentos como unidades. El segundo cuenta hechos de referencia. El tercero usa rangos de texto. Un valor alto en uno no sustituye a los demás ni demuestra que el modelo utilice esa información.

Estos indicadores dependen de nuestras anotaciones. No evalúan automáticamente cualquier pregunta o documento en lenguaje natural. Un hecho válido que no esté anotado tampoco aparecerá como cobertura adicional.

## Documentos relevantes entre documentos seleccionados

La primera fracción divide los documentos seleccionados con grado 1 o 2 entre todos los seleccionados:

```text
Selected document relevance = documentos relevantes seleccionados / documentos seleccionados
```

Se parece a una precisión sobre la selección efectiva, pero no es la **Precision@k** que definimos antes. Aquella divide por k, incluso si el buscador devuelve menos resultados. Aquí dividimos por el número de fuentes que realmente forman parte de la entrada.

En Q007, las tres fuentes admitidas son `exports-1`, `retries-1` y `pagination-2`. Sólo la primera aporta los hechos requeridos. La fracción es 1/3.

En Q008 entran `exports-2`, `exports-1` y `backups-1`. Las dos primeras aportan evidencia y la tercera no responde la pregunta: la fracción es 2/3.

Si no entra ninguna fuente, el denominador es cero y registramos **null**, «no definido». No lo convertimos en un contexto perfectamente enfocado por haber eliminado todo.

## La cobertura de hechos mira lo que aún falta

La segunda medida divide los hechos requeridos presentes en las fuentes elegidas entre todos los hechos requeridos:

```text
Required fact coverage = hechos requeridos cubiertos / hechos requeridos
```

En esta versión cada hecho referencia un documento, una revisión y una cita literal. Al seleccionar el documento completo comprobamos que coincida con la fuente canónica; un ID correcto con texto o revisión cambiados no recibe crédito automáticamente.

Q007 requiere dos hechos que están juntos en `exports-1`: el máximo de filas y el separador del CSV. Aunque sólo uno de sus tres documentos seleccionados sea relevante, la cobertura de hechos es 2/2 = 1.

Q008 también cubre dos hechos, pero repartidos entre `exports-1` y `exports-2`. Su cobertura vuelve a ser 1. La diferencia entre 1/3 y 2/3 de documentos relevantes no significa que una de las dos preguntas tenga necesariamente menos puntos de referencia cubiertos.

<img src="/assets/interactive/rag-evaluation/context-docs-facts.svg" alt="Q007 y Q008 conservan tres fuentes y cubren sus dos hechos requeridos. La fracción de documentos relevantes es un tercio en Q007 y dos tercios en Q008. Los denominadores representan unidades diferentes." width="360" height="570" loading="lazy" style="width:100%;height:auto" />

Si la entrada está vacía para una pregunta que necesita dos hechos, la cobertura es 0/2 = 0. Es un cero válido, distinto del ratio documental sin definir. Para una pregunta sin hechos requeridos en el corpus, la cobertura queda sin definir y el caso se informa como **unanswerable**.

## La fracción de texto anotado necesita declarar su unidad

El tercer indicador suma la longitud de los rangos anotados como evidencia requerida dentro de los cuerpos seleccionados y la divide entre la longitud total de esos cuerpos:

```text
Required evidence share = unión de rangos requeridos / texto total de cuerpos seleccionados
```

Utilizamos unidades **UTF-16**, igual que los offsets del gold. No contamos palabras, bytes ni tokens. Los títulos, instrucciones, pregunta, serialización JSON y marcas de chat quedan fuera de este denominador.

En Q008, las fuentes seleccionadas contienen 291 unidades UTF-16. Los rangos requeridos ocupan 105: la fracción es aproximadamente **0,3608**. Eso no significa que el 63,92 % restante sea semánticamente inútil. Puede incluir espacios, información de apoyo o texto que nuestra anotación no exige.

Por eso lo llamamos un **proxy del texto anotado**, no un porcentaje universal de relevancia. Cambiar el alcance de las citas puede cambiarlo sin alterar la respuesta que un lector podría construir.

El evaluador une los rangos que se solapan para no contarlos dos veces. También declara la unidad porque `string.length` en JavaScript no cuenta caracteres percibidos por una persona: la prueba unitaria con un emoji comprueba esa diferencia. Es un control de implementación, no un documento del corpus original.

## Medir el chat completo evita presupuestos ficticios

No estimamos el tamaño sumando palabras ni usando una regla fija de caracteres por token. Aplicamos la **chat template** del tokenizer fijado y contamos su secuencia completa, con el inicio de respuesta del assistant.

La [documentación de chat templates](https://huggingface.co/docs/transformers/chat_templating) explica que los mensajes se convierten en una secuencia con marcas de rol. Esas marcas y el formato también forman parte de la entrada. Si añadimos después tokens especiales duplicados o truncamos sin registrarlo, el número deja de describir el prompt previsto.

Usamos [Transformers.js 3.8.1](https://huggingface.co/docs/transformers.js/v3.8.1/api/tokenizers), sin padding ni truncamiento, y comprobamos que las máscaras de atención sean unos. El cuerpo de cada fuente se admite completo o se descarta:

```javascript
const accepted = proposed.inputIds.length <= inputLimit;
```

La [implementación completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/context-core.v1.mjs) conserva los intentos y el estado final. La pregunta y las instrucciones tampoco se recortan para simular que una entrada cabe. Una base demasiado grande sería un rechazo técnico; esa rama se prueba en unidad, pero no aparece en las composiciones capturadas.

## Qué ocurrió con los tres presupuestos fijados

Se prepararon 20 preguntas con dos tokenizers y tres límites de entrada: **120 composiciones**. Son los tokenizers de **Qwen2.5-0.5B-Instruct** y **Qwen2.5-1.5B-Instruct**, en las revisiones fijadas en el [manifiesto de metadata](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/context-tokenizers.v1.json). El proceso realizó **474 conteos reales** porque midió también bases e intentos que acabaron descartados.

Con 256 tokens, en las veinte preguntas caben instrucciones y pregunta, pero ninguna fuente completa. Los 40 casos de ambos tokenizers quedan como `empty_context`. Sus entradas tienen entre 212 y 226 tokens.

Con 384 y 1536 entran todas las fuentes candidatas. Son tres por pregunta, salvo Q020, cuya búsqueda sólo produjo dos. Los prompts con fuentes tienen entre 320 y 383 tokens.

<img src="/assets/interactive/rag-evaluation/context-budgets.svg" alt="Para Q008, el límite 256 admite 221 tokens y ninguna fuente, con cobertura de hechos cero. Los límites 384 y 1536 admiten los mismos 371 tokens, tres fuentes y cobertura de hechos uno." width="360" height="620" loading="lazy" style="width:100%;height:auto" />

**384 y 1536 producen las mismas selecciones y entradas en este ensayo.** No buscamos otro límite para fabricar un escalón intermedio. Aumentar ese presupuesto no añade evidencia aquí, aunque podría hacerlo con otras fuentes más largas.

También coinciden los prompts y token IDs entre A y B para cada pregunta y límite. Es una observación sobre estos tokenizers fijados. No implica que sus modelos generen las mismas respuestas ni que tengan el mismo coste.

## Preparar una entrada válida no resuelve una falta de evidencia

Q002 conserva sólo uno de los dos hechos requeridos incluso con el límite mayor. La fuente `backups-2` no está entre los tres candidatos utilizados. Ampliar espacio no puede introducir una fuente que el constructor nunca recibe.

Q018 sí recibe documentos, pero ninguno especifica la moneda preguntada. Su fracción documental es 0 y su cobertura de hechos queda sin definir porque el gold la clasifica como unanswerable. Un prompt con fuentes no es automáticamente un prompt con respuesta disponible.

Tampoco contar dos veces información repetida convierte el contexto en más completo. El ratio documental no identifica por sí solo redundancia entre fuentes, y nuestra cobertura depende de los hechos y referencias anotados. Una colección que admita varias evidencias alternativas para el mismo punto necesitaría representarlas en su gold.

Estas limitaciones permiten localizar el siguiente trabajo: revisar retrieval cuando falta una fuente, revisar selección cuando se descarta una disponible y evaluar la respuesta para comprobar si aprovecha lo que sí llegó.

## El límite didáctico no cambia el contrato de A/B

La futura comparación de generadores conserva el límite de **1536 tokens de entrada** y hasta 192 de salida ya fijados. Son presupuestos del experimento, no una afirmación sobre la capacidad máxima de cada modelo.

Los límites 256 y 384 enseñan el comportamiento de selección; no sustituyen silenciosamente esa configuración. En el baseline se verifica que las mismas fuentes completas y los mismos mensajes estén disponibles para ambos tokenizers.

Sólo se prepararon diez archivos JSON de metadata, con revisiones y hashes registrados. No se cargaron pesos ni se generaron tokens de respuesta. Este bloque evalúa evidencia disponible, no **faithfulness**, utilidad del generador o calidad de abstención.

## Compara candidatos, fuentes y gold sin mezclarlos

Empieza por Q008 y cambia el límite entre 256 y 384. Observa que los candidatos siguen ahí cuando la entrada queda sin fuentes. Después compara Q007, Q002 y Q018 y revisa qué denominador explica cada valor.

<iframe src="/assets/interactive/rag-evaluation/context.html" title="Composiciones guardadas con candidatos, fuentes admitidas, chat completo, tokens y métricas de evidencia separadas del gold" width="100%" height="1900" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`. El comando `node packages/rag-evaluation/verify-contexts.v1.mjs` verifica la [captura original](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/contexts.v1.json) mediante hashes y reconstrucción. Tras preparar la metadata según el README, `node packages/rag-evaluation/verify-contexts.v1.mjs --tokenizers` vuelve a comprobar los 474 conteos sin generar respuestas. Las pruebas se ejecutan con `pnpm --filter @luisrc-examples/rag-evaluation test`.

Como ejercicio, elige una pregunta con todos sus hechos presentes y escribe una respuesta que omita uno. El contexto puede conservar cobertura completa mientras la respuesta queda incompleta. Evaluar esa salida, y comprobar si lo que afirma está respaldado, será el siguiente paso de la serie.
