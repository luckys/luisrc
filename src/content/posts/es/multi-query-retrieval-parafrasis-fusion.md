---
id: "RETRIEVAL-MULTIQUERY"
title: "Multi-query: tres búsquedas pueden recuperar menos evidencia que una"
published: "2026-11-04T12:00:00Z"
locale: "es"
translationKey: "retrieval-multiquery"
slug: "multi-query-retrieval-parafrasis-fusion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RETRIEVAL-FILTERS"]
description: "Cómo combinar la consulta original con paráfrasis, deduplicar listas y medir el efecto. Un ensayo real que pierde la evidencia de una pregunta al ampliar la búsqueda."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

La consulta original recuperaba toda la instrucción necesaria. Al añadir dos paráfrasis y fusionar las tres listas, la evidencia desapareció del top 3. Habíamos ampliado las oportunidades de encontrar texto y cambiado, a la vez, la forma de elegir qué texto conservar.

**Multi-query retrieval** busca varias formulaciones de una necesidad de información. Puede ayudar cuando el usuario y el corpus usan vocabulario distinto o cuando una pregunta combina varios aspectos. La utilidad depende de las variantes y de cómo reunimos sus resultados.

Tras estudiar [filtros](/posts/retrieval-filtros-metadata-antes-despues-top-k), vamos a mantener las fuentes y el retriever fijos. Solo añadiremos formulaciones y una política de fusión auditable.

## Una variante es otra consulta, no otra fuente

Para siete preguntas redactamos dos paráfrasis, además de conservar la original. Cada texto se ejecuta sobre el mismo índice BM25. No son siete documentos nuevos ni respuestas generadas.

En Q03, por ejemplo, la original pregunta dónde mantener dos copias para no depender de un volumen. Una variante habla de respaldos y de un solo disco. Ese cambio de vocabulario puede alterar coincidencias y scores aunque intentemos conservar la necesidad de información.

Las variantes de este laboratorio están **redactadas por el autor**, con el corpus ya conocido y fijadas antes de sus rankings. No las generó un LLM. Sirven para estudiar el mecanismo, sin medir la capacidad de un generador de paráfrasis para usuarios nuevos.

En un sistema que sí utilizase un modelo, tendríamos otra etapa que evaluar: fidelidad de la variante, conservación de restricciones, repetición entre textos y coste de generarlos. El resultado del retriever no permitiría atribuir por sí solo qué parte falló.

## Mantener la original ofrece una comparación trazable

Conservamos tres listas por caso: original, primera paráfrasis y segunda paráfrasis. Así podemos comparar la consulta sin expansión con la combinación y volver a cada texto cuando cambia un resultado.

El preparador evita ejecutar dos veces textos idénticos mediante un conjunto. Si dos propuestas son exactamente iguales, no deben dar dos votos al mismo ranking por accidente.

Este fragmento crea las listas y aplica la fusión:

```javascript
const query=inputs.queries.find(q=>q.id===spec.queryId),texts=[...new Set([query.text,...spec.variants])],rankings=texts.map(lexical),ranking=reciprocalRankFusion(rankings,inputs.protocol.fusion);
```

El [evaluador completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/evaluate.mjs) conserva cada lista, el origen de los textos y las métricas frente a los hechos de la pregunta original. No sustituimos ese gold por otro más fácil cuando cambia el vocabulario.

## La fusión decide qué hacer con las oportunidades adicionales

Una unión de candidatos recoge todo lo que apareció en alguna búsqueda. Pero enviar esa unión entera al modelo puede superar el presupuesto de contexto o llenarlo de contenido repetido. Necesitamos ordenar y recortar.

El ensayo usa **RRF con constante 60 y ventana 10** por lista, y evalúa top 3. Un candidato presente en varias formulaciones puede acumular aportes. Otro que responda bien a la original pero no a las variantes puede descender.

Conservar la consulta original entre las listas no garantiza conservar sus mejores resultados en el top k fusionado. Su influencia compite con las demás. Duplicar variantes muy parecidas tampoco añade diversidad real: puede reforzar varias veces la misma interpretación.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-MULTIQUERY.svg" alt="Original y dos paráfrasis redactadas pasan por el mismo BM25. Tres listas conservan su procedencia, RRF reúne IDs y top 3 se evalúa contra la intención original." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Q08 pierde la instrucción que antes estaba presente

La pregunta original es «¿Qué hacer si el checksum no coincide?». BM25 recupera toda la evidencia requerida: detener la restauración y conservar el archivo para investigar.

Una variante habla de «fallo en la verificación de integridad antes de recuperar datos»; la otra, de un checksum diferente al esperado y los pasos de restauración. Son formulaciones plausibles, pero cambian qué términos guían cada lista. La primera ya no menciona explícitamente el checksum ni la condición concreta. Esa pérdida de precisión merece una revisión de fidelidad antes de atribuir el fallo únicamente a la fusión.

Con las tres listas fusionadas, la cobertura de Q08 pasa de **uno a cero** en top 3. El laboratorio conserva todos los resultados para inspeccionar cómo cambia el orden. No eliminamos una paráfrasis después para presentar la expansión como una mejora.

<img src="/assets/interactive/retrieval-strategies/multi-coverage.svg" alt="Comparación de cobertura entre consulta original y tres listas fusionadas para seis preguntas con respuesta. Q08 cae de uno a cero; el resto conserva su cobertura, incluida la incompleta Q18." width="360" height="440" loading="lazy" style="width:100%;height:auto" />

En Q03, Q04, Q13 y Q17 se mantiene cobertura uno. Q18 sigue en 0,8333. En estos seis casos con respuesta no hay una mejora de cobertura que compense la regresión observada. Esa conclusión describe estas variantes y esta política, sin resolver el valor de multi-query para cualquier aplicación.

## Más consultas también pueden ampliar el ruido

Q19 pregunta por el índice glucémico del pan, fuera del corpus. Añadimos dos variantes del mismo tema y conservamos el resultado como negativo. Su cobertura sigue siendo null: no existe una respuesta gold que podamos completar.

Una formulación puede eliminar una coincidencia accidental y otra puede introducirla. Fusionar listas de consultas sin respuesta no crea una fuente válida; solo reorganiza candidatos disponibles.

También conviene conservar las negaciones y condiciones de la original. Una variante sobre «errores del origen» no debería convertir una pregunta sobre si se almacenan en una instrucción de almacenarlos. Esa fidelidad se estudia con más detalle en la siguiente entrega de query rewriting.

## El coste empieza por contar qué trabajo hemos añadido

En el laboratorio hay **tres búsquedas BM25 por caso**, 21 en los siete casos, frente a siete para sus originales. Ese contador es verificable sin atribuirle una duración que no hemos medido.

Si las búsquedas de un servicio se ejecutan en paralelo, su latencia no tiene por qué triplicarse. El trabajo total, las solicitudes, los candidatos y la fusión siguen existiendo. Si además generamos variantes con un modelo, habría que medir esa etapa por separado.

Un presupuesto explícito puede limitar cuántas variantes, candidatos y fragmentos finales aceptamos. La decisión útil es cuánto aporta esa expansión al problema concreto, comparado con su trabajo adicional y con una baseline que ya puede resolver muchas consultas.

## Visor: desactiva variantes y observa qué lista influyó

En **Multi-query**, selecciona Q08. Con las tres casillas marcadas verás el resultado guardado de la combinación. Deja solo la original y comprueba que reaparece la evidencia. Después activa cada paráfrasis por separado.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Listas BM25 de original y paráfrasis con fusión local de subconjuntos" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Las casillas operan sobre listas ya guardadas. No vuelven a consultar el índice ni generan texto. Si desmarcas todas, el contexto queda vacío; el visor conserva ese estado sin inventar un candidato de respaldo.

Como ejercicio, escribe una paráfrasis de una pregunta que aún no hayas inspeccionado. Anota qué intención y restricciones debe conservar antes de buscar. Guarda todos sus resultados, incluso si empeoran la consulta original.

## Código y siguiente decisión

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) conserva las [variantes fijadas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/variants.json), listas, contribuciones y regresiones. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm.

```sh
pnpm --filter @luisrc-examples/retrieval-strategies test
pnpm --filter @luisrc-examples/retrieval-strategies verify
```

La [documentación de RRF](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) sirve como referencia de la fórmula, no como garantía de mejora. El siguiente artículo estudia [query rewriting](/posts/query-rewriting-intencion-restricciones-retrieval): qué significa cambiar la formulación y cómo detectar algunos cambios que no deberíamos aceptar.
