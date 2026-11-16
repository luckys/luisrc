---
id: "P116"
title: "Evaluar un RAG: construir el gold antes de comparar modelos"
published: "2026-11-07T08:00:00Z"
locale: "es"
translationKey: "rag-evaluation-gold-dataset"
slug: "evaluar-rag-gold-dataset-splits-etiquetas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P082", "P093", "P113", "P115"]
description: "Cómo definir preguntas, hechos esperados, juicios de relevancia y splits para evaluar un RAG sin convertir el test en otra herramienta de ajuste."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "evaluation", "datasets", "retrieval", "testing"]
---

Cambias el modelo y la demostración parece mejor. Responde con más detalle, el texto resulta más natural y las citas tienen buen aspecto. Pero, al comparar las respuestas con los documentos, descubres que ha omitido un límite importante. La impresión de mejora no responde a la pregunta que necesitabas resolver.

Para detectar esa regresión hace falta algo anterior al modelo candidato: preguntas concretas, evidencia de referencia y criterios de evaluación. Si decidimos qué cuenta como correcto después de ver las respuestas, podemos acabar adaptando la prueba a lo que el sistema ya hace.

Esta serie empieza por construir ese material. Separaremos después las métricas de recuperación, la calidad de las respuestas y el coste de ejecutar el sistema. Son decisiones relacionadas, pero una puntuación de búsqueda no demuestra que el generador haya utilizado bien el contexto.

## Un gold dataset define qué esperamos encontrar

Un **gold dataset** es un conjunto de ejemplos con anotaciones de referencia para una tarea. En un RAG puede incluir preguntas, documentos relevantes, fragmentos de evidencia, puntos que debe cubrir una respuesta y casos donde el corpus no permite responder.

La palabra **gold** no convierte las etiquetas en una verdad infalible. Alguien ha interpretado la pregunta y ha decidido qué evidencia la responde. Esa decisión puede ser incompleta, ambigua o equivocada. Necesitamos conservarla de una forma que podamos revisar.

La [descripción de TREC del NIST](https://trec.nist.gov/overview.html) ilustra la separación entre colección, preguntas, resultados recuperados y juicios de relevancia. Nuestra colección es mucho más pequeña y sintética; no reproduce la escala ni el proceso de evaluación de TREC.

Para el proyecto didáctico utilizamos reglas ficticias de una plataforma documental. Por ejemplo, una fuente establece un máximo de 5000 filas por exportación y el uso de CSV con punto y coma. La pregunta «¿Cuántas filas admite una exportación y qué separador usa el CSV?» requiere esos dos datos.

Un resultado que solo mencione «exportación» puede estar relacionado con el tema sin aportar la respuesta. Una frase con el límite correcto pero sin el separador tampoco cubre toda la pregunta. El gold debe permitir distinguir esas situaciones.

## Corpus, preguntas y gold son artefactos diferentes

El **corpus** es la información que puede consultar el sistema. Las **queries** describen las solicitudes que evaluamos. El gold contiene las anotaciones con las que interpretaremos los resultados.

En el laboratorio se guardan por separado:

| Archivo | Responsabilidad |
| --- | --- |
| `corpus.json` | Documentos versionados y hechos con evidencia literal |
| `queries.json` | Preguntas, grupo temático y split |
| `gold.json` | Hechos requeridos, answerability y juicios por documento |
| `dataset-manifest.json` | Hashes de los tres archivos y límites de la colección |

Esta separación ayuda a evitar una fuga sencilla: pasar al generador los hechos esperados junto con la pregunta y presentar después su respuesta como una evaluación normal. El proceso de inferencia debe recibir únicamente la entrada permitida por el protocolo. El evaluador puede consultar el gold cuando calcula sus resultados.

El corpus completo sí puede contener documentos de los temas reservados para test. En una evaluación de retrieval, encontrar información en la colección es precisamente la tarea. Lo que reservamos para la evaluación final son las preguntas, sus juicios y su uso para tomar decisiones de ajuste. Un experimento con adaptación de modelos necesitaría definir además qué documentos y ejemplos entran en entrenamiento.

## La referencia debe explicar qué parte de la pregunta responde

Nuestro corpus contiene **16 documentos**, agrupados en ocho temas, y **32 hechos**. Cada hecho identifica un documento, una cita literal y su rango de caracteres. Las reglas son inventadas para el ejercicio; no describen políticas de un producto real.

Los rangos usan unidades **UTF-16**, la unidad de indexación de strings en JavaScript. Se conserva la revisión del documento porque un rango deja de identificar la misma evidencia si cambia el contenido. No basta con guardar el número de línea de un archivo que después se sobrescribe.

La pregunta Q007 requiere dos hechos de `exports-1`: el límite de filas y el separador. Su anotación incluye:

```json
{
  "queryId": "Q007",
  "answerability": "answerable",
  "requiredFactIds": ["exports-f1", "exports-f2"]
}
```

Es un fragmento del registro completo, que añade los juicios de todos los documentos. No hay una respuesta literaria obligatoria: se definen los puntos que deben quedar cubiertos. Así evitamos rechazar una paráfrasis correcta solo porque no coincide con una frase de referencia.

Esta anotación tampoco resuelve automáticamente la evaluación semántica de una salida libre. Más adelante habrá que comprobar si una afirmación expresa esos hechos y si sus citas la respaldan. Tener IDs de referencia facilita esa tarea, pero no la sustituye.

## Los qrels describen relevancia para una pregunta concreta

Los **qrels**, o relevance judgments, relacionan cada pregunta con los documentos y un grado de relevancia. En esta colección utilizamos una rúbrica pequeña:

- **Grado 0:** el documento no aporta ninguno de los hechos requeridos.
- **Grado 1:** aporta una parte de los hechos requeridos.
- **Grado 2:** aporta todos los hechos requeridos.

Los números y su significado pertenecen a esta rúbrica. No existe una escala universal que obligue a interpretar siempre 2 como «respuesta completa». Al explicar **nDCG** necesitaremos conservar esa definición y decidir qué ganancia asignamos a cada grado.

Q007 tiene un documento de grado 2 porque los dos hechos están juntos. Q008 pregunta por el separador y por la zona horaria de las fechas exportadas: necesita información de `exports-1` y `exports-2`. Cada uno recibe grado 1. Que ninguno tenga grado 2 no significa que la pregunta sea imposible; la evidencia completa está distribuida entre ambos.

En nuestro gold hay un juicio para cada pareja de pregunta y documento: 20 preguntas por 16 documentos, **320 juicios**. Se registran 296 de grado 0, 16 de grado 1 y ocho de grado 2. Son recuentos de etiquetas, no una medida de calidad de un retriever.

En una colección grande quizá solo se juzgue una parte de los documentos, por ejemplo mediante un pool de resultados. Allí, **unjudged** y «juzgado como irrelevante» son estados distintos. Nuestro validador exige cobertura exhaustiva porque la colección permite revisarla entera; no convierte silenciosamente una etiqueta ausente en un cero.

## Un caso sin respuesta se define respecto al corpus

Cuatro preguntas no pueden responderse con estas fuentes. Una solicita el algoritmo de cifrado de las copias de seguridad, pero los documentos solo especifican horario, conservación y restauración.

La etiqueta **unanswerable** significa «el corpus no ofrece la evidencia necesaria bajo este contrato». No afirma que la respuesta no exista en el mundo ni que ningún modelo la conozca. Si esperamos una respuesta basada en fuentes, un conocimiento externo plausible no satisface ese requisito.

Estos casos conservan un motivo explícito y ningún hecho requerido. Sus juicios son todos de grado 0. Eso nos obligará a tratar los denominadores con cuidado: si no hay documentos relevantes, el Recall de esa pregunta no se obtiene dividiendo entre cero ni regalando un 100 %.

Tampoco basta con que el sistema no devuelva texto para contar una abstención correcta. Un error técnico, un JSON inválido y una decisión válida de no responder son resultados diferentes. La evaluación de generación tendrá que separarlos.

## Separar dev y test requiere pensar en grupos

Si una pregunta está en **dev** y su paráfrasis casi idéntica en **test**, el reparto de IDs parece limpio, pero ambas pueden exigir exactamente la misma decisión que acabamos de ajustar.

Por eso asignamos grupos completos de tema a un único split. Copias de seguridad y caché se utilizan en dev. Reintentos, exportaciones, cargas, webhooks, auditoría y paginación quedan en test. Ningún grupo aparece en ambos.

El resultado es **cinco preguntas de dev**, cuatro con respuesta y una sin ella, y **quince de test**, doce con respuesta y tres sin ella.

<img src="/assets/interactive/rag-evaluation/split-counts.svg" alt="El dataset contiene cinco preguntas de dev y quince de test. En dev hay cuatro con respuesta y una sin ella; en test, doce con respuesta y tres sin ella. Son etiquetas, no resultados de modelos." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

Este reparto por temas también introduce una limitación: dev solo representa dos grupos. Un fallo en otro tema puede deberse a que la configuración no generaliza a esa distribución. No hay una proporción mágica que convierta veinte preguntas en una muestra representativa de usuarios reales.

Además, el corpus y el gold son públicos y los ha redactado la misma persona que prepara el laboratorio. **No es un test ciego** ni hay anotadores independientes o una medida de acuerdo entre ellos. La separación controla un procedimiento de ajuste; no elimina todos sus sesgos.

## Fijar los datos permite detectar cambios, no demostrar que son correctos

El manifiesto guarda un **SHA-256** de cada archivo de datos. El verificador contrasta sus bytes antes de validar referencias, splits y juicios. Si cambia un archivo, exige tratarlo como otra versión del dataset.

El validador comprueba, entre otras condiciones, que todos los documentos tengan un juicio por pregunta:

```javascript
const qrels = unique(label.qrels, 'documentId', 'judgement');
assert.deepEqual(
  [...qrels.keys()].sort(),
  [...documents.keys()].sort(),
  'exhaustive qrels'
);
```

El [módulo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/dataset.mjs) verifica también IDs únicos, hechos existentes, rangos literales y grupos que no cruzan splits. Los grados se contrastan con los hechos requeridos que hemos anotado.

Esas pruebas detectan inconsistencias estructurales. No pueden demostrar que la pregunta sea inequívoca o que hayamos identificado todas sus respuestas válidas. Un hash conserva incluso una etiqueta equivocada si esa era la versión que fijamos.

Si encontramos un error de anotación, lo correcto es documentarlo y crear otra versión, conservando el informe anterior y explicando qué comparación cambia. Editar el test después de ver una respuesta incómoda y mantener el mismo nombre de experimento impide saber qué se midió realmente.

## El protocolo se fija antes de la comparación final

Con dev podemos elegir configuraciones, registrar intentos y revisar los fallos. Antes de ejecutar test necesitamos fijar las versiones de datos, retriever, modelos, tokenizer, prompts, presupuesto de contexto, generación y evaluación.

También hay que declarar qué significa comparar **A/B**. Para comparar generadores, ambos deben recibir una entrada cuya construcción esté definida. Si cambiamos a la vez recuperación, contexto y modelo, estaremos comparando pipelines completos y tendremos que interpretar el resultado con ese alcance.

<img src="/assets/visuals/rag-evaluation/P116.svg" alt="Flujo de evaluación: definir el problema, versionar corpus y gold, separar temas, ajustar en dev, fijar protocolo y modelos y ejecutar test sin editar sus etiquetas. Esta entrega verifica el dataset; A/B sigue pendiente." width="360" height="760" loading="lazy" style="width:100%;height:auto" />

Esta primera entrega todavía no ejecuta esa comparación. Verifica la colección que utilizaremos para construirla. La serie anterior conserva además un resultado que no debemos borrar: [ninguna de sus 61 generaciones cumplió el contrato](/posts/evaluar-respuestas-reranking-grounding-citas). Un dataset nuevo no corrige retrospectivamente aquellas salidas.

El [trabajo de Ragas](https://arxiv.org/abs/2309.15217) ayuda a distinguir evaluación del contexto y evaluación de la generación. Sus evaluadores automáticos son otra decisión metodológica; aquí no estamos ejecutando Ragas ni tratando un juicio de un LLM como una anotación humana.

## Inspecciona la evidencia antes de calcular una media

Selecciona Q007 y después Q008. Observa por qué cambia el reparto de grados. Prueba Q018, donde falta la información sobre moneda, y comprueba que tener documentos de exportación no basta para responderla.

<iframe src="/assets/interactive/rag-evaluation/viewer.html" title="Inspector de preguntas, splits, hechos y juicios del gold sintético sin resultados de modelos" width="100%" height="1700" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor muestra datos guardados; no hace retrieval ni llama a un modelo. El laboratorio está en [rag-evaluation](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/rag-evaluation). Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `pnpm --filter @luisrc-examples/rag-evaluation test` y `node packages/rag-evaluation/verify.mjs` desde su raíz.

Las diez pruebas incluyen controles con un juicio ausente, una referencia inexistente, un rango desplazado, un grado alterado, un grupo movido de split y un gold cuyo hash ya no coincide. El verificador confirma los 16 documentos, 20 preguntas y 320 juicios de esta versión. No informa de un modelo ganador porque todavía no se ha evaluado ninguno.

Como ejercicio, revisa una pregunta que requiera dos hechos y escribe una respuesta que cubra solo uno. Señala qué documento debería recuperarse y qué punto seguiría faltando aunque la búsqueda lo encontrase. Esa diferencia nos permitirá explicar [Recall@k y Precision@k en la siguiente entrega](/posts/rag-recall-precision-evidencia-cutoff-k) sin confundir recuperación con respuesta completa.
