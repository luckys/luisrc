---
id: "NER-METRICS"
title: "Evaluar NER: un límite incorrecto cuenta como dos errores"
published: "2026-10-28T13:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-metrics"
slug: "ner-evaluar-entidades-precision-recall-f1-exacto"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["NER-TRANSFORMERS"]
description: "Cómo medir por entidad sin ocultar errores tras token accuracy. Código probado, diagramas y predicciones guardadas."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

El modelo devuelve «Peña» donde la referencia dice «Iván Peña». El tipo PER es correcto y parte del texto coincide, pero falta una parte del nombre. Si contamos ese resultado como una entidad acertada, estaremos midiendo una tarea distinta de la que prometimos.

La evaluación **entity-level** compara menciones completas. Necesitamos fijar qué cuenta como coincidencia, sumar correctamente los errores y separar ese resultado del porcentaje de tokens con una etiqueta acertada.

## Una coincidencia exacta exige documento, límites y tipo

Identificamos cada entidad mediante documento, inicio, final exclusivo y tipo. Para contar un **true positive**, o **TP**, deben coincidir los cuatro. Los mismos offsets en dos documentos no representan la misma mención.

Una predicción sin referencia exacta es un **false positive**, o **FP**. Una referencia sin predicción exacta es un **false negative**, o **FN**. No importa que el motivo sea un tipo equivocado, una palabra ausente o una división del nombre.

La evaluación de entidades completas es también la convención del [shared task CoNLL-2003](https://aclanthology.org/W03-0419/). Nuestro corpus y esquema son distintos: citar esa convención no convierte las cifras del laboratorio en un resultado comparable con aquel benchmark.

## Un límite incorrecto produce FP y FN

En N30 la referencia es «Iván Peña», intervalo [5,14), PER. La predicción «Peña», [10,14), PER, no es exacta. Añade un FP por la mención incorrecta y un FN por la persona completa que no se recuperó.

Si el intervalo fuera correcto y cambiara PER por ORG, ocurriría lo mismo. No sumamos un TP por los límites y otro resultado por el tipo: esa sería una descomposición diagnóstica, no la métrica exacta principal.

Para una entidad de referencia y una predicción parcialmente coincidente tenemos **TP=0, FP=1, FN=1**. Las pruebas del laboratorio fijan ese caso para impedir que una futura refactorización premie accidentalmente el solapamiento.

<img src="/assets/visuals/entity-recognition/NER-METRICS.svg" alt="Cómo medir por entidad sin ocultar errores tras token accuracy. El diagrama sigue las entradas, las decisiones y la salida del mecanismo explicado en el artículo." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Precision, recall y F1 tienen denominadores distintos

**Precision = TP / (TP + FP)** responde qué proporción de las entidades propuestas fue exacta. **Recall = TP / (TP + FN)** responde qué proporción de las entidades de referencia recuperamos.

**F1 = 2TP / (2TP + FP + FN)** combina ambos recuentos. Usamos esta forma para evitar pasos innecesarios con valores no definidos. Si no hay referencias ni predicciones, el denominador es cero y guardamos null, no una calidad perfecta inventada.

Si hay referencias pero no predicciones, precision no está definida, recall es cero y F1 es cero. Mostrar todos como cero puede ser una convención de alguna herramienta; aquí preferimos conservar la diferencia.

Esta función se ejecuta en `model.mjs`. Recibe listas con IDs únicos y exige que ambos lados contengan los mismos documentos.

```javascript
export function metrics(gold,predictions){
 if(new Set(gold.map(r=>r.id)).size!==gold.length||new Set(predictions.map(r=>r.id)).size!==predictions.length||gold.length!==predictions.length)throw Error('ID mismatch');
 const index=new Map(predictions.map(r=>[r.id,r]));let tp=0,fp=0,fn=0;
 const errors=[],key=s=>JSON.stringify([s.start,s.end,s.label]);
 for(const row of gold){const prediction=index.get(row.id);if(!prediction)throw Error('Missing prediction');
  const expected=new Set(row.spans.map(key)),actual=new Set(prediction.spans.map(key));
  for(const s of actual){if(expected.has(s))tp++;else{fp++;errors.push({id:row.id,kind:'false_positive',span:JSON.parse(s)});}}
  for(const s of expected)if(!actual.has(s)){fn++;errors.push({id:row.id,kind:'false_negative',span:JSON.parse(s)});}
 }
 return {tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,f1:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null,errors};
}
```

Los conjuntos evitan contar dos veces una entidad idéntica dentro de un documento. Nuestro pipeline no genera duplicados. Si importamos salidas externas que sí lo hagan, habría que decidir si rechazarlas, deduplicarlas o penalizarlas, antes de comparar sistemas.

## Micro suma recuentos antes de calcular la métrica

En test, las ejecuciones de 800 y 1600 pasos tienen **2 TP, 10 FP y 7 FN**. Hay doce predicciones y nueve referencias. Por tanto:

- Precision: 2/12 = **0,166667**.
- Recall: 2/9 = **0,222222**.
- F1 micro: 4/21 = **0,190476**.

No promediamos el F1 de cada documento. Una frase con dos entidades y otra sin entidades no deberían intercambiar su peso silenciosamente por escoger un promedio diferente. Las frases negativas siguen importando: una entidad inventada en ellas añade FP.

## Macro por tipo responde otra pregunta

Para PER contamos 1 TP, 6 FP y 4 FN, con F1 **0,166667**. Para ORG, 1 TP, 4 FP y 3 FN, con F1 **0,222222**. El promedio no ponderado de esos dos F1 es **0,194444**.

Ese F1 macro da el mismo peso a los dos tipos. El F1 micro de 0,190476 se obtiene sumando TP, FP y FN. Ninguno es un redondeo del otro: son agregaciones distintas.

Si un tipo no tiene soporte o predicciones, hay que documentar cómo se tratan sus valores no definidos al calcular macro. En este test ambos tipos tienen referencia y propuestas, así que el ejemplo no necesita excluir clases.

## Token accuracy puede ocultar que no se extrae nada

La primera ejecución, con 80 pasos, predice O en todo el test. Acierta 49 de 67 tokens, **73,13 %**, y no reconoce ninguna de las nueve entidades.

A 800 pasos, token accuracy llega a 53/67, **79,10 %**, mientras el F1 exacto es 0,190476. No hay contradicción: una métrica evalúa clases por posición; la otra exige límites y tipos completos.

Un error en una sola palabra puede invalidar una entidad de varias palabras, aunque la mayoría de sus tokens tenga la etiqueta correcta. Por eso la accuracy es una observación complementaria, no un sustituto del objetivo de extracción.

## Garantías y límites

La evaluación principal es exacta y micro, con desglose por tipo y errores conservados. No concedemos crédito parcial. Los scores del clasificador tampoco son probabilidades calibradas de que una entidad entera sea correcta.

Son nueve menciones en ocho frases de test, conocidas durante el desarrollo. Un cambio de un acierto mueve mucho la cifra. Tres inicializaciones que coinciden en las predicciones no proporcionan una estimación de incertidumbre sobre documentos reales.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar anotaciones, predicciones guardadas, métricas, errores y alineación de subwords" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: calcula antes de mirar el resultado

Selecciona 800 pasos y test. Comprueba los doce spans predichos y las nueve referencias. Busca los dos TP exactos: «Julia Ramos» y «Horizonte». Calcula los tres cocientes y compáralos con el visor.

Después compara con el diccionario, cuyo error de Alba añade un FP y un FN. Continúa con [el análisis de límites y tipos](/posts/ner-analizar-errores-limites-tipos-omisiones) para decidir qué información aporta cada fallo.

## Código completo y pruebas

El [laboratorio compartido](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/entity-recognition) contiene el [corpus](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/corpus.json), el [modelo y las métricas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/model.mjs), los [diagnósticos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/diagnostics.mjs) y las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/tests/diagnostics.test.mjs).

La [primera captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/training.json) conserva el fracaso inicial. El [contraste de convergencia](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/convergence.json) guarda pesos, losses, predicciones y confusiones de las otras seis ejecuciones.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/entity-recognition test
pnpm --filter @luisrc-examples/entity-recognition verify
```

El verificador comprueba hashes y reentrena las nueve ejecuciones. No reemplaza las capturas para obtener resultados más favorables.

## Referencias

- [CoNLL-2003: evaluación de entidades completas](https://aclanthology.org/W03-0419/).
