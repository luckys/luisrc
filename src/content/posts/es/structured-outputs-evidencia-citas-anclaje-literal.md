---
id: "PROMPT-EVIDENCE"
title: "Citas en respuestas de un LLM: comprobar el texto sin confundirlo con la verdad"
published: "2026-10-30T11:00:00Z"
locale: "es"
translationKey: "structured-extraction-evidence"
slug: "structured-outputs-evidencia-citas-anclaje-literal"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PROMPT-SCHEMA"]
description: "Cómo detectar citas y valores sin respaldo literal, y por qué encontrar una cadena en el documento no prueba el tipo de entidad ni la corrección de la extracción."
author: "Luis Ramírez Calle"
series: "Prompt engineering y structured outputs: del texto a los datos comprobables"
tags: ["llm", "grounding", "validation", "evaluation"]
---

El documento decía «Río Claro es un proyecto, no una empresa». Una respuesta que clasifique `Río Claro` como organización puede citar esa misma frase sin cambiar una letra. La cita existe; la clasificación contradice lo que dice.

Pedir evidencias ayuda a revisar una respuesta, pero su presencia no basta. Necesitamos concretar qué comprobamos: que el texto aparezca, que respalde una afirmación o que la afirmación sea verdadera. Son preguntas distintas y requieren evidencias distintas.

Después de [validar el JSON y su estructura](/posts/structured-outputs-json-schema-pydantic-validacion), añadiremos un control determinista de **anclaje literal**. Su utilidad está en rechazar algunas respuestas sin respaldo, manteniendo visibles los errores que ese control no puede detectar.

## Quote y text forman dos comprobaciones de inclusión

Cada entidad contiene `text`, el nombre literal, y `quote`, una cita del documento original. Exigimos dos relaciones: `quote` debe aparecer dentro del documento y `text` debe aparecer dentro de `quote`.

La primera impide aceptar una cita completamente inventada. La segunda impide acompañar un nombre inventado de cualquier frase real del documento. Si solo comprobáramos la cita, un modelo podría devolver `Falsa` con `quote:"Ana Ruiz trabaja."` y superar el control.

No elegimos la fuente usando un campo generado por el modelo. La aplicación conserva el documento que envió a extracción y contrasta la respuesta con ese mismo texto. Una cita que aparece en otro documento no sirve para justificar una entidad de este.

<img src="/assets/visuals/structured-extraction/PROMPT-EVIDENCE.svg" alt="El nombre debe aparecer en la cita y la cita en el documento. Esas inclusiones no prueban el tipo, la interpretación de una negación ni la ausencia de omisiones." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El control trabaja sobre datos ya validados

Esta función de `contract.py` recibe una instancia de `EntityExtraction`, creada después del parsing y la validación Pydantic, y el documento original:

```python
def evidence_errors(extraction, source):
    errors = []
    seen = set()
    for index, entity in enumerate(extraction.entities):
        if entity.quote not in source:
            errors.append({'index': index, 'code': 'quote_not_in_source'})
        if entity.text not in entity.quote:
            errors.append({'index': index, 'code': 'text_not_in_quote'})
        identity = (entity.type, entity.text)
        if identity in seen:
            errors.append({'index': index, 'code': 'duplicate_entity'})
        seen.add(identity)
    return errors
```

El operador `in` hace una búsqueda literal de substring. No llama a otro modelo, no compara significado ni modifica las cadenas. Una misma entidad puede acumular dos códigos si tanto su cita como su nombre incumplen las inclusiones.

También rechazamos duplicados por la pareja `(type, text)`. La tarea pide un nombre por tipo una sola vez. Si otro producto necesita una fila por mención, deberá cambiar esa política y probablemente incluir posiciones para distinguir apariciones.

No usamos únicamente `text` como identidad porque la tarea distingue tipos. El control de duplicados permite que el mismo string aparezca con tipos distintos; eso no demuestra que ambas clasificaciones sean correctas. La exactitud de tipo se evalúa después frente a las anotaciones esperadas.

## Una inclusión no identifica una aparición concreta

En la fuente `Marte y Mar.`, la cadena `Mar` aparece dos veces: dentro de `Marte`, en `[0, 3)`, y como palabra independiente, en `[8, 11)`. Si una respuesta propone `text:"Mar"` y `quote:"Mar"`, las dos comprobaciones de inclusión del contrato se cumplen. No sabemos cuál de las apariciones pretendía señalar, ni demuestra la inclusión que `Mar` tenga el tipo propuesto.

El [ejemplo ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/locate_evidence.py) enumera ambas coincidencias, incluso cuando hay solapamientos, usando offsets de puntos de código de Python. Es una herramienta de inspección independiente: no cambia el validador del experimento ni decide automáticamente cuál de las coincidencias respalda la extracción.

Si una aplicación necesita señalar una mención concreta, puede exigir un intervalo `[inicio, fin)` sobre una versión identificada del documento y comprobar que el fragmento coincide con la cita. Tendrá que definir la unidad de los offsets y qué ocurre si se normaliza o edita el texto. Eso resolvería parte de la ambigüedad de ubicación, pero seguiría sin demostrar que el tipo o la interpretación sean correctos.

Cuando hay errores, rechazamos la respuesta completa. No conservamos silenciosamente las entidades que sí pasaron. Sería posible diseñar aceptación parcial, pero necesitaría otro contrato: indicar qué se descartó, cómo se representa la extracción incompleta y cómo se calculan sus métricas.

## Las citas inventadas se pueden detectar sin interpretar el documento

El control C02 del laboratorio propone:

```json
{"entities":[{"type":"ORG","text":"Falsa","quote":"Falsa existe."}]}
```

La fuente es `Ana Ruiz trabaja.`. El JSON pasa la estructura, pero `Falsa existe.` no aparece en ella. El control de evidencia lo rechaza sin necesitar saber qué es una empresa.

En C03 se mantiene `text:"Falsa"` y se sustituye la cita por `Ana Ruiz trabaja.`. Ahora la cita sí existe, pero no contiene el nombre. Lo rechaza la segunda inclusión.

Son fixtures escritos para comprobar el validador, no respuestas generadas por el modelo. Separarlos evita presentar controles fabricados como si fueran una tasa de alucinación observada. Las respuestas reales se conservan en otro archivo, con su protocolo y sus hashes.

## Una cita real puede acompañar una categoría equivocada

El control C04 devuelve `Ana Ruiz` como `ORG` y usa la cita real `Ana Ruiz trabaja.`. Pasa ambas inclusiones. Su campo `type` también es uno de los valores permitidos por el schema.

El problema está en elegir la categoría, no en escribirla con un formato admitido. Una lista de categorías válidas no sabe cuál corresponde a cada nombre en una frase.

Esto también ocurrió en una salida real. Con few-shot, E04 devolvió `Alba` como `PER` y `Tomás` como `ORG` para `La empresa Alba contrató a Tomás.`. El anclaje aceptó ambos. La evaluación exacta registró dos falsos positivos y dos falsos negativos.

Otro error aparece en E03 de la variante de instrucciones: `Hoy Inés Vidal` pasa la búsqueda literal porque la frase empieza así. La entidad esperada es `Inés Vidal`. Encontrar la cadena no demuestra que los límites del nombre sean adecuados.

## Una negación necesita interpretación

En C05, `Río Claro` aparece dentro de `«Río Claro» es un proyecto, no una empresa.`. La cita respalda que el nombre está escrito. No respalda que sea una organización según la definición de nuestra tarea.

Podríamos añadir una regla para una frase exacta como «no una empresa». Esa regla cubriría algunos casos y abriría otros: «no una empresa cualquiera» tiene una lectura distinta; una cita podría hablar de la opinión de otra persona; el nombre podría tener varias apariciones con papeles diferentes.

Una regla especializada puede servir si el dominio la justifica y medimos sus errores. No convierte una búsqueda de palabras en una prueba general de significado. Para esta serie mantenemos el control literal acotado y mostramos sus fallos semánticos con etiquetas revisadas por el autor.

**Grounding** suele usarse para hablar de conectar una respuesta con información de referencia. Conviene describir el mecanismo concreto: aquí verificamos inclusión literal en una fuente conocida. No verificamos implicación semántica ni contrastamos la verdad del documento con el mundo.

## Una lista vacía supera el control sin demostrar que no hay entidades

Si `entities` está vacía, no hay citas que comprobar y el control no encuentra errores. C06 muestra esa respuesta para `Ana Ruiz trabaja.`. La estructura y el anclaje la aceptan, pero falta una persona.

La validación examina lo que llegó. Para detectar una omisión necesitamos saber qué debería haber llegado: mediante anotación, revisión humana u otro método de evaluación cuya calidad también habrá que justificar.

Por eso el laboratorio informa dos resultados separados. `accepted` indica que la respuesta pasó los controles implementados. **TP**, **FP** y **FN** indican cómo se compara con las entidades esperadas. Una aplicación que llame «correcta» a toda respuesta aceptada borraría esa diferencia.

## Unicode obliga a decidir qué significa literal

Una `é` puede representarse como un carácter precompuesto o como `e` seguida de un acento combinante. Las dos formas pueden verse iguales y tener secuencias de code points distintas.

El control C09 conserva una fuente con `Zoe\u0301` y propone `Zoé`. La búsqueda literal falla. No es evidencia de un nombre inventado; es una diferencia de representación que nuestra política estricta decide rechazar.

Normalizar a **NFC** podría hacer coincidir esas formas. También cambiaría la relación con los bytes y las posiciones de la fuente original. Si elegimos normalización, conviene conservar el original, documentar la transformación y resolver cómo se traducen las posiciones. Este laboratorio no normaliza ni cambia mayúsculas, acentos o espacios durante la validación.

La [documentación de Unicode sobre normalización](https://unicode.org/reports/tr15/) explica estas equivalencias. No debemos confundir equivalencia canónica con la eliminación de acentos o una comparación que ignore mayúsculas: serían políticas distintas.

## Recorrido interactivo: revisa la captura conservada

El visor permite comparar los ocho documentos entre variantes, examinar los 18 controles manuales y recalcular las métricas al seleccionar documentos. Es un **replay** de resultados guardados: no ejecuta inferencia ni Pydantic en el navegador. Revisa E04 en few-shot para ver una respuesta aceptada con dos tipos equivocados.

<iframe src="/assets/interactive/structured-extraction/explorer.html" title="Extracción: respuestas, controles y evaluación" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/structured-extraction/explorer.html) si quieres comparar datos con más espacio.

## Garantías y límites

El control detecta citas ausentes, nombres fuera de su cita y duplicados según la identidad definida. Puede ejecutarse de manera reproducible sin inferencia y con el documento exacto usado en la petición.

No demuestra que la categoría sea correcta, que la cita respalde la interpretación, que estén todas las entidades ni que el documento diga la verdad. Tampoco identifica por sí solo qué fragmentos del texto eran instrucciones hostiles. La aplicación debe conservar esos límites cuando presenta el resultado o decide usarlo.

## Ejercicio: consigue una respuesta aceptada que siga siendo incorrecta

Compara C02, C03, C04, C05 y C06 en `fixtures.json`. Los dos primeros deben rechazarse por razones comprobables mediante inclusión. Los otros tres pasan y siguen siendo incorrectos según la tarea.

Escribe para cada uno una frase que describa exactamente qué prueba el validador. Evita «la cita es válida» si con ello podrías estar sugiriendo que respalda el tipo. Después revisa E04 few-shot para comprobar que ese límite también aparece en una respuesta real.

## Código completo y pruebas

Si aún no tienes el monorepo, clónalo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Sigue su README para instalar con pnpm y preparar la imagen Docker fijada.

Los [18 controles manuales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/fixtures.json), las [respuestas reales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/results/generations.json) y el [contrato](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/contract.py) están separados en el monorepo de ejemplos.

```sh
pnpm --filter @luisrc-examples/structured-extraction test:container
pnpm --filter @luisrc-examples/structured-extraction verify
```

Ejecuta los comandos desde la raíz del monorepo con la imagen fijada ya disponible. La siguiente entrega estudia qué cambia cuando esos datos llegan como [argumentos de una propuesta de herramienta](/posts/tool-schemas-validacion-autorizacion-llm).

## Referencias

- [Unicode Standard Annex #15: normalización](https://unicode.org/reports/tr15/).
- [Protocolo: límites del anclaje y evaluación exacta](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/protocol.json).
