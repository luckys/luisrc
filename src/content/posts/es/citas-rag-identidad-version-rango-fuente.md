---
id: "RERANK-CITATIONS"
title: "Citas en RAG: volver al fragmento y a la revisión que realmente se usó"
published: "2026-11-05T13:00:00Z"
locale: "es"
translationKey: "rerank-citations"
slug: "citas-rag-identidad-version-rango-fuente"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-GROUNDING"]
description: "Alias, identidad, versiones, offsets y resolución de enlaces. Controles de fuente ausente, contexto no permitido, revisión alterada y cita válida sin apoyo."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

El enlace abría un documento real y, aun así, no justificaba la frase. En otro control, el documento era correcto pero la revisión del enlace estaba alterada. Los dos casos necesitan comprobaciones distintas.

Una **cita** permite identificar la evidencia concreta usada para sostener una afirmación. Un nombre de documento o una URL genérica puede servir para orientarse, pero pierde precisión si hay varias versiones o si el dato ocupa un fragmento específico.

Tras [revisar grounding](/posts/grounding-afirmaciones-evidencia-respuestas), construiremos el recorrido técnico desde el alias que emite el modelo hasta un rango de fuente visible. Después mantendremos separado ese éxito de resolución del apoyo semántico a la frase.

## Un alias corto necesita un registro completo detrás

El prompt utiliza S01 a S13 porque son identificadores breves para los chunks de este ensayo. El modelo no tiene que fabricar una URL ni escribir un hash largo para referirse a una fuente suministrada.

El sistema conserva un registro que relaciona cada alias con ID de chunk, documento, versión de bytes, representación canónica, offsets y texto. Ese registro forma parte de las entradas fijadas y no se cambia cuando una salida cita mal.

Los aliases no son identificadores globales. S08 de otro corpus podría ser otra fuente. Si almacenamos una respuesta para mostrarla después, necesitamos conservar también el registro o una identidad persistente que permita resolverla sin ambigüedad.

## Primero comprobamos que la referencia estaba permitida por el contexto

El modelo solo podía citar fuentes que recibió en el prompt. Una referencia puede existir en el corpus y no pertenecer a esa selección.

La función diferencia ambos fallos:

```javascript
const chunk=registry.find(c=>c.alias===alias);if(!chunk)return {valid:false,alias,reason:'unknown_alias'};
if(!selected.some(c=>c.id===chunk.id))return {valid:false,alias,reason:'outside_provided_context'};
```

El [módulo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/core.mjs) devuelve los campos versionados de una referencia válida. No convierte un alias desconocido en una búsqueda aproximada de una fuente que se le parezca.

Esta elegibilidad describe el contrato de citas, no un sistema de permisos de usuarios. Los documentos sintéticos del visor son públicos dentro del laboratorio. El aislamiento de acceso de una aplicación multi-tenant requiere otro diseño.

## El enlace conserva identidad, revisión y rango

El enlace del visor incluye alias, ID de chunk, documento, versión, representación, inicio y fin. Usamos el fragmento de la URL para que el visor pueda resolver esos campos localmente contra su registro guardado.

Los offsets son **UTF-16 del texto canónico**, con inicio incluido y final excluido. No son índices de tokens del modelo ni posiciones directas en el PDF original. El registro conserva además locators que permiten volver al origen de cada unidad.

El receptor comprueba que los campos coincidan con el chunk esperado. Si un usuario modifica una revisión o un offset, no lo interpreta como una petición de «buscar algo parecido».

<img src="/assets/visuals/reranking-grounding/RERANK-CITATIONS.svg" alt="El alias se valida contra el contexto, se resuelve a un chunk con versión y rango y se abre en un visor que comprueba identidad y resalta el texto. El apoyo de la afirmación se evalúa aparte." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## La resolución debe comprobar el texto que va a mostrar

Después de validar el enlace, resolvemos el rango en la representación conservada y exigimos que coincida con el texto del chunk. El visor resalta ese intervalo dentro del documento canónico.

Esta comprobación detecta una referencia que haya quedado ligada a otra representación o un dato de rango incompatible. No demuestra por sí sola que la normalización inicial del documento estuviera bien: esa preparación se auditó en la serie de ingesta.

El texto se presenta como contenido, sin ejecutar HTML procedente de una fuente o del modelo. Las revisiones y offsets completos quedan disponibles en detalles para que puedan inspeccionarse sin ocupar toda la lectura.

## Diez controles separan integridad y apoyo

El laboratorio incorpora **controles redactados**, identificados aparte de las salidas del generador. Tres apuntan al mismo fragmento válido S08, que contiene TTL inicial de 300 segundos.

El primero afirma 300 segundos y está etiquetado como apoyado. El segundo cambia el dato a 301 segundos; el enlace sigue siendo válido, pero la cifra contradice la fuente. El tercero habla de seis réplicas de Kubernetes, algo que ese fragmento no justifica.

<img src="/assets/interactive/reranking-grounding/citation-controls.svg" alt="De diez controles redactados, tres resuelven a una fuente válida y solo uno está etiquetado como apoyado. La resolución no toma la decisión semántica." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

Los otros controles prueban alias inexistente, fuente fuera del contexto, revisión alterada, rango distinto, representación incompatible, offset fraccionario e ID de chunk incorrecto. El resultado esperado y el motivo observado quedan guardados.

No presentamos esos diez ejemplos como una tasa de fiabilidad de producción. Son casos de prueba que hacen visibles las reglas y evitan que una regresión del resolvedor pase inadvertida.

## Una salida rechazada también puede servir como diagnóstico

La salida real de Q02 incluía S02, S07 y S11, todas suministradas al modelo. Sus tres enlaces resolvían, pero S11 no apoyaba el dato de retención. El objeto había sido rechazado además por su estado incompatible.

El visor permite abrir esas referencias como diagnóstico de una salida fallida. No las muestra como una respuesta aceptada ni reutiliza la revisión semántica para ignorar el fallo de formato.

Esta separación evita dos atajos: tratar toda referencia resoluble como evidencia suficiente, o perder una pista útil porque el resto del objeto era inválido. Podemos investigar una salida sin publicarla como válida.

## Una revisión obsoleta debe tener un comportamiento definido

Si el contenido cambia, tenemos que decidir si conservamos la revisión citada, mostramos una advertencia con acceso al histórico o invalidamos la respuesta almacenada. No deberíamos cambiar silenciosamente el texto detrás de la misma referencia.

En este laboratorio el registro es inmutable. Una revisión distinta se rechaza de forma explícita; no hay un servicio que redirija a la última versión. Ese límite mantiene el ejemplo verificable sin fingir que implementa un sistema completo de archivos históricos.

La [representación de cadenas de ECMAScript](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-string-type) sirve como referencia para interpretar UTF-16. Para los documentos del laboratorio, el resolvedor conserva el contrato de rangos ya probado en P112.

## Visor y ejercicio de referencia rota

En **Citas**, abre el control válido y después el de revisión alterada. El segundo llega al mismo archivo del visor, pero muestra una cita rechazada y no un fragmento supuestamente validado.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Citas versionadas con enlaces a fragmentos y controles de integridad y apoyo" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, modifica un offset sin cambiar el alias. Explica por qué el receptor debe comprobar la coherencia del conjunto y no solo que el número esté dentro del documento. Después escribe una afirmación falsa con un enlace correcto y señala qué verificación adicional necesita.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva [los diez controles](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/citation-controls.json), el registro y el resolvedor. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm. La siguiente entrega aborda [abstención e incertidumbre](/posts/no-answer-abstencion-incertidumbre-rag), donde no obtener una respuesta válida requiere un estado claro y una evaluación específica.
