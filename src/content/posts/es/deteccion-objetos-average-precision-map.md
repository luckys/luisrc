---
id: "P139-AP"
title: "Average precision y mAP: cómo leer una evaluación de detección"
published: "2026-11-28T04:00:00Z"
locale: "es"
translationKey: "object-detection-average-precision-map"
slug: "deteccion-objetos-average-precision-map"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P139-MATCHING", "P137-IOU"]
description: "Construye una curva precision-recall y calcula un AP ilustrativo de 101 puntos antes de interpretar mAP."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "object-detection", "metrics", "evaluation"]
---

Dos detectores pueden tener la misma precision cuando conservamos las predicciones de mayor puntuación y comportarse de forma muy distinta cuando intentamos recuperar más objetos. Una única cifra para un umbral de confianza no cuenta toda la historia.

**Average precision** (AP) resume una curva de precision y recall bajo un protocolo concreto. **Mean average precision** (mAP) agrega valores de AP, por ejemplo entre clases. Antes de comparar esas cifras necesitamos saber cómo se emparejaron las cajas, qué umbrales se utilizaron y qué variantes de la métrica se han aplicado.

En el [artículo anterior](/posts/deteccion-objetos-precision-recall-emparejamiento) contamos verdaderos positivos y falsas alarmas. Ahora repetiremos ese recuento al recorrer las predicciones en orden de puntuación.

## De predicciones ordenadas a una curva

Imaginemos una clase con dos objetos de referencia y tres predicciones ya ordenadas de mayor a menor puntuación. Después de emparejarlas con un umbral de IoU fijo, sus resultados son: **TP, FP, TP**.

| Predicciones consideradas | TP acumulados | FP acumulados | Precision | Recall |
| --- | ---: | ---: | ---: | ---: |
| Primera | 1 | 0 | `1/1 = 1` | `1/2 = 0,5` |
| Dos primeras | 1 | 1 | `1/2 = 0,5` | `1/2 = 0,5` |
| Tres primeras | 2 | 1 | `2/3 ≈ 0,667` | `2/2 = 1` |

La segunda predicción introduce una falsa alarma y no descubre un objeto nuevo, por eso baja precision y el recall permanece igual. La tercera encuentra el segundo objeto y mejora ambos valores en este ejemplo.

```text
puntuación alta                                   puntuación baja
      │                                                 │
      ▼                                                 ▼
     TP                 FP                             TP
precision 1          precision 0,5                 precision 0,667
recall 0,5           recall 0,5                    recall 1
```

Esta secuencia puede aparecer si la segunda caja duplica una detección anterior. Los valores son ilustrativos; el emparejamiento real debe considerar imagen, clase, IoU y las reglas para referencias ya utilizadas.

## La envolvente de precision

La curva observada no tiene por qué descender de manera uniforme. Para algunos cálculos de AP se utiliza una **precision interpolada**: para cada nivel de recall `r`, se toma la mayor precision observada en puntos cuyo recall sea al menos `r`.

En nuestro ejemplo, el mejor valor disponible para los niveles entre `0` y `0,5`, incluidos, es `1`. Para los niveles mayores que `0,5` y hasta `1`, es `2/3`. Si no alcanzamos un nivel de recall, le asignamos `0` en este cálculo didáctico.

```text
recall objetivo:      0 ─────────── 0,5 ─────────── 1
precision interpolada:       1             2/3
```

El dibujo es esquemático: en `0,5` se conserva la mejor precision disponible, que es `1`. La interpolación no significa que el detector produzca una nueva predicción con ese valor; es una regla para resumir la curva.

<iframe src="/assets/visuals/detection-ap-demo/detection-ap-demo.html" title="Explorar average precision en detección" loading="lazy" width="100%" height="1250" style="border:0;border-radius:12px"></iframe>

[Abre el visor de AP](/assets/visuals/detection-ap-demo/detection-ap-demo.html) para comparar los puntos observados con los 101 niveles interpolados. Si filtras la predicción que encuentra el segundo objeto, los niveles de recall superiores a 0,5 reciben precision cero en este cálculo. La demo usa las funciones del laboratorio y cajas sintéticas; no implementa COCO completo.

## Un AP ilustrativo con 101 niveles

Evaluamos la precision interpolada en `0`, `0,01`, `0,02`, …, `1,00` y calculamos la media. En este caso hay 51 niveles desde `0` hasta `0,50`, y 50 desde `0,51` hasta `1,00`:

```text
AP = (51 × 1 + 50 × (2/3)) / 101 ≈ 0,835
```

Este número no es lo mismo que la precision final de `2/3`. Resume distintos niveles de recall según la regla de interpolación y muestreo elegida. Existen otras definiciones de AP; comparar valores sin indicar la implementación y el protocolo puede llevar a conclusiones equivocadas.

## Laboratorio: conectar emparejamiento y AP

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye `evaluateClass`, que devuelve emparejamientos en orden de puntuación, y `averagePrecision101`, que calcula la curva y la media ilustrativa:

```javascript
import {evaluateClass} from './detection-eval.mjs';
import {averagePrecision101} from './average-precision.mjs';

const references = [
  {imageId:'a', box:[0,0,4,4]},
  {imageId:'a', box:[10,0,14,4]},
];
const predictions = [
  {id:'first', imageId:'a', box:[0,0,4,4], score:0.9},
  {id:'duplicate', imageId:'a', box:[0,0,4,4], score:0.8},
  {id:'last', imageId:'a', box:[10,0,14,4], score:0.7},
];
const result = evaluateClass(references, predictions, 0.5, 0);
const outcomes = result.matches.map(match => match.matchedReference !== null);
const {curve, ap} = averagePrecision101(outcomes, references.length);
console.log(outcomes); // [true, false, true]
console.log(ap);       // aproximadamente 0.835
```

El cálculo de interpolación recorre los 101 niveles y busca la mejor precision alcanzada para cada uno:

```javascript
let sum = 0;
for (let i = 0; i <= 100; i++) {
  const target = i / 100;
  let best = 0;
  for (const point of curve) {
    if (point.recall >= target) best = Math.max(best, point.precision);
  }
  sum += best;
}
const ap = sum / 101;
```

La función completa comprueba las entradas y devuelve `null` si no hay referencias para la clase. Con referencias pero sin predicciones, devuelve AP `0`. Las pruebas cubren esos casos, recall incompleto, detecciones duplicadas y la integración con el emparejamiento:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

Este laboratorio no implementa el evaluador completo de COCO: no maneja objetos ignorados o `iscrowd`, rangos de área ni límites de detecciones. La regla de 101 puntos ayuda a entender una parte del cálculo, pero el resultado no debe presentarse como mAP COCO.

## Qué suele significar mAP en COCO

En la evaluación estándar de detección de COCO se utilizan diez umbrales de IoU, desde `0,50` hasta `0,95` en pasos de `0,05`, y 101 niveles de recall. La métrica principal resume AP sobre categorías y esos umbrales, con reglas adicionales para áreas, objetos ignorados y número máximo de detecciones. La [documentación oficial](https://cocodataset.org/dataset/detection-eval.htm) y el [código de `COCOeval`](https://github.com/cocodataset/cocoapi/blob/master/PythonAPI/pycocotools/cocoeval.py) especifican los detalles.

`AP50` se refiere a IoU `0,50`; la métrica que promedia desde `0,50` hasta `0,95` exige además buenos resultados con umbrales más estrictos. No conviene comparar una AP50 con una media sobre diez umbrales como si fueran la misma cifra.

La agregación también puede ocultar diferencias: un detector puede funcionar bien con una clase frecuente y mal con otra importante, o perder objetos pequeños. Al comunicar un resultado, incluye AP por clase cuando sea posible, tamaño de muestra, matriz de errores o ejemplos revisados, y el protocolo exacto de evaluación.

## Qué revisar antes de confiar en la cifra

Las cajas de referencia deben ser coherentes y el conjunto de test debe reflejar el uso esperado. Una predicción no puede emparejarse con un objeto de otra imagen o clase, y una detección duplicada no debería contar como segundo acierto en el protocolo explicado. Los empates de puntuación y los casos sin referencias también necesitan una convención.

Finalmente, AP mide el comportamiento del detector bajo las reglas y datos elegidos; no mide por sí sola el coste de una falsa alarma, la latencia ni la seguridad operativa de un sistema. Selecciona un umbral de uso con validation y comprueba el resultado final en test, junto con las métricas que importan a la aplicación.
