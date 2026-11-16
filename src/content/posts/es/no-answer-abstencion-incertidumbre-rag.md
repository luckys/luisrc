---
id: "RERANK-NOANSWER"
title: "No-answer en RAG: abstenerse, fallar el contrato y expresar incertidumbre"
published: "2026-11-05T14:00:00Z"
locale: "es"
translationKey: "rerank-noanswer"
slug: "no-answer-abstencion-incertidumbre-rag"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-CITATIONS"]
description: "Por qué un rechazo técnico no es una abstención correcta y un logit no es confianza calibrada. Dos preguntas negativas, salidas reales y límites explícitos."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

Sin ningún fragmento de contexto, el generador empezó a hablar de una persona que usa un tanque de agua. La consulta era «telescopio lunar calibración». La ausencia de evidencia no había producido una abstención válida.

Un sistema RAG necesita poder indicar que no dispone de apoyo suficiente para responder. Esa posibilidad exige un estado, criterios y pruebas. No basta con pedir en el prompt que no invente ni con rechazar después cualquier texto que no podamos parsear.

Tras [resolver citas](/posts/citas-rag-identidad-version-rango-fuente), separaremos tres situaciones: abstención conforme al contrato, respuesta que necesita revisión y fallo técnico de formato. Después veremos por qué los scores del ranking no permiten sustituir esas decisiones por una cifra de confianza improvisada.

## No-answer describe una decisión sobre la respuesta

En el contrato del ensayo, el modelo debía emitir un estado concreto cuando el contexto no permitiera responder. Este es el **formato esperado**, no una salida exitosa observada:

```json
{"estado":"sin_respuesta","afirmaciones":[]}
```

La lista vacía importa. Si la salida dice que se abstiene y al mismo tiempo afirma un número o una condición, el lector podría recibir información que no debería haberse presentado como respuesta.

Una aplicación también podría admitir respuestas parciales, siempre que distinga qué parte puede sostener y qué parte desconoce. No hemos implementado esa modalidad como un estado adicional en este ensayo: sus reglas tendrían que declararse y evaluarse.

## La lista de candidatos no demuestra que exista una respuesta

Un buscador léxico puede devolver cero resultados cuando no encuentra coincidencias. Un retriever denso sigue teniendo vecinos ordenables aunque ninguno responda. La fusión puede heredar esos candidatos y el reranker puede darles un orden.

Ninguna de esas operaciones incorpora por sí sola una fuente que no existe. La pregunta Q19 pide el índice glucémico del pan y el corpus trata de restauración, caché e índices de búsqueda. Q20 pregunta por un telescopio lunar.

Los dos casos están etiquetados sin respuesta en este corpus sintético. Se conserva esa etiqueta al cambiar de retriever y de ordenación; no se transforma una coincidencia accidental en una respuesta gold.

## Q20 permite comparar contexto vacío y contexto ajeno

La primera etapa BM25 no encontró candidatos para Q20. Con y sin reranking, el generador recibió contexto vacío. Ambos escenarios comparten el mismo prompt y una única salida guardada.

El modelo produjo una referencia a un tanque de agua y repitió instrucciones hasta el límite de salida. No emitió el estado de abstención esperado. No podemos contar el vacío de contexto como prueba de que la generación se comportó correctamente.

Con RRF había candidatos ajenos a la pregunta. Una salida repitió «telescopio»; otra mezcló la consulta con 300 y 30 segundos. Esa cifra se había separado de su significado de TTL, sin apoyo para responder sobre un telescopio.

En Q19 otra salida inventó que el índice glucémico era 13. Estos fallos se conservan, aunque no superaran el formato. El rechazo posterior evita tratarlos como respuestas válidas del sistema, pero no los convierte en abstenciones acertadas del modelo.

## El rechazo técnico necesita su propio estado y contador

El evaluador solo cuenta abstención del modelo si el objeto cumple el contrato y su estado es `sin_respuesta`. Una salida con JSON roto, campos ausentes o afirmaciones incompatibles se clasifica como **rechazo técnico**.

Este criterio evita afirmar que el modelo supo reconocer su falta de información cuando en realidad no produjo una salida utilizable. También evita responder «no hay datos» a una pregunta cuya evidencia sí estaba presente pero falló la estructura.

<img src="/assets/visuals/reranking-grounding/RERANK-NOANSWER.svg" alt="Una salida inválida lleva a rechazo técnico. Solo una salida válida puede expresar abstención del modelo o una respuesta que después necesita comprobarse. La ausencia de candidatos no valida por sí sola la generación." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

Para las dos preguntas negativas hay cuatro escenarios por pregunta: BM25 y RRF, cada uno con y sin reranking. Los ocho fueron rechazos técnicos y ninguno fue una abstención conforme al contrato.

<img src="/assets/interactive/reranking-grounding/no-answer.svg" alt="Q19 y Q20 tienen cuatro escenarios rechazados técnicamente y cero abstenciones válidas cada una. Los prompts repetidos comparten generación, por lo que no son cuatro muestras independientes." width="360" height="400" loading="lazy" style="width:100%;height:auto" />

Son seis prompts únicos entre las negativas, no ocho generaciones independientes. La comparación sirve para localizar fallos de este sistema; no estima una tasa de seguridad o de abstención para otras aplicaciones.

## Un score de relevancia no es confianza en la respuesta final

El cross encoder devuelve un logit de relevancia para un par. El generador tiene que utilizar varios fragmentos, conservar condiciones y producir texto fiel. Son tareas distintas y sus errores pueden acumularse.

Aplicar sigmoide al logit lo sitúa entre cero y uno. Eso no basta para interpretar el resultado como probabilidad de que toda la respuesta sea correcta. Haría falta definir qué evento predecimos y evaluar sus estimaciones sobre ejemplos adecuados.

El trabajo de [Guo y colaboradores sobre calibración](https://proceedings.mlr.press/v70/guo17a.html) trata precisamente la relación entre confianza estimada y corrección observada. No valida nuestros scores ni ofrece un umbral universal para esta colección de preguntas.

En este laboratorio tampoco hemos entrenado una política de abstención sobre dos negativos. Elegir después un corte que los separe podría adaptarse a esos casos sin resolver preguntas nuevas.

## La insuficiencia puede estar en varias etapas

Puede faltar evidencia en el corpus. Puede existir y quedar fuera de los candidatos. Puede entrar al ranking y perderse por el presupuesto de contexto. También puede estar disponible y ser ignorada o alterada por el generador.

Registrar solo «no respondió» mezcla esos problemas. Conservamos candidatos, selección, prompt, salida, motivo del parser y diagnóstico editorial para poder seguir el recorrido.

En Q02, por ejemplo, había evidencia para los treinta días. La salida no se aceptó por mezclar abstención y afirmaciones. La solución de ese fallo no consiste en añadir documentos sobre retención que ya estaban presentes.

## Una respuesta parcial requiere una política explícita

Si una pregunta pide dos hechos y solo encontramos uno, podríamos ofrecer ese dato y explicar qué falta. Para hacerlo necesitaríamos que el contrato y la evaluación distingan respuesta parcial de respuesta completa.

También habría que revisar si la omisión cambia el sentido. Dar una operación sin la condición que la permite puede ser más engañoso que abstenerse de esa parte.

La política actual no presenta un texto rechazado como respuesta parcial. Guardar un diagnóstico de una frase correcta dentro de una salida fallida sirve para investigar, no para publicar automáticamente ese trozo bajo otra etiqueta.

## Visor y ejercicio de clasificación

En **Abstención**, abre Q20 con BM25 y comprueba que recibió cero chunks. Lee la salida original. Después compara Q19 y una pregunta con respuesta cuya estructura también falló en **Formato**.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Preguntas negativas, contexto suministrado, salidas originales y rechazo técnico separado de abstención" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, define ejemplos de corpus sin respuesta, fallo de recuperación y fallo de formato. Escribe qué estado debería mostrar una aplicación en cada uno sin afirmar una causa que no ha comprobado. Después fija un conjunto más amplio de preguntas nuevas antes de evaluar una política de no-answer.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva [la evaluación de los ochenta escenarios](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/results/evaluation.json). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm. La [evaluación final](/posts/evaluar-respuestas-reranking-grounding-citas) reúne estas distinciones sin convertir rechazos en respuestas correctas.
