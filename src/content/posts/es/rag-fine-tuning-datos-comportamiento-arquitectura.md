---
id: "RAG-VS-FINETUNING"
title: "RAG y fine-tuning: qué parte del sistema necesitas cambiar"
published: "2026-11-06T16:00:00Z"
locale: "es"
translationKey: "rag-retrieval-model-adaptation"
slug: "rag-fine-tuning-datos-comportamiento-arquitectura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-CONTEXT-DESIGN"]
description: "Fuentes consultables, instrucciones y parámetros aprendidos resuelven necesidades diferentes. Cerramos la arquitectura RAG separando revisiones y explicando cuándo evaluar fine-tuning."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "fine-tuning", "architecture", "evaluation"]
---

Cuando la ficha de caché de Alpha pasó de 300 a 450 segundos, publicamos otra generación del índice. Las búsquedas nuevas recuperaron otro texto sin que modificáramos un checkpoint del generador. Ese cambio de datos no entrenó al modelo.

Si el problema fuera que un generador incumple sistemáticamente el formato solicitado, actualizar esa ficha no resolvería por sí solo la causa. Necesitaríamos investigar otra parte del sistema: instrucciones, configuración de generación, validación o adaptación del modelo, entre otras posibilidades.

**RAG** organiza la obtención de evidencia para una solicitud. **Fine-tuning** adapta parámetros aprendidos mediante entrenamiento. Pueden convivir, y elegir una arquitectura empieza por identificar qué propiedad queremos cambiar y cómo comprobaríamos el resultado.

## RAG aporta información en runtime

Un sistema de **retrieval-augmented generation** recupera información externa para preparar la entrada del generador. Esa información puede proceder de documentos, una búsqueda léxica o vectorial, o una consulta a un servicio con datos estructurados.

En este laboratorio usamos búsqueda textual de PostgreSQL, permisos y documentos versionados. El objetivo no exigía una base vectorial para cada operación. La lectura por ID de una cita también consulta una fuente externa y necesita autorización.

La recuperación permite distinguir qué contenido utilizó una solicitud y aplicar controles sobre sus fuentes. Pero necesita una ingesta, una actualización de índice y un resolvedor que funcionen. Un documento antiguo en el índice puede seguir aportando un dato antiguo aunque el modelo reciba contexto.

El [trabajo original de RAG](https://arxiv.org/abs/2005.11401) combina memoria paramétrica y no paramétrica. Su arquitectura y sus resultados pertenecen a ese experimento. No son una promesa de calidad para cualquier sistema que añada unos documentos a un prompt.

## Fine-tuning adapta un modelo mediante ejemplos

El fine-tuning continúa el entrenamiento desde un modelo previamente aprendido. Puede buscar una mejora en una tarea, un dominio, un formato o un comportamiento. La [documentación de entrenamiento de Hugging Face](https://huggingface.co/docs/transformers/training) describe ese mecanismo general.

En **full fine-tuning** se optimizan todos los parámetros elegidos del modelo completo. En métodos **PEFT** se reduce el conjunto entrenable. **LoRA**, por ejemplo, introduce una actualización de rango bajo mientras conserva congelados los pesos base correspondientes, como explica su [artículo original](https://arxiv.org/abs/2106.09685).

Adaptar parámetros no indica automáticamente qué ha mejorado. El dataset, el objetivo de entrenamiento y la evaluación determinan qué comportamiento podemos defender con evidencia. Un descenso de loss de entrenamiento tampoco demuestra generalización a consultas nuevas.

La serie de [adaptación de modelos](/posts/full-fine-tuning-adaptar-pesos-sin-perder-baseline) y la entrega de [LoRA](/posts/lora-rango-bajo-inicializacion-merge) desarrollan esos mecanismos. Su laboratorio es una tarea sintética pequeña con PyTorch; no es una comparación de LLMs fine-tuned para este RAG. Tampoco trasladamos sus recuentos de parámetros a una promesa de memoria o latencia aquí.

## Datos, instrucciones y pesos tienen ciclos de cambio diferentes

Actualizar una fuente cambia los datos que podemos recuperar. Modificar el prompt cambia instrucciones o presentación del contexto. Entrenar modifica parámetros o produce un adaptador que habrá que cargar con una base compatible.

Esos ciclos pueden coincidir en un despliegue, pero conviene conservar sus identidades por separado. Si cambiamos todo a la vez y el resultado mejora o empeora, será difícil explicar qué intervención produjo la diferencia.

<img src="/assets/interactive/rag-architecture/architecture-interventions.svg" alt="Mapa conceptual de tres intervenciones: fuentes y permisos consultados en runtime, prompt y contexto preparados por solicitud, y fine-tuning que produce pesos o un adaptador. No representa un benchmark." width="360" height="600" loading="lazy" style="width:100%;height:auto" />

En este proyecto el analyzer y el esquema de recuperación están fijados. Si adaptásemos un encoder del retriever, necesitaríamos identificar también el nuevo perfil y comprobar sus representaciones e índice. El fine-tuning puede afectar a distintos modelos del pipeline; en esta comparación nos centramos en el generador.

## La pregunta del producto orienta la responsabilidad

| Necesidad | Parte que debe responder |
| --- | --- |
| Consultar una política que acaba de cambiar | Fuente accesible, revisión activa y recuperación coherente |
| Aplicar un permiso retirado | Autorización vigente y control de las copias reutilizadas |
| Explicar qué documento respalda una afirmación | Identidad de fuente, revisión, cita y validación de respaldo |
| Mejorar un comportamiento repetido del generador | Instrucciones y evaluación; adaptación como candidata si hay datos y una mejora comprobable |
| Reducir tiempo o coste por solicitud | Medición de recuperación, contexto, generación y operación antes de elegir una intervención |

La última fila no concede la victoria a ninguna técnica. RAG añade lecturas y preparación de contexto. El entrenamiento y mantenimiento de un modelo adaptado añaden otro trabajo, y su ejecución depende de la arquitectura final. Comparar costes requiere una carga y un alcance de medición definidos.

En nuestra caché, un hit evita leer otra vez los documentos, pero conserva las consultas de principal y estado. Ese detalle ya impide tratar «hit» como «no se consulta nada». Del mismo modo, contar menos parámetros entrenables no equivale a medir toda la memoria de entrenamiento.

## Mito: con RAG ya quedan resueltas las respuestas inventadas

**Es un mito.** Recuperar documentos y entregarlos al modelo no demuestra que la respuesta los utilice correctamente. Puede faltar evidencia, aparecer una fuente equivocada o producirse una salida que incumpla el contrato.

Tenemos un límite concreto en [el experimento de reranking y respuestas](/posts/evaluar-respuestas-reranking-grounding-citas): ninguna de sus 61 generaciones únicas cumplió el contrato. Se conservaron 58 salidas con JSON inválido y tres con estados incoherentes.

Las pruebas posteriores de permisos, índices y presupuesto de contexto verifican otras propiedades. No transforman esas salidas en respuestas aceptadas. Tampoco identifican cuál de los posibles cambios de modelo, prompt o generación resolvería el fallo.

## Mito: fine-tuning solo cambia estilo y no aprende hechos

**No es del todo cierto.** El entrenamiento puede cambiar información aprendida y asociaciones del modelo, además de comportamiento o estilo. Eso no lo convierte en un registro de fuentes con permisos comprobados por solicitud.

Si el contrato exige demostrar una revisión documental y aplicar una ACL que acaba de cambiar, necesitamos operaciones que comprueben esas condiciones. Que un modelo haya aprendido un dato no proporciona por sí solo esa verificación de acceso ni demuestra que haya olvidado una revisión anterior.

Un dataset para adaptar el generador puede enseñar ejemplos de cómo utilizar evidencia, citar o abstenerse. Después habría que evaluar casos nuevos y regresiones. No basta con incluir la palabra «citas» en los ejemplos para considerar demostrado el respaldo de todas las afirmaciones.

## Mito: hay que elegir entre RAG y fine-tuning

**Es una falsa exclusión.** Podemos recuperar datos actuales y utilizar un modelo adaptado para la tarea. De hecho, el trabajo original de RAG también describe entrenamiento de su sistema.

La combinación conserva las responsabilidades anteriores. Un modelo adaptado no elimina la autorización de fuentes. Un retriever correcto tampoco garantiza el comportamiento aprendido del generador. Necesitamos evaluar la combinación que realmente vamos a ejecutar.

Antes de introducir entrenamiento, conviene concretar qué error queremos corregir, qué baseline tenemos y qué ejemplos permitirían medirlo. Eso no convierte el prompting en una solución obligatoria o suficiente; da un punto de comparación al trabajo adicional.

<img src="/assets/visuals/rag-architecture/RAG-VS-FINETUNING.svg" alt="Fuentes autorizadas, contexto preparado y un modelo base o adaptado se combinan antes de validar la salida. El cierre prepara descriptores pero no ejecuta generación ni compara un nuevo fine-tuning." width="360" height="810" loading="lazy" style="width:100%;height:auto" />

## Un contrato conserva las versiones sin ejecutar el modelo

Para cerrar el proyecto didáctico, añadimos un descriptor de generación a las composiciones anteriores. Un contexto rechazado no produce ese descriptor:

```javascript
if (row.result.status !== 'ready') {
  return {status: 'not_prepared', reason: row.result.status, executed: false};
}
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/generation-contracts.mjs) conserva versiones de modelo, tokenizer, prompt, índice y acceso. También conserva los alias de evidencia, los IDs de entrada y la reserva de salida.

La revisión de tokenizer declarada por el perfil debe coincidir con la del contexto. Si se declara un adaptador, se comprueba la revisión base asociada. Son comprobaciones de consistencia de metadata; no prueban que las matrices de un artefacto sean compatibles ni que el modelo tenga calidad suficiente. Eso requiere cargar y evaluar los artefactos reales.

Los 60 contextos producen 34 descriptores `prepared_not_executed` y 26 `not_prepared`. No se envía ninguno a un generador. El único perfil de estos registros es el checkpoint baseline fijado, con `adapter: null`. Los perfiles alternativos de los tests son controles unitarios, no modelos entrenados que estemos comparando.

Esta separación también ayuda a definir cachés. La caché de retrieval puede seguir siendo válida tras cambiar el generador si sus fuentes, permisos y búsqueda no cambian. Una caché de respuestas necesitaría otras dimensiones, incluidas las versiones de modelo e instrucciones aplicables.

## Qué falta antes de defender una mejora del modelo

Una comparación necesitaría un modelo candidato realmente entrenado, datos y criterios fijados, y consultas reservadas para evaluar. Habría que observar formato, respaldo de afirmaciones, citas, abstención y las regresiones relevantes para la tarea.

También necesitamos separar cambios de entrada y cambios de pesos. Si un candidato recibe fuentes distintas, otra política de contexto y un prompt nuevo, la diferencia no puede atribuirse únicamente al fine-tuning.

La [evaluación de forgetting](/posts/forgetting-evaluar-tarea-anterior-despues-fine-tuning) recuerda otra pregunta: qué ha cambiado en capacidades que queríamos conservar. Su proxy sintético no audita por completo un LLM, pero muestra por qué evaluar solo la tarea nueva deja parte de la decisión sin observar.

Esta serie no ejecuta una comparación de calidad entre un RAG y un LLM fine-tuned sobre el mismo test. Tampoco mide precios, latencia o memoria de esa comparación. Conservamos esa ausencia de evidencia en lugar de rellenarla con una puntuación supuesta.

## Inspecciona la responsabilidad que cambiarías

Elige una composición y alterna entre fuentes, instrucciones y pesos. El inspector resalta los campos correspondientes del mismo registro: no modifica un modelo ni simula una mejora. Prueba también un caso que no produjo descriptor.

<iframe src="/assets/interactive/rag-architecture/architecture.html" title="Inspector de versiones de fuentes, prompt y modelo sin generación ni comparación de calidad simulada" width="100%" height="1800" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `node packages/rag-architecture/verify-generation-contracts.mjs` para comprobar los [descriptores derivados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/results/generation-contracts.json). El resto del laboratorio conserva las pruebas de aislamiento, conversaciones, recuperación, caché, actualización y contexto. Las instalaciones y pruebas se realizan con pnpm según su README.

Como ejercicio, escribe un criterio de aceptación para un comportamiento que querrías mejorar y otro para la frescura de una fuente. Identifica qué versión cambiarías en cada caso y qué datos dejarías fijos para poder interpretar la evaluación. Ese será el punto de partida de la siguiente serie, que comienza por [construir el gold dataset antes de comparar modelos](/posts/evaluar-rag-gold-dataset-splits-etiquetas).
