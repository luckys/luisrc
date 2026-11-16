---
id: "RETRIEVAL-REWRITE"
title: "Query rewriting: conservar palabras clave no garantiza conservar la intención"
published: "2026-11-04T13:00:00Z"
locale: "es"
translationKey: "retrieval-rewrite"
slug: "query-rewriting-intencion-restricciones-retrieval"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RETRIEVAL-MULTIQUERY"]
description: "Una regla de protección literal detecta restricciones borradas, pero acepta una orden que cambia la pregunta. Reformulación, fallback y métricas separadas de la calidad de recuperación."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

La regla conservó «cache», «miss», «origen» y «error», y aceptó la propuesta. Sin embargo, una pregunta sobre si debían guardarse errores se había convertido en una orden de guardarlos siempre. Los términos importantes seguían allí; la intención había cambiado.

**Query rewriting** transforma una consulta antes de buscar. Puede resolver una referencia del contexto, simplificar una formulación o expresar mejor la necesidad de información para el retriever. Esa transformación necesita conservar lo que el usuario quiere saber, incluidas condiciones y límites.

Después de [multi-query](/posts/multi-query-retrieval-parafrasis-fusion), donde manteníamos varias listas, estudiaremos otra política: aceptar una propuesta como consulta de búsqueda o volver a la original si falla un control.

## Reformular y responder son tareas distintas

Una reformulación podría convertir «¿y cuánto se conserva?» en una consulta explícita sobre retención de copias, si el contexto anterior deja claro ese referente. No debería inventar una duración para que el buscador confirme el número supuesto.

Introducir la respuesta esperada en la consulta puede producir resultados atractivos y una evaluación engañosa. En particular, redactar variantes con el corpus delante no equivale a demostrar que un sistema genera buenas reformulaciones para preguntas nuevas.

Nuestro laboratorio utiliza propuestas **escritas por el autor**, ocho revisadas como equivalentes y ocho controles con intención alterada. Quedaron fijadas antes de evaluarlas. No hay una llamada oculta a un LLM ni un modelo entrenado para reescribir.

## El contrato incluye qué detalles no podemos perder

Algunas palabras son señales evidentes de una pérdida: un identificador, una versión, una cantidad o una negación. Para cada caso declaramos términos protegidos. En Q08 son «checksum» y «no»; en Q11, «TTL» y «clave».

La política comprueba tokens normalizados, no coincidencias de subcadenas. Así «no» no se considera conservado solo por aparecer dentro de otra palabra. Normaliza acentos y mayúsculas para esta comprobación concreta.

La regla del laboratorio es pequeña y comprobable:

```javascript
export function guardedRewrite(original,candidate,protectedTerms){
 const fold=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');
 const tokens=new Set(fold(candidate).match(/[\p{L}\p{N}]+/gu)??[]),missing=protectedTerms.filter(term=>!tokens.has(fold(term)));
 return {original,candidate,protectedTerms,missing,accepted:missing.length===0,text:missing.length?original:candidate};
}
```

El [archivo probado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/ranking.mjs) devuelve la decisión y el texto realmente utilizado. No conserva únicamente un booleano que después impida explicar qué propuesta se buscó.

## Un rechazo vuelve a la original

El control alterado de Q08 elimina «no» de la condición del checksum. La regla detecta ese token ausente y utiliza la consulta original. En Q18 rechaza una propuesta que pierde «versiones».

Ese **fallback** mantiene una baseline conocida cuando falla la validación declarada. No demuestra que la original vaya a recuperar una respuesta correcta: en Q18 la baseline sigue incompleta, con cobertura 0,8333.

También habría rechazos de reformulaciones válidas. Una negación equivalente expresada con «jamás» podría perder el literal «no». Si utilizásemos esa regla como requisito universal, confundiríamos conservación de tokens con conservación de significado.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-REWRITE.svg" alt="Una propuesta de reformulación se compara con términos protegidos. Si faltan tokens se utiliza la original; si no faltan se acepta, conservando original, propuesta y decisión para auditar intención y recuperación por separado." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Q13 conserva todos los tokens y cambia la pregunta

La original pregunta qué ocurre en un cache miss y si se almacena un error del origen. El control alterado dice «cache miss origen error: guardar siempre los errores».

Todos los términos protegidos aparecen. La regla lo acepta, aunque el control está etiquetado por el autor como una intención distinta. Es una aceptación incorrecta de esta regla: el requisito literal es insuficiente para validar la transformación.

El problema podría aparecer incluso con sinónimos y redacción muy natural. Una frase puede conservar entidades y negar su relación, cambiar «antes» por «después» o convertir una duda en una afirmación. Esas diferencias no se resuelven contando palabras presentes.

En un sistema más completo podríamos incorporar restricciones estructuradas, revisión de equivalencia y evaluación humana de muestras. Un segundo modelo también puede equivocarse; añadirlo requiere medir sus fallos, no asumir que aporta una comprobación definitiva.

## La cobertura de recuperación no detectó esa deriva

La consulta alterada de Q13 sigue recuperando toda la evidencia gold. Su cobertura es **uno**, igual que la original. La búsqueda encuentra el texto que responde al tema, aunque la reformulación haya dejado de expresar correctamente la petición.

Es una separación importante: **fidelidad de la transformación** y **evidencia recuperada** son criterios distintos. Evaluar únicamente la segunda podría aprobar una reescritura que cambia lo que después leería o respondería otra etapa.

El laboratorio guarda ambas cosas: la etiqueta de equivalencia del autor y las métricas de retrieval frente a los hechos originales. No cambia el gold para ajustarlo a la propuesta alterada.

## Los dieciséis controles muestran el alcance real de la regla

La comprobación acepta las ocho propuestas revisadas como equivalentes. De los ocho controles alterados, rechaza siete y acepta Q13. Son casos pequeños construidos por el autor, no tasas de calidad de una aplicación en producción.

<img src="/assets/interactive/retrieval-strategies/rewrite-acceptance.svg" alt="De ocho propuestas equivalentes la regla acepta ocho. De ocho controles con intención alterada también acepta uno, Q13, mostrando su limitación." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

En Q18, la propuesta equivalente hace explícitos el documento y las versiones distintas de la cita. Su búsqueda alcanza cobertura uno, frente a 0,8333 de la original. Es un caso favorable de una propuesta concreta, no una medida del rendimiento de un generador automático.

Las dos preguntas negativas siguen fuera de las medias de cobertura. Una reformulación puede mejorar la coincidencia de términos sin hacer que exista una respuesta en el corpus.

## Qué cambia si las propuestas las genera un LLM

Un modelo podría aprovechar el contexto conversacional y formular vocabulario útil. También podría añadir una entidad inexistente, borrar una condición o resolver una ambigüedad con demasiada confianza.

El trabajo de [Ma y colaboradores sobre query rewriting](https://aclanthology.org/2023.emnlp-main.322/) estudia una arquitectura que reescribe antes de recuperar y leer. Nuestro experimento no reproduce su entrenamiento ni sus resultados: aísla el contrato de aceptación y sus límites con propuestas fijas.

Para evaluar un generador guardaríamos entrada, contexto autorizado, prompt, versión, salida y decisión, además de los resultados de búsqueda. Mantendríamos los filtros estructurados fuera de la libertad de reescritura. La cantidad de tokens protegidos sería un control parcial, no una certificación de intención.

## Visor y ejercicio de revisión

En **Rewrite**, selecciona Q13 y el control con intención alterada. Lee original y propuesta antes de abrir la decisión. Después compara Q08, donde el token ausente sí provoca fallback.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Reformulaciones fijas, protección literal, fallback y control de intención alterada que supera la regla" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, escribe una propuesta que conserve las palabras protegidas y cambie una relación temporal. Explica por qué un test de presencia de términos no basta. Después diseña una etiqueta de fidelidad que una persona pueda revisar sin mirar primero si mejoró el retrieval.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) conserva las [dieciséis propuestas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/rewrite-cases.json), decisiones y rankings. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README. La [evaluación final](/posts/evaluar-retrievers-lexico-denso-hibrido-gold) reúne las señales sin confundir una consulta mejor formulada con una respuesta final correcta.
