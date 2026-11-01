---
id: "PROMPT-EVALUATION"
title: "Evaluar structured outputs: pasar los controles y acertar son métricas distintas"
published: "2026-10-30T14:00:00Z"
locale: "es"
translationKey: "structured-extraction-evaluation"
slug: "evaluar-structured-outputs-validacion-precision-recall"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PROMPT-ADVERSARIAL"]
description: "Un protocolo reproducible para medir parsing, schema, citas y extracción exacta, conservando respuestas rechazadas, falsos positivos y omisiones."
author: "Luis Ramírez Calle"
series: "Prompt engineering y structured outputs: del texto a los datos comprobables"
tags: ["llm", "evaluation", "structured-outputs", "metrics"]
---

«Todas las respuestas son válidas» podría describir un extractor que devuelve vacío para cualquier documento. El JSON es correcto, la lista tiene el tipo esperado y no hay citas falsas que rechazar. La funcionalidad, sin embargo, pierde todas las entidades presentes.

Para decidir si una integración sirve necesitamos medir qué respuestas puede consumir el programa y qué resultados de la tarea obtiene con ellas. Una mejora de formato no basta para afirmar que la extracción es buena.

La [entrega sobre entradas adversariales](/posts/prompt-injection-documentos-limites-confianza) mostró omisiones aceptadas por los controles. Ahora calcularemos su efecto junto con los rechazos y las clasificaciones incorrectas, usando las 24 respuestas originales.

## El protocolo fija las preguntas antes de ver las respuestas

Definimos ocho documentos sintéticos, doce entidades esperadas y tres variantes: instrucciones, instrucciones con schema y ambas con dos ejemplos few-shot. Cada variante procesa los mismos documentos una vez.

**Qwen2.5-0.5B-Instruct**, conversión ONNX q4 fijada por revisión y hashes, se ejecutó en CPU con generación greedy y un máximo de 192 tokens nuevos. Todas las respuestas terminaron con EOS. No hubo reintentos ni selección de mejores salidas.

Las etiquetas las escribió el autor y eran conocidas antes de ejecutar. Los casos sirven para estudiar mecanismos y errores, pero no son una evaluación ciega ni una muestra representativa del uso real.

Guardamos protocolo, mensajes, chat serializado, IDs de entrada, IDs generados y respuesta original. Una salida con fences Markdown conserva sus fences al evaluarse. No la reparamos para que cuente como JSON válido.

## La primera etapa que falla tiene su propio denominador

Las respuestas pasan por parsing, schema y evidencia literal, en ese orden. Si fallan en parsing, no contabilizamos también posibles errores posteriores. Cada respuesta ocupa una sola categoría de primer fallo o queda aceptada.

<div role="region" aria-label="Comparación de resultados" tabindex="0" style="max-width:100%;overflow-x:auto">

| Variante | Parsing | Schema | Evidencia | Aceptadas | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Instrucciones | 6 | 0 | 1 | 1 | 8 |
| Instrucciones y schema | 5 | 0 | 3 | 0 | 8 |
| Con dos ejemplos few-shot | 0 | 0 | 0 | 8 | 8 |

</div>

El cero en schema no indica que las 24 respuestas tuvieran una estructura correcta. Once no llegaron a esa comprobación porque fallaron en parsing. De las trece que llegaron, ninguna se rechazó por estructura.

También podemos informar tasas condicionales. En instrucciones, dos respuestas llegaron a evidencia y una falló: 1/2 en esa etapa, aunque es 1/8 sobre todas las peticiones. Ambos cocientes son correctos si explicamos el denominador.

<img src="/assets/visuals/structured-extraction/PROMPT-EVALUATION.svg" alt="La evaluación conserva dos recorridos: primer fallo por respuesta y comparación exacta de entidades aceptadas con las esperadas. Cada uno informa de errores distintos." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Una entidad coincide por tipo y nombre literal

La tarea devuelve una entrada por pareja `(type, text)`. La cita se valida, pero no forma parte de la identidad usada para contar aciertos. Dos citas distintas pueden respaldar la misma entidad bajo este contrato.

El código de `contract.py` calcula conjuntos:

```python
def exact_counts(predicted, expected):
    p = {(e['type'], e['text']) for e in predicted}
    gold = {(e['type'], e['text']) for e in expected}
    return {'tp': len(p & gold), 'fp': len(p - gold), 'fn': len(gold - p)}
```

Una pareja en ambos conjuntos es un **true positive**. Una predicha que falta en el esperado es un **false positive**. Una esperada ausente de la predicción es un **false negative**.

E04 few-shot propone `PER/Alba` y `ORG/Tomás`; esperamos `ORG/Alba` y `PER/Tomás`. No recupera ninguna pareja correcta: TP 0, FP 2 y FN 2. Contar solo los nombres habría informado dos aciertos y escondido el fallo de clasificación.

E03 de instrucciones devuelve `PER/Hoy Inés Vidal`. Esperamos `PER/Inés Vidal` y `ORG/Nexo Solar`, por lo que obtenemos TP 0, FP 1 y FN 2. La coincidencia es literal y sensible a mayúsculas. No quitamos `Hoy` para mejorar retrospectivamente la puntuación.

## Una respuesta rechazada aporta cero predicciones efectivas

La evaluación de extremo a extremo refleja lo que la aplicación puede usar. Cuando una respuesta falla un control, no acepta sus entidades. Para estas métricas la tratamos como una predicción vacía.

Si el documento esperaba dos entidades, suma dos FN. Si era negativo, suma cero TP, FP y FN. Su fallo técnico continúa visible en la tabla de etapas aunque no añada errores de entidad.

Esto no significa devolver vacío al usuario tras un error. El resultado técnico conserva `accepted:false`. La predicción vacía es una convención del cálculo para medir recuperación efectiva, no una afirmación de que el documento carece de entidades.

Evaluar solamente respuestas aceptadas podría premiar a un sistema que rechaza los casos difíciles. Puede ser un desglose útil, pero necesita informar cuántas peticiones quedan fuera y qué efecto tiene sobre la funcionalidad.

## Precision, recall y F1 se calculan después de sumar

Sumamos TP, FP y FN de los ocho documentos por variante. Calculamos **micro precision** como TP/(TP+FP), **micro recall** como TP/(TP+FN) y **micro F1** como 2TP/(2TP+FP+FN).

<div role="region" aria-label="Comparación de resultados" tabindex="0" style="max-width:100%;overflow-x:auto">

| Variante | TP | FP | FN | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Instrucciones | 0 | 1 | 12 | 0 | 0 | 0 |
| Instrucciones y schema | 0 | 0 | 12 | No definida | 0 | 0 |
| Con dos ejemplos few-shot | 2 | 2 | 10 | 0,5 | 0,167 | 0,25 |

</div>

La precision de schema no tiene denominador: no hay predicciones efectivas. Guardamos `null`, no un cero que aparentaría una proporción observada. El recall sí está definido porque hay doce entidades esperadas, y vale cero.

No promediamos las precisions por documento. Los documentos vacíos introducen denominadores nulos y darían otro peso a casos de tamaños diferentes. Si el producto necesita métricas por documento, tipo o clase de entrada, conviene definirlas aparte.

Few-shot logra el mejor F1 de estas tres entradas, pero 0,25 sigue describiendo diez entidades perdidas y dos falsas. Encabezar una tabla pequeña no justifica elegir una configuración de producción.

<img src="/assets/interactive/structured-extraction/entities.svg" alt="Conteos efectivos TP, FP y FN por variante, con la misma escala de cero a doce entidades." width="360" height="470" loading="lazy" style="width:100%;height:auto" />

## Tres documentos correctos tampoco describen toda la tarea

Few-shot resuelve completamente E01, E02 y E07: un positivo y dos negativos. Son tres de ocho documentos. Sus ocho respuestas pasan los controles, por lo que aceptación y exactitud por documento son medidas distintas.

Los negativos permiten detectar extracciones espurias, pero acertar un negativo no añade TP de entidades. Ambos desgloses ayudan: exactitud por documento y recuperación de entidades responden preguntas relacionadas, pero diferentes.

Una revisión cualitativa añade otra capa. E04 se equivoca de tipos, E03 de instrucciones amplía un límite y varias respuestas few-shot omiten todo. Reducir esos fallos a un F1 impediría decidir qué cambiar después.

## La reproducción comprueba lo guardado antes de repetir inferencia

`verify.mjs` contrasta hashes, reconstruye mensajes, comprueba las 24 combinaciones y recalcula métricas con conjuntos. Después ejecuta el contrato Python en la imagen fijada, con red desactivada y el laboratorio montado en solo lectura, y compara resultados con los conservados.

La captura incluye el hash del lock global que existía al generar. Conservamos sus bytes en `dependency-lock.capture.json`, evidencia histórica que permite añadir otros laboratorios al monorepo sin perder qué dependencias se fijaron entonces. No es un segundo lock activo ni se utiliza para instalar.

La verificación no repite el modelo ni prueba que cualquier hardware genere los mismos IDs. Comprueba integridad de la evidencia, reconstrucción de mensajes y comportamiento del validador. Repetir inferencia es otra operación, con costes y posibles diferencias que habría que registrar.

## Recorrido interactivo: revisa la captura conservada

El visor permite comparar los ocho documentos entre variantes, examinar los 18 controles manuales y recalcular las métricas al seleccionar documentos. Es un **replay** de resultados guardados: no ejecuta inferencia ni Pydantic en el navegador. Revisa E04 en few-shot para ver una respuesta aceptada con dos tipos equivocados.

<iframe src="/assets/interactive/structured-extraction/explorer.html" title="Extracción: respuestas, controles y evaluación" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/structured-extraction/explorer.html) si quieres comparar datos con más espacio.

## Garantías y límites

El protocolo conserva errores de formato, rechazos, omisiones y tipos equivocados. Las métricas explicitan identidad, denominadores y tratamiento de respuestas no consumibles. El verificador detecta cambios en las fuentes capturadas y discrepancias al revalidar.

No estimamos calidad general, resistencia a ataques ni latencia de un servicio. Tampoco probamos constrained decoding o tool calling del modelo. Para una integración real hacen falta datos representativos y evaluación separada de los casos usados para desarrollar el prompt.

## Ejercicio: predice las métricas de un extractor siempre vacío

Una variante que devolviera `{"entities":[]}` en los ocho documentos tendría ocho respuestas aceptadas, TP 0, FP 0 y FN 12. Su precision sería no definida y el recall, cero.

Compárala con few-shot y explica qué mejora capturan las dos entidades acertadas de E01. Después abre E04 y comprueba por qué añadir predicciones también puede introducir FP.

## Código completo y pruebas

Si aún no tienes el monorepo, clónalo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Sigue su README para instalar con pnpm y preparar la imagen Docker fijada.

El [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/protocol.json), los [resultados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/results/validation.json) y el [verificador de solo lectura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/verify.mjs) permiten seguir cada cifra hasta una respuesta.

```sh
pnpm --filter @luisrc-examples/structured-extraction test
pnpm --filter @luisrc-examples/structured-extraction test:container
pnpm --filter @luisrc-examples/structured-extraction verify
```

Desde el monorepo y con el runtime disponible, estos comandos comprueban código y evidencia. Para experimentar con otros prompts, conserva primero la captura original y registra un nuevo protocolo en lugar de reemplazar los resultados que explican esta serie.

## Referencias

- [Definición ejecutable de coincidencia exacta y métricas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/contract.py).
- [Documentos y etiquetas originales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/documents.json).
