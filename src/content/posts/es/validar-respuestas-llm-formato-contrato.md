---
id: "RERANK-FORMAT"
title: "Validar una respuesta de LLM: JSON válido todavía puede incumplir el contrato"
published: "2026-11-05T11:00:00Z"
locale: "es"
translationKey: "rerank-format"
slug: "validar-respuestas-llm-formato-contrato"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-EVIDENCE"]
description: "Las 61 salidas reales del ensayo fallaron el contrato: 58 no eran JSON y tres mezclaban estado y afirmaciones. Parsing, validación y rechazo técnico sin reparar resultados."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

El contexto contenía la respuesta y el modelo generó texto, pero ninguna de las 61 salidas únicas pudo aceptarse bajo el contrato que habíamos fijado. Mejorar el ranking no había resuelto el comportamiento del generador.

Una respuesta estructurada necesita algo más que parecerse a JSON. El sistema debe comprobar sintaxis, campos, estados y reglas entre ellos antes de tratarla como una respuesta consumible. Después seguirá faltando evaluar su significado y sus citas.

Introducimos esta entrega tras [seleccionar evidencia](/posts/seleccionar-evidencia-contexto-presupuesto-tokens) porque el fallo observado merece una explicación propia. No lo ocultaremos dentro de una media de retrieval ni repararemos las salidas para presentar un resultado mejor.

## El contrato se fija antes de mirar qué respondió el modelo

El prompt pedía español y un objeto con dos claves: `estado` y `afirmaciones`. El estado `respuesta` admitía entre una y tres afirmaciones, cada una con texto y referencias a las fuentes suministradas.

El estado `sin_respuesta` exigía una lista vacía. Esa regla evita que el sistema diga que se abstiene mientras introduce datos que el lector podría interpretar como una respuesta.

Este es el **formato esperado**, no una salida exitosa observada:

```json
{"estado":"sin_respuesta","afirmaciones":[]}
```

El parser también aceptaba un único bloque Markdown de JSON que rodease exactamente el objeto. Esa alternativa estaba declarada antes de generar. No buscaba un objeto dentro de una respuesta más larga ni reparaba un documento truncado.

## Sintaxis, esquema y coherencia de estado son controles distintos

`JSON.parse` comprueba si el texto representa JSON. No sabe que nuestro objeto necesita determinados campos ni que dos combinaciones de valores pueden contradecirse.

Después de parsear, validamos nombres de claves, tipos y estados permitidos. Una respuesta con una clave adicional no contemplada o una lista donde esperamos texto falla el esquema. Las reglas entre estado y afirmaciones se comprueban aparte.

Este control del [parser](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/core.mjs) rechaza un estado incompatible con su lista:

```javascript
if(value.estado==='sin_respuesta'&&value.afirmaciones.length!==0||value.estado==='respuesta'&&(value.afirmaciones.length<1||value.afirmaciones.length>3))return {ok:false,reason:'invalid_state_claims',envelope};
```

La función devuelve un motivo, no una respuesta parcialmente aceptada. Conservar esa diferencia permite medir dónde falló el contrato y decidir qué mejorar en otro experimento.

<img src="/assets/visuals/reranking-grounding/RERANK-FORMAT.svg" alt="La salida original pasa por parsing, validación de esquema y coherencia de estado. Un fallo toma la rama de rechazo técnico; superar esos controles todavía exige revisar citas y apoyo de afirmaciones." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Tres salidas eran JSON y aun así no podían aceptarse

En Q02, el modelo produjo este objeto completo:

```json
{"estado":"sin_respuesta","afirmaciones":[{"texto":"La retención de las copias de seguridad es de treinta días.","citas":["S02"]},{"texto":"La retención de las copias de seguridad es de treinta días.","citas":["S07"]},{"texto":"La retención de las copias de seguridad es de treinta días.","citas":["S11"]}]}
```

El texto se puede parsear. Sin embargo, `sin_respuesta` viene acompañado de tres afirmaciones. Cambiar ese estado a `respuesta` después de ver el contenido modificaría la salida del modelo y el criterio que habíamos acordado evaluar.

Además hay otro problema: S11 existe, pero no apoya el dato de retención. Aunque reparásemos el estado, seguiríamos necesitando comprobar el significado de sus citas. Formato y grounding no se sustituyen entre sí.

## El fallo completo conserva sus denominadores

Las ochenta combinaciones de pregunta, retriever y reranking producían **61 prompts distintos**. Los prompts idénticos compartían una inferencia guardada; no son ochenta generaciones independientes.

De las 61 salidas, **58 no eran un único JSON válido** y **tres incumplían la relación entre estado y afirmaciones**. Ninguna superó el contrato. En 23 se alcanzó el límite de 160 tokens de salida.

<img src="/assets/interactive/reranking-grounding/format-failures.svg" alt="58 salidas únicas fallan JSON y tres fallan coherencia del estado. Ninguna se acepta; 23 alcanzaron el límite de tokens." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

El límite no explica todo el resultado: muchas respuestas breves repitieron la pregunta o devolvieron texto ajeno. Otras copiaron instrucciones y acumularon objetos. No conocemos una causa única a partir de esos síntomas.

Usamos una conversión fijada de **Qwen2.5-0.5B-Instruct**, q8 y CPU, con plantilla de chat y generación greedy. La [documentación del modelo](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) describe el uso de esa plantilla. Registrar la configuración permite investigar el fallo; no convierte esta captura en una evaluación de todos los modelos Qwen o de cualquier forma de generar JSON.

## Un rechazo técnico no significa que falte conocimiento

Hay preguntas cuya evidencia estaba presente y cuya salida se rechazó. El sistema no debe traducir ese fallo a «no existe información», porque estaría afirmando algo que la validación de formato no ha demostrado.

Tampoco debería publicar el texto rechazado bajo una apariencia de respuesta validada. Podemos conservarlo para auditoría y mostrar un estado técnico claro al consumidor, sin atribuirle una certeza semántica.

En las preguntas negativas, un rechazo tampoco cuenta como abstención correcta. El modelo tenía que emitir el estado previsto, con lista vacía. No lo hizo. La política que bloquea una salida inválida y la capacidad del modelo para abstenerse son observaciones diferentes.

## Reparar o reintentar requiere otro contrato

Una aplicación puede incorporar un segundo intento, validación guiada o mecanismos de generación restringida. Tendría que declarar qué errores trata, cuántos intentos admite, qué cambia y qué trabajo añade.

Si reparamos un objeto, necesitamos conservar original, transformación y resultado, y comprobar que la reparación no cambió el contenido. Extraer el primer objeto de una salida con varios puede eliminar contradicciones o elegir arbitrariamente qué texto conservar.

Este ensayo no implementó esas políticas ni las añadió después del fracaso. Un siguiente experimento podría evaluarlas con criterios nuevos fijados antes de generar, conservando este resultado como baseline fallida.

## La validación estructural no es una prueba de verdad

Un modelo puede producir un objeto perfectamente válido y afirmar que el TTL son 301 segundos cuando la fuente dice 300. También puede citar una fuente existente que habla de otro tema.

Por eso una respuesta aceptada por el parser todavía necesitaría revisión de referencias y apoyo de cada afirmación. En esta captura no hubo respuestas estructuradas aceptadas: las inspecciones semánticas posteriores son diagnósticos de salidas rechazadas, identificados como tales.

Esa separación evita una evaluación engañosa donde solo se examina el texto que parece prometedor y se olvidan fallos de formato, repeticiones y negativas.

## Visor y pruebas del contrato

En **Formato**, elige Q02 con BM25 sin reranking. Verás el objeto completo, el motivo del rechazo y el prompt original. Después compara una salida que llegó a 160 tokens con otra que solo repitió una pregunta.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Salidas originales rechazadas, parser y configuración conservada" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, escribe pruebas para un JSON correcto con estado incompatible, uno truncado y dos objetos concatenados. Explica qué decisión tendría que tomar un consumidor en cada caso y qué dato conservarías para investigar.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) incluye [pruebas del parser](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/tests/core.test.mjs) y las 61 salidas. Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm. La siguiente entrega estudia [grounding](/posts/grounding-afirmaciones-evidencia-respuestas), donde tener un objeto y una referencia sigue sin demostrar apoyo para lo afirmado.
