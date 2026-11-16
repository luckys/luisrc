---
id: "RERANK-GROUNDING"
title: "Grounding: una cita existente puede no sostener lo que afirma la respuesta"
published: "2026-11-05T12:00:00Z"
locale: "es"
translationKey: "rerank-grounding"
slug: "grounding-afirmaciones-evidencia-respuestas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-FORMAT"]
description: "Cómo revisar apoyo, contradicción y suficiencia por afirmación. Un diagnóstico real con tres referencias resolubles y una sin apoyo, separado de las respuestas rechazadas."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

La respuesta repetía tres veces que la retención era de treinta días, con una fuente diferente en cada afirmación. Las tres referencias existían y estaban dentro del contexto. Una de ellas hablaba de mantenimiento de índices y no justificaba ese dato.

**Grounding** significa relacionar lo que afirma la respuesta con la evidencia disponible. Una cita resoluble permite abrir texto; todavía tenemos que comprobar si ese texto sostiene la afirmación, con sus condiciones, cifras y alcance.

Continuamos la [validación de formato](/posts/validar-respuestas-llm-formato-contrato). En nuestro ensayo ninguna salida superó ese contrato. Los casos de esta entrega son **diagnósticos de salidas rechazadas**, no respuestas que hayamos aceptado después de reparar su estructura.

## El apoyo se revisa por afirmación, no por apariencia de la respuesta

Una respuesta puede mezclar una frase correcta con una segunda que inventa una condición. Evaluar solo si menciona un término esperado podría aprobar ambas como un conjunto.

En la revisión registramos el texto concreto de la afirmación, sus referencias, qué hechos de la pregunta cubre y qué pasajes del contexto permiten juzgarla. Una frase con varias condiciones solo se considera apoyada si la fuente sostiene su alcance completo.

Esto no convierte una anotación editorial en una prueba automática universal. En el laboratorio las etiquetas proceden de la revisión del asistente, sin adjudicación independiente entre varios evaluadores. Se conservan razones y citas para que puedan discutirse y corregirse antes de publicar.

## La evidencia tiene que ser la que recibió el generador

No basta con encontrar después un documento que haga verdadera la frase. Para evaluar grounding respecto al contexto, comprobamos qué fragmentos recibió ese prompt y cuáles citó la salida.

Una afirmación puede ser correcta por conocimiento externo y no estar apoyada por sus referencias. También puede aparecer en otro chunk del mismo documento que quedó fuera de la selección.

El contrato conserva los aliases seleccionados y los resuelve a rangos versionados. Eso permite distinguir una referencia inexistente, una fuente no proporcionada y una fuente proporcionada que habla de otra cosa.

<img src="/assets/visuals/reranking-grounding/RERANK-GROUNDING.svg" alt="Una afirmación se relaciona con sus referencias. Primero se comprueba identidad y contexto permitido; después se revisa si el fragmento apoya, contradice o no justifica todo lo afirmado." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Q02 permite ver el fallo sin inventar un ejemplo

La salida real de Q02 con BM25 sin reranking incluía tres afirmaciones sobre treinta días. Sus referencias eran S02, S07 y S11. El estado global del objeto era incompatible con sus afirmaciones y provocó el rechazo técnico.

Para investigar el contenido, revisamos cada referencia. **S02** contiene «La retención de las copias es de treinta días». **S07** contiene «La retención es de treinta días», dentro de las instrucciones de copias. Ambas apoyan el dato.

**S11** corresponde al principio del documento HTML sobre el índice. Identifica analizador, corpus y reconstrucción; no aporta esa retención. El hecho de que el dato sea correcto en otra fuente no convierte S11 en una justificación válida.

<img src="/assets/interactive/reranking-grounding/grounding-example.svg" alt="En el diagnóstico de Q02 hay tres referencias resolubles, pero solo dos sostienen el dato de retención según la revisión editorial. La salida sigue rechazada por formato." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

Estos tres casos no estiman una tasa de precisión del sistema. Son afirmaciones repetidas de una salida fallida, seleccionadas como diagnóstico explícito. No se suman a la tabla de respuestas aceptadas.

## Apoyo, contradicción y ausencia de apoyo requieren motivos distintos

Una fuente puede sostener una afirmación. También puede decir algo incompatible o no aportar información suficiente para decidirla. Confundir los dos últimos casos dificulta explicar qué ocurrió.

En otra salida de Q11, el modelo indicó correctamente TTL de 300 segundos, pero describió la clave como una copia, una fecha y un resultado. El contexto decía que la clave incluía el idioma. La respuesta había mezclado elementos de temas distintos. Que la fuente diga que la clave incluye el idioma no demuestra, por sí solo, que excluya cualquier otro campo. Por eso los campos añadidos se etiquetan como **no justificados**, no como una contradicción lógica demostrada por esa frase. La [corrección editorial](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/review-corrections.json) conserva la etiqueta original y explica el cambio, sin alterar resultados operativos.

En Q19 inventó que el índice glucémico del pan era 13. El corpus no contenía esa información. No había una referencia que permitiera justificarlo, y la salida tampoco cumplía el contrato.

Una frase desconocida no se vuelve falsa automáticamente por carecer de apoyo en este corpus. La conclusión de grounding es más limitada: no podemos presentarla como sustentada por esas fuentes. Cuando la fuente contradice una cifra o una condición concreta, sí debemos registrar esa incompatibilidad.

## Una frase correcta no rescata todo el texto

En Q06 apareció una negación correcta sobre una escritura posterior al snapshot, seguida de afirmaciones repetitivas no apoyadas sobre el informe. El primer acierto no basta para declarar grounded la salida completa.

Algo parecido ocurre con una respuesta que omite una condición. «Se puede cambiar la referencia» no conserva necesariamente «después de comprobar los documentos esperados». Esa condición puede determinar si una operación es correcta.

La rúbrica pide revisar la afirmación completa y mantener separados los hechos de la pregunta. Una respuesta puede ser parcial, irrelevante, contradictoria o correcta pero mal citada. Esas etiquetas ayudan más que un único aprobado basado en palabras compartidas.

## Qué puede comprobar el programa y qué queda como etiqueta editorial

El programa comprueba que el extracto anotado aparece en la salida original, que el pasaje base está en el contexto y que sus referencias resuelven a la versión correcta. También comprueba las métricas estructurales sin repetir inferencia.

Este fragmento del [evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/evaluate.mjs) comprueba la existencia de extractos y bases de revisión:

```javascript
assert.ok(output.raw.includes(claim.text));for(const basis of claim.basisQuotes){assert.ok(prompt.selectedAliases.includes(basis.alias));assert.ok(inputs.registry.find(c=>c.alias===basis.alias).text.includes(basis.quote));}
```

No decide de forma general si cualquier frase implica otra. Las etiquetas semánticas del laboratorio están visibles en [annotations.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/annotations.json), con motivo y pasajes concretos.

Un sistema podría utilizar otro modelo para asistir esa revisión, reglas de dominio o revisión humana de muestras. Cada alternativa introduce errores propios y necesita evaluación. Un segundo modelo que diga «apoyado» no sustituye una referencia inspeccionable ni una rúbrica clara.

## La fuente también puede estar equivocada o desactualizada

Grounding mide relación con evidencia, no verdad universal. Una respuesta puede reflejar fielmente una fuente obsoleta. La trazabilidad ayuda a localizar el problema y a identificar qué revisión se utilizó.

Por eso conservamos identidad, versión y rango. Si cambia el documento, la misma secuencia de palabras o el mismo número de párrafo no garantiza que la cita siga describiendo la revisión que vimos.

En este laboratorio las fuentes son sintéticas y conocidas. Esa propiedad facilita discutir apoyo y contradicción sin atribuir al ensayo una garantía sobre documentos reales o sobre cualquier política de actualización.

## Visor: compara el extracto, la referencia y su texto

En **Grounding**, selecciona las tres afirmaciones de Q02. Abre S02 y S11 y comprueba la diferencia. El visor avisa de que son diagnósticos de una salida rechazada y distingue las citas de la salida del texto utilizado para revisarla.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Diagnósticos de apoyo y contradicción con referencias a fragmentos reales" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, toma una afirmación con una negación o una condición temporal. Escribe qué parte exacta de la fuente la sostiene. Después cambia una cifra o elimina la condición y explica qué etiqueta y motivo cambiarían.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva todas las salidas y sus notas, no solo los diagnósticos de esta página. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README. La siguiente entrega explica [cómo resolver las citas](/posts/citas-rag-identidad-version-rango-fuente) para que esa discusión siempre pueda volver al fragmento utilizado.
