---
id: "P113"
title: "Retrieval léxico con BM25: encontrar palabras no basta para reunir una respuesta"
published: "2026-11-04T08:00:00Z"
locale: "es"
translationKey: "p113"
slug: "retrieval-lexico-bm25-chunks-evidencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P106", "P111", "P112"]
description: "Cómo construir una baseline léxica sobre chunks versionados, interpretar BM25 y comprobar la evidencia recuperada antes de añadir embeddings."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

El buscador devolvió tres fragmentos para una pregunta sobre el índice glucémico del pan. Nuestro corpus hablaba de restauración de copias, caché e índices de búsqueda. Había coincidencias de palabras, pero no había una respuesta.

El **retrieval léxico** recupera textos a partir de sus términos. Es una herramienta útil para nombres exactos, identificadores y vocabulario específico. Para utilizarlo en un RAG necesitamos distinguir qué palabras coinciden de qué información contienen realmente los resultados.

Partimos de la [serie de ingesta documental](/posts/evaluar-chunking-bm25-cobertura-evidencia-rag). Allí fijamos documentos, versiones, procedencia y fragmentos. Ahora mantendremos esa preparación constante para comparar después tres señales: **BM25**, similitud de **embeddings** y una fusión de sus rankings.

## La unidad del índice será un chunk versionado

El laboratorio utiliza tres documentos sintéticos conocidos: RUNBOOK sobre restauración, COLUMNS con instrucciones de restauración y caché, y HTML sobre reconstrucción de índices. No son páginas descargadas de un corpus de producción.

Elegimos la partición mecánica de **32 unidades**, sin overlap: 13 chunks sobre 367 unidades de origen. La mantenemos como baseline, aunque otro overlap obtuviera una métrica local mejor en el ensayo anterior. Cambiar la partición y el retriever a la vez dificultaría atribuir el resultado a una decisión concreta.

Cada fragmento conserva ID, representación, versión, offsets y texto. Indexar un chunk no lo convierte en un documento independiente de su fuente: las citas posteriores deben poder volver al rango original.

La llamada de construcción reutiliza el índice de P106 y deja el título vacío:

```javascript
buildIndex(inputs.chunks.map(c=>({id:c.id,title:'',body:c.text})),analyzer('fold'))
```

Es una expresión de [evaluate.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/evaluate.mjs), donde también se preparan las otras señales. El texto indexado es solo el cuerpo; no añadimos respuestas, etiquetas gold ni metadata al contenido para ayudar al buscador.

## El analizador define qué cuenta como coincidencia

Antes de construir postings, el analizador transforma el texto en términos. Nuestra configuración **fold** normaliza el vocabulario según las reglas ya probadas en P106. La consulta utiliza exactamente el mismo analizador.

Eso evita comparar dos representaciones incompatibles, por ejemplo una consulta conservada con mayúsculas contra un índice que las eliminó. También supone pérdida de distinciones: normalizar puede juntar formas que antes eran diferentes. La decisión debe responder al idioma y al tipo de datos, no a una preferencia estética.

Un **posting** registra en qué chunks aparece un término y cuántas veces. Para cada consulta, el buscador reúne candidatos que contienen alguno de sus términos indexados. Si ninguno coincide, esta implementación devuelve una lista vacía.

No incorpora por sí sola un diccionario de sinónimos ni un modelo que relacione «respaldo» con «copia de seguridad». Un analizador puede añadir esas transformaciones, pero entonces forman parte explícita del sistema que hay que evaluar.

## BM25 pondera coincidencias, frecuencia y longitud

No todas las coincidencias pesan igual. Un término presente en casi todos los chunks diferencia poco; uno más específico puede ayudar a localizar una instrucción concreta. **BM25** combina esa frecuencia en el corpus con la frecuencia dentro del fragmento y un ajuste por longitud.

La repetición de un término dentro del mismo chunk tiene rendimiento decreciente en el score. El parámetro **k1** controla esa saturación; **b** controla cuánto interviene la longitud. El laboratorio fija k1 = 1,2 y b = 0,75 antes de comparar resultados. La [documentación de Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity) describe ambos parámetros; nuestra implementación es didáctica y no ejecuta Elasticsearch.

Un score mayor significa que el chunk queda por delante bajo estas reglas. No es una probabilidad de que responda correctamente. Tampoco permite comparar directamente un 6 de BM25 con un 0,7 de similitud coseno.

## Una explicación por términos permite discutir el ranking

Q01 pregunta qué registra el manifiesto antes de restaurar. El primer chunk recibe un score aproximado de **6,4767**. Conservamos el aporte de cada término, junto a su frecuencia, frecuencia documental y longitud del fragmento.

<img src="/assets/interactive/retrieval-strategies/lexical-terms.svg" alt="Contribuciones por término al score del primer resultado de Q01. Los términos específicos pesan más que algunas coincidencias muy comunes." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

Esta descomposición ayuda a formular preguntas concretas: ¿el resultado ganó por «manifiesto» o por palabras muy comunes? ¿El vocabulario del usuario aparece en el texto indexado? ¿Un cambio de analizador alteró las coincidencias?

No explica todavía si todos los datos necesarios están juntos. La pregunta exige checksum y versión del esquema, y esa evidencia puede ocupar más de un fragmento. La evaluación reúne las unidades de fuente presentes en el **top 3**, sin premiar dos veces una unidad repetida.

<img src="/assets/visuals/retrieval-strategies/P113.svg" alt="Una consulta y los chunks pasan por el mismo analizador. Los postings producen candidatos, BM25 los ordena y el top 3 se contrasta con rangos de fuente versionados." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Una lista vacía y una respuesta ausente son situaciones distintas

Q20 contiene «telescopio lunar calibración». BM25 no encuentra términos que produzcan resultados y devuelve cero chunks. Q19, sobre el índice glucémico del pan, sí devuelve tres en top 3 por coincidencias que no sostienen la respuesta.

Ambas preguntas están etiquetadas sin respuesta en este corpus. Su cobertura y completitud son **null**, y se muestran fuera de la media de consultas con respuesta. Asignarles cobertura uno porque no tienen hechos requeridos haría parecer exitoso un sistema que entrega contenido ajeno.

La ausencia de resultados puede ayudar a detectar ciertos casos, pero no basta como criterio de abstención. Q19 muestra el otro fallo: una consulta fuera de alcance que aun así comparte vocabulario con documentos disponibles.

## La baseline funciona bien aquí y sigue teniendo límites

En las ocho preguntas test con respuesta, BM25 obtiene cobertura media **0,9792** y completa **7 de 8** preguntas en top 3. Las preguntas y los tres documentos ya eran conocidos; no presentamos esa cifra como generalización a usuarios nuevos.

Q18 queda incompleta porque falta parte de la información sobre revisiones y citas. El índice cubre el texto original, pero eso no obliga al ranking a situar todos sus fragmentos necesarios en las tres primeras posiciones.

También conservamos Q06, donde ninguna de las tres señales posteriores completará la evidencia con este presupuesto. Antes de sustituir una tecnología, conviene identificar si el problema viene del vocabulario, del corte, de k, del gold o del orden de los resultados.

## Visor: lee el texto y la explicación de su score

En **Comparar**, selecciona BM25 y Q01. Abre la explicación del score de cada fragmento y compárala con los hechos requeridos. Después prueba Q19 y Q20. El cambio entre tres resultados y ninguno se produce sin que ninguna de las dos consultas tenga respuesta.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Rankings BM25 con términos, rangos y evidencia etiquetada" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El control k inspecciona el ranking guardado; no vuelve a buscar. Como ejercicio, localiza una pregunta cuyo dato necesario esté en el cuarto resultado. Explica qué ganaría y qué añadiría al contexto aumentar k. No modifiques la etiqueta para hacer que el top 3 parezca suficiente.

## Código y siguiente comparación

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) incluye protocolo previo, las veinte preguntas, resultados completos y [auditoría](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/verify.mjs). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README.

```sh
pnpm --filter @luisrc-examples/retrieval-strategies test
pnpm --filter @luisrc-examples/retrieval-strategies verify
```

El siguiente artículo estudia [retrieval denso](/posts/retrieval-denso-embeddings-consultas-coseno), manteniendo los mismos chunks y preguntas para poder observar qué cambia al sustituir la señal de ordenación.
