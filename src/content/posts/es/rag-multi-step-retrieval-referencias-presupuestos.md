---
id: "RAG-MULTISTEP"
title: "Multi-step retrieval: cuándo seguir otra referencia y cuándo dejar de buscar"
published: "2026-11-06T12:00:00Z"
locale: "es"
translationKey: "rag-bounded-multistep"
slug: "rag-multi-step-retrieval-referencias-presupuestos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-CONVERSATION"]
description: "Un workflow de recuperación en varios pasos con referencias autorizadas, detección de ciclos y presupuestos de llamadas y fuentes. Medimos 44 recorridos reales en PostgreSQL."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "retrieval", "workflows", "postgresql"]
---

El buscador encuentra un manual de recuperación. El manual no describe cómo restaurar: remite a otra ficha donde está el procedimiento. Si detenemos la búsqueda en ese primer documento, tenemos una referencia pertinente, pero todavía no la información que necesitamos.

**Multi-step retrieval** consiste en recuperar información mediante varias operaciones relacionadas. Lo obtenido en una puede determinar qué consultar después: seguir una referencia, identificar una entidad o completar una parte que falta. Su utilidad depende de que el siguiente paso aporte evidencia; repetir búsquedas sin un motivo también consume recursos.

Después de [reautorizar las referencias de una conversación](/posts/rag-conversaciones-historial-referencias-permisos), vamos a construir un recorrido acotado sobre el mismo corpus. Tendrá búsquedas y lecturas reales en PostgreSQL, sin delegar las decisiones a un LLM.

## Varias consultas no siempre significan varias etapas

En [multi-query retrieval](/posts/multi-query-retrieval-parafrasis-fusion) buscábamos varias formulaciones de una consulta y combinábamos sus listas. Esas formulaciones podían prepararse sin esperar a leer el resultado de otra.

Aquí hay una dependencia: primero recuperamos el manual y después seguimos la referencia que ese documento permite incorporar al recorrido. La segunda lectura tiene sentido por lo que ocurrió en la primera.

También podemos combinar ambos mecanismos. Un paso podría lanzar varias búsquedas y fusionarlas antes de decidir si hace falta otro. En ese diseño habría que contar todas las llamadas, no solo las etapas dibujadas. Un cuadro llamado «buscar» puede esconder varias operaciones costosas.

Un **workflow** programado es suficiente para este laboratorio. No necesitamos un agente que improvise herramientas o un modelo que genere un plan abierto. La relación entre documentos y los requisitos del recorrido están escritos de antemano para que podamos comprobar cada decisión.

## La tarea necesita una condición de finalización observable

La tarea controlada exige disponer de una ficha con una determinada clave de documento, por ejemplo `restoration`. El manual tiene clave `manual`; aunque su texto mencione la restauración, no satisface ese requisito del contrato.

Cuando recuperamos un documento cuya clave es `restoration`, el workflow puede declarar `requirements_met`. Eso significa que encontró el tipo de fuente exigido. No demuestra que haya respondido correctamente una pregunta libre ni que todas las afirmaciones de una respuesta estén respaldadas.

Las claves requeridas forman parte de la entrada tipada del ensayo. El gold se guarda aparte como IDs relevantes autorizados para evaluar el resultado. El workflow no consulta esos IDs para decidir qué referencia debe seguir.

En una aplicación real, traducir una pregunta a esos requisitos sería otra decisión: una interfaz estructurada, reglas del producto, un planificador o un modelo. Cada opción introduce errores diferentes. Aquí aislamos el recorrido para no atribuirle una comprensión del lenguaje que no hemos probado.

<img src="/assets/visuals/rag-architecture/RAG-MULTISTEP.svg" alt="Una tarea tipada inicia una búsqueda autorizada; si faltan fuentes, añade referencias nuevas, comprueba presupuestos y lee el siguiente ID bajo RLS hasta cumplir requisitos o registrar una parada." width="360" height="820" loading="lazy" style="width:100%;height:auto" />

## Cómo avanza el recorrido del laboratorio

La búsqueda inicial usa el término controlado `manual` y la misma configuración de **full text search** de las entregas anteriores. El documento encontrado permite añadir una referencia a la ficha de restauración de su organización.

Las referencias están en un grafo redactado antes del ensayo. Para el caso correcto, coincide con la relación descrita por el manual. También escribimos controles deliberados: una referencia circular, otra inexistente y otras que apuntan fuera del ámbito permitido. No son enlaces descubiertos por un parser ni propuestas generadas por un LLM.

Solo expandimos las referencias de documentos que la lectura autorizada haya devuelto. La siguiente lectura se hace por ID, con la identidad efectiva de la solicitud y bajo **RLS**. Un enlace no concede permisos sobre su destino.

La [política de PostgreSQL](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) se aplica también a esa lectura directa. En los controles de referencia ajena, la consulta devuelve cero filas. El workflow gasta una llamada, pero no añade texto de otro tenant.

## Los presupuestos cuentan operaciones concretas

Contamos una búsqueda SQL como una llamada de fuentes y una lectura por ID como otra. Cargar el principal y comprobar la identidad también consulta PostgreSQL, pero esas operaciones se registran fuera de este presupuesto de fuentes.

```text
llamadas de fuentes = búsquedas + lecturas por ID
llamadas de fuentes <= maxCalls
documentos conservados <= maxSources
referencias únicas encoladas <= maxQueuedReferences
```

El tercer límite cuenta las referencias únicas añadidas durante el recorrido, no solo las que queden pendientes en un instante. Así evitamos que retirar elementos de la cola permita añadir indefinidamente otros distintos.

Antes de una nueva lectura, el código comprueba los presupuestos:

```javascript
if (saturated) return finish('frontier_budget');
if (!frontier.length) return finish('no_progress');
if (calls >= maxCalls) return finish('call_budget');
if (documents.size >= maxSources) return finish('source_budget');
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/multistep.mjs) valida también los valores de configuración y el límite solicitado al buscador. La búsqueda inicial cuenta dentro de `maxCalls`: con presupuesto cero no se inicia una lectura de fuentes.

Estos presupuestos no equivalen a un deadline total. Una llamada puede tardar mucho o devolver un texto grande. Un producto necesitaría además límites de duración, tamaño de respuesta y, si usa modelos, tokens y generación. Este ensayo no mide esos costes ni latencias.

## Un ciclo no necesita consumir todas las llamadas

Si el manual apunta a sí mismo, volver a leerlo no aporta una fuente nueva. El workflow conserva los IDs ya intentados y descarta la referencia repetida. La traza registra `reference-skipped` con motivo `already_seen`.

En los cuatro casos circulares del ensayo se realiza una sola búsqueda y la parada es `no_progress`. No esperamos a gastar cuatro llamadas para descubrir que seguimos en el mismo lugar.

El mismo principio se aplica a una referencia inexistente que aparezca varias veces: haberla intentado ya evita repetir esa lectura dentro del recorrido. Esto no implica que un error temporal de transporte deba tratarse siempre como inexistencia. Aquí las lecturas terminan correctamente con una fila o con cero; los reintentos de errores necesitan otra política.

Si el grafo viviera en PostgreSQL, una **recursive CTE** podría recorrer relaciones. La [documentación sobre consultas recursivas](https://www.postgresql.org/docs/17/queries-with.html#QUERIES-WITH-CYCLE) explica la detección de ciclos. Ese mecanismo no sustituiría los límites y permisos de la aplicación. Nuestro ensayo usa una cola en JavaScript y no ejecuta esa alternativa SQL.

## El orden de las referencias también puede agotar el presupuesto

Un control coloca primero una referencia ajena y después la ficha correcta de la propia organización. El presupuesto permite dos llamadas de fuentes en total.

La primera encuentra el manual. La segunda intenta leer la referencia ajena y recibe cero filas. La ficha correcta sigue en la cola, pero ya no quedan llamadas. El workflow termina con `call_budget` y conserva únicamente el manual.

No hubo exposición de datos. Sí hubo un recorrido que no consiguió la fuente requerida. Separar ambas propiedades permite diagnosticar el fallo sin presentar «no filtró datos» como sinónimo de «resolvió la tarea».

Podríamos mejorar la selección de referencias con metadata confiable, prioridades o una estrategia diferente. Cambiarla después de ver estos resultados sería un experimento nuevo. Conservamos el control para mostrar cómo el orden afecta a un presupuesto limitado.

## Una segunda lectura ayuda en un caso y sobra en otro

Con presupuesto de una llamada, el caso `one-step` recupera el manual y deja sin recuperar la ficha de restauración. Su cobertura del ID autorizado requerido es cero.

En `follow-reference`, el mismo arranque permite una segunda lectura: recupera la ficha y alcanza cobertura uno. Ocurre en las cuatro identidades probadas, porque esa fuente es visible tanto para lectores como para gestores de cada organización.

El caso `direct-sufficient` busca `retencion`. La primera fuente ya tiene la clave exigida y el workflow termina tras una llamada, aunque pudiera realizar tres. Seguir buscando no es una obligación por haber elegido una arquitectura de varios pasos.

Los lectores tampoco pueden convertir una referencia restringida en una fuente disponible. Cuando la tarea pide la ficha de rotación, sus lecturas devuelven cero filas. Para esas identidades el gold autorizado de ese objetivo está vacío y la cobertura se guarda como `null`.

## Qué muestran los 44 recorridos

Ejecutamos once escenarios para cada una de las cuatro identidades, con **60 llamadas reales de fuentes** en total. Las consultas de configuración del contenedor, identidad y principal no están incluidas en esa cifra.

<img src="/assets/interactive/rag-architecture/multistep-stops.svg" alt="De los 44 recorridos, diez cumplen los requisitos tipados, doce terminan por límite de llamadas, cuatro por límite de fuentes, catorce por falta de referencias nuevas y cuatro sin resultados iniciales." width="360" height="470" loading="lazy" style="width:100%;height:auto" />

Los motivos de parada reflejan la mezcla de controles elegida antes de ejecutar. No son una estimación de la frecuencia de esos fallos en producción. El límite de referencias se prueba de forma unitaria; ninguno de los 44 recorridos de PostgreSQL lo alcanza.

Cada recorrido conserva consultas, parámetros, filas, fuentes acumuladas y traza. El [verificador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/verify-multistep.mjs) reproduce las decisiones usando las lecturas guardadas y comprueba sus hashes, el ámbito y los presupuestos. No vuelve a consultar la base ni selecciona una ejecución más favorable.

## Reproduce una lectura y explica por qué continuaría

Elige «Seguir la referencia» de `alpha_reader`. Lleva el deslizador a una llamada y comprueba qué documento falta. Avanza a dos y observa la fuente adicional. Compara después «Llamada gastada en referencia ajena» con el mismo rol.

<iframe src="/assets/interactive/rag-architecture/multistep.html" title="Recorridos guardados de recuperación en varios pasos con reproducción de llamadas, fuentes y motivos de parada" width="100%" height="1650" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor reproduce datos sintéticos públicos. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `node packages/rag-architecture/verify-multistep.mjs` para comprobar la [captura completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/results/multistep.json). Las pruebas se ejecutan con `pnpm --filter @luisrc-examples/rag-architecture test`.

Como ejercicio, propone una prioridad para referencias que evite gastar primero una llamada en un destino ajeno. Especifica qué metadata necesitas y quién puede asignarla. Después diseña una copia versionada del ensayo que incluya referencias sin esa metadata: decidir por el prefijo de un ID no equivale a demostrar autorización sobre el documento.

La siguiente entrega estudia [cuándo se puede reutilizar un resultado de búsqueda en caché](/posts/rag-cache-ambito-permisos-revisiones-ttl), conservando el ámbito y las revisiones que lo hicieron válido.
