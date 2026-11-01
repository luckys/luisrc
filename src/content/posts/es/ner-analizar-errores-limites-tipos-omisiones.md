---
id: "NER-ERRORS"
title: "Errores de NER: distinguir límites, tipos y entidades inventadas"
published: "2026-10-28T14:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-errors"
slug: "ner-analizar-errores-limites-tipos-omisiones"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["NER-METRICS"]
description: "Cómo revisar confusiones y decidir el siguiente experimento. Código probado, diagramas y predicciones guardadas."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

El mismo F1 puede esconder problemas distintos. Un detector puede omitir nombres enteros, partirlos en fragmentos o asignar ORG a una persona. Cambiar todos esos casos con una sola regla suele arreglar algunos y estropear otros.

El análisis de errores de **NER** empieza volviendo al documento. Mantendremos la métrica exacta y añadiremos una clasificación diagnóstica que ayude a plantear experimentos concretos.

## Primero comprobamos anotación y coordenadas

Antes de culpar al modelo revisamos texto, versión, unidad de offsets y política de anotación. Una conversión incorrecta entre UTF-16 y puntos de código puede desplazar una predicción válida. Un criterio inconsistente sobre títulos puede producir un aparente error que en realidad estaba en la referencia.

En nuestro corpus, la validación y el round trip a BIO comprueban la estructura. No certifican que cada anotación sea lingüísticamente correcta. Las 32 frases fueron anotadas por un autor, sin medir acuerdo entre revisores.

Si encontramos un defecto real en una etiqueta, podemos corregirlo documentando el cambio y recalculando las comparaciones. No debemos cambiar referencias solo porque el modelo tomó otra decisión: eso convertiría su salida en criterio de verdad.

## Retiramos los aciertos exactos antes de emparejar errores

El diagnóstico elimina primero los pares con inicio, final y tipo idénticos. Sobre lo que queda, busca predicciones y referencias que se solapan.

Para ordenar candidatos usamos **intersection over union**, o **IoU**, de sus intervalos: longitud de la intersección dividida por longitud de la unión. Emparejamos de mayor a menor IoU, una sola vez por referencia y predicción. Los empates se resuelven por el orden de entrada.

Este emparejamiento greedy es una ayuda de inspección. No busca una asignación global óptima y puede agrupar de otra forma casos complejos. No modifica TP, FP, FN ni F1: una coincidencia parcial sigue siendo incorrecta bajo la [métrica exacta](/posts/ner-evaluar-entidades-precision-recall-f1-exacto).

<img src="/assets/visuals/entity-recognition/NER-ERRORS.svg" alt="Cómo revisar confusiones y decidir el siguiente experimento. El diagrama sigue las entradas, las decisiones y la salida del mecanismo explicado en el artículo." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Límites, tipos y restos describen fallos diferentes

Si dos spans emparejados comparten límites y discrepan en etiqueta, registramos **type**. Si comparten tipo pero no intervalo, **boundary**. Si cambian ambos, **boundary_and_type**.

Una referencia que queda sin pareja se registra como **omission**; una predicción sobrante, como **spurious**. Son categorías diagnósticas del helper, no una nueva definición de los recuentos de evaluación.

```javascript
const same = (a,b) => a.start === b.start && a.end === b.end && a.label === b.label;
export function reviewErrors(gold, predicted) {
  const usedGold = new Set(), usedPredicted = new Set(), errors = [];
  gold.forEach((g,i) => { const j = predicted.findIndex((p,j) => !usedPredicted.has(j) && same(g,p)); if (j >= 0) { usedGold.add(i); usedPredicted.add(j); } });
  const pairs = [];
  gold.forEach((g,i) => predicted.forEach((p,j) => {
    if (usedGold.has(i) || usedPredicted.has(j)) return;
    const intersection = Math.max(0, Math.min(g.end,p.end) - Math.max(g.start,p.start));
    if (intersection) pairs.push({i,j,iou:intersection/(Math.max(g.end,p.end)-Math.min(g.start,p.start))});
  }));
  // Greedy highest IoU, then input order. Diagnostic grouping, not the scoring rule.
  pairs.sort((a,b) => b.iou-a.iou || a.i-b.i || a.j-b.j);
  for (const {i,j,iou} of pairs) {
    if (usedGold.has(i) || usedPredicted.has(j)) continue;
    usedGold.add(i); usedPredicted.add(j);
    const g=gold[i],p=predicted[j],bounds=g.start===p.start && g.end===p.end;
    errors.push({kind:bounds?'type':g.label===p.label?'boundary':'boundary_and_type',gold:g,predicted:p,iou});
  }
  gold.forEach((g,i) => { if (!usedGold.has(i)) errors.push({kind:'omission',gold:g}); });
  predicted.forEach((p,j) => { if (!usedPredicted.has(j)) errors.push({kind:'spurious',predicted:p}); });
  return errors;
}
```

Una predicción parcial emparejada como boundary ya implica un FP y un FN en la métrica principal. En el diagnóstico aparece como un solo incidente para revisarlo junto al fragmento esperado. No podemos sumar esas categorías como si fueran FP y FN adicionales.

## «María del Mar» muestra una entidad dividida

En N29, el modelo a 800 pasos devuelve «María» y «Mar» como personas separadas. La referencia es una sola entidad, «María del Mar». El problema afecta al límite y a la continuidad a través de la partícula «del».

El helper empareja la referencia con «María», que tiene mayor IoU, y la clasifica como boundary. «Mar» queda como spurious. En la métrica exacta son dos FP y un FN, sin TP.

Podríamos investigar si faltan contextos variados con partículas internas. No demuestra que el token «del» sea la única causa. Añadir una regla que una cualquier par de nombres separados por «del» podría fusionar menciones que no deberían juntarse. Esa hipótesis necesita ejemplos positivos y negativos nuevos.

## Un intervalo correcto puede tener el tipo equivocado

En N25, «Prisma Tech» sale con sus límites completos, pero como PER en vez de ORG. Es un error de tipo. En N27, «Alba» recibe ORG cuando la referencia es una persona. Este segundo error aparece también en el diccionario de train.

Los dos casos no tienen por qué compartir causa. Que una palabra estuviera en el catálogo permite describir su asociación en las reglas; no demuestra que esa misma asociación sea la responsable de la decisión del modelo lineal. Para atribuir causas tendríamos que inspeccionar contribuciones o hacer un contraste de features.

La siguiente prueba podría comprobar cómo cambia la decisión con contextos distintos del mismo nombre. Conservaríamos el modelo fijo y crearíamos pares antes de observar sus resultados, sin presentarlos después como una muestra natural de producción.

## Las frases negativas revelan entidades inventadas

En N32, «Mañana revisaremos el acta en la sala norte», el modelo propone «Mañana» como PER. No hay entidad de referencia, así que es un FP y el diagnóstico lo marca como spurious.

Que empiece con mayúscula es una pista para investigar, no una explicación causal ya probada. El modelo también dispone de palabra, prefijos, sufijos y contexto local. Para saber cuánto pesa cada señal habría que medirlo.

Si evaluáramos solo frases con entidades, este tipo de error quedaría infrarrepresentado. La proporción y variedad de negativos deben parecerse al uso esperado, además de incluir casos difíciles. Dos negativos por split sirven para el laboratorio, no para estimar la frecuencia real de falsas alarmas.

## Más pasos no arreglaron estas confusiones

Las tres seeds de 800 y 1600 pasos producen las mismas predicciones en dev y test. Train tiene F1 uno, dev 0,235294 y test 0,190476. La loss continúa bajando, sin cambiar estos fallos.

La evidencia invita a estudiar datos y representación antes de seguir aumentando iteraciones a ciegas. No basta para elegir una arquitectura concreta ni para afirmar que un Transformer resolverá las menciones revisadas. Esa comparación exigiría otro experimento.

## Garantías y límites

El helper separa errores exactos y agrupaciones por solapamiento, con emparejamiento uno a uno reproducible. No mide severidad de negocio ni diagnostica causas automáticamente. Las categorías ayudan a formular preguntas; la siguiente prueba debe contrastarlas.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar anotaciones, predicciones guardadas, métricas, errores y alineación de subwords" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: redacta una hipótesis que pueda fallar

Selecciona N26, N29 y N32 con 800 pasos. Describe por separado división de entidades, tipos equivocados y propuestas en frases negativas. Para uno de esos fallos, escribe una hipótesis y dos ejemplos nuevos: uno donde esperas mejorar y otro donde la misma modificación podría introducir un error.

Guarda la predicción esperada antes de ejecutar el cambio. La siguiente iteración debe conservar resultados anteriores, versiones y ejemplos que empeoran, además de los que favorecen la hipótesis.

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

- [spaCy: supuestos del EntityRecognizer y sensibilidad a límites](https://spacy.io/api/entityrecognizer).
