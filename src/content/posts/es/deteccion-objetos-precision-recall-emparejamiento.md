---
id: "P139-MATCHING"
title: "Precision y recall en detección: cómo emparejar cajas con objetos"
published: "2026-11-28T03:00:00Z"
locale: "es"
translationKey: "object-detection-matching-precision-recall"
slug: "deteccion-objetos-precision-recall-emparejamiento"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-IOU", "P139-NMS"]
description: "Cuenta detecciones correctas, duplicadas y objetos omitidos a partir de un ejemplo de emparejamiento."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "object-detection", "precision", "recall"]
---

Una imagen contiene dos recibos y el detector devuelve tres cajas. Dos rodean el primer recibo y la tercera señala una zona vacía. Aunque hay tres predicciones, solo hemos encontrado uno de los dos objetos.

Para evaluar un detector necesitamos decidir qué predicción corresponde a cada objeto anotado. Esa decisión afecta a los recuentos de aciertos, falsas alarmas y objetos omitidos. En esta entrega seguiremos un protocolo sencillo con lápiz y papel; las herramientas de evaluación reales pueden añadir reglas para objetos ignorados, multitudes o tamaños.

El artículo sobre [IoU](/posts/datasets-visuales-intersection-over-union-iou) explica cómo medir el solapamiento de dos cajas. También vimos cómo [NMS](/posts/deteccion-objetos-nms-cajas-redundantes) puede reducir predicciones duplicadas antes de evaluarlas.

## Las reglas del ejemplo

Evaluaremos una sola clase, `receipt`, sobre una imagen. Partimos de dos cajas de referencia, A y B, y tres predicciones ordenadas por puntuación:

| Predicción | Puntuación | IoU con A | IoU con B |
| --- | ---: | ---: | ---: |
| P1 | 0,90 | 0,80 | 0,00 |
| P2 | 0,80 | 0,70 | 0,00 |
| P3 | 0,60 | 0,00 | 0,00 |

Usaremos un umbral de IoU de `0,50`: una predicción puede emparejarse con una referencia de la misma imagen y clase si su IoU es **mayor o igual** que ese valor. Recorremos las predicciones de mayor a menor puntuación y cada referencia solo puede emparejarse una vez.

Si una predicción puede emparejarse con varias referencias disponibles, en este protocolo elegimos la de mayor IoU. Resolver los empates y las anotaciones especiales exige reglas adicionales que deben documentarse antes de comparar resultados.

## Contar verdaderos y falsos positivos

Primero consideramos P1. Su IoU con A es `0,80`, supera el umbral y A está disponible. Por tanto, P1 es un **verdadero positivo** (TP) y A queda emparejada.

Después llega P2. Aunque su IoU con A es `0,70`, A ya está emparejada con P1. P2 es una detección duplicada y cuenta como **falso positivo** (FP). No podemos usar dos predicciones para reclamar el mismo objeto.

P3 no se solapa con ninguna referencia y es otro FP. Al terminar, B sigue sin emparejar y cuenta como **falso negativo** (FN): el detector no encontró ese recibo bajo este protocolo.

```text
Referencias:     A          B
                 ↑          sin pareja → FN
Predicciones:    P1 → TP
                 P2 → FP (A ya tiene pareja)
                 P3 → FP (sin solapamiento suficiente)
```

El recuento final es `TP = 1`, `FP = 2` y `FN = 1`. Si una predicción tuviera la clase incorrecta, no podría emparejarse con la referencia de esta clase. Al evaluar las clases por separado, esa predicción puede contar como FP de la clase que anunció y la referencia como FN de la clase correcta.

<iframe src="/assets/visuals/detection-match-demo/detection-match-demo.html" title="Explorar el emparejamiento de predicciones y referencias" loading="lazy" width="100%" height="1350" style="border:0;border-radius:12px"></iframe>

[Abre el visor de emparejamiento](/assets/visuals/detection-match-demo/detection-match-demo.html) para cambiar por separado los umbrales de IoU de evaluación y de score. La tabla muestra qué predicciones se filtran o cuentan como TP y FP; los recuentos y métricas se actualizan con el mismo evaluador del laboratorio. Las cajas son sintéticas y no representan una ejecución de un detector.

## Calcular precision y recall

Con los recuentos anteriores:

```text
precision = TP / (TP + FP) = 1 / 3 ≈ 0,333
recall    = TP / (TP + FN) = 1 / 2 = 0,5
```

La **precision** indica qué proporción de las predicciones evaluadas se emparejó correctamente. El **recall** indica qué proporción de objetos de referencia encontró el detector. Una caja duplicada reduce la precision, pero no permite encontrar un segundo objeto que permanece sin detectar.

Si una clase no tiene objetos de referencia, el denominador del recall es cero. Si no hay predicciones, el denominador de precision es cero. El protocolo de evaluación debe especificar cómo informa esos casos; no podemos dividir entre cero ni interpretar automáticamente el resultado como perfecto.

## Comprobar el recuento con código

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye `evaluateClass`, una implementación didáctica que recibe referencias y predicciones de **una sola clase**. Las siguientes coordenadas reproducen los IoU y recuentos de la tabla:

```javascript
import {evaluateClass} from './detection-eval.mjs';

const references = [
  {imageId: 'img', box: [0, 0, 10, 10]},
  {imageId: 'img', box: [20, 0, 30, 10]},
];
const predictions = [
  {id: 'P1', imageId: 'img', box: [0, 0, 8, 10], score: 0.90},
  {id: 'P2', imageId: 'img', box: [0, 0, 7, 10], score: 0.80},
  {id: 'P3', imageId: 'img', box: [40, 0, 44, 10], score: 0.60},
];
const result = evaluateClass(references, predictions, 0.5, 0);
console.log(result.tp, result.fp, result.fn); // 1 2 1
console.log(result.precision, result.recall); // 0.333..., 0.5
```

La función ordena por puntuación, elige la referencia libre con mayor IoU dentro de la misma imagen y conserva el orden de entrada en empates. Recibe el umbral de IoU y el de puntuación como los dos últimos argumentos, ambos inclusivos. No implementa categorías ignoradas, `iscrowd`, rangos de tamaño ni AP de COCO.

Las pruebas cubren duplicados, imágenes distintas, valores iguales al umbral y métricas indefinidas. Desde la raíz del repositorio de ejemplos:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

## El orden de puntuación puede cambiar los emparejamientos

La elección de la mejor referencia libre es **voraz**: el evaluador toma una decisión para cada predicción y no vuelve atrás. Considera ahora dos referencias de la misma clase y dos predicciones con estos solapamientos, calculados a partir de cajas sintéticas:

| Predicción | Puntuación inicial | IoU con A | IoU con B |
| --- | ---: | ---: | ---: |
| P1 | 0,90 | 0,818 | 0,538 |
| P2 | 0,80 | 0,700 | 0,214 |

Con umbral `0,50`, P1 puede reclamar A o B y elige A porque tiene mayor IoU. Después, P2 solo alcanza el umbral con A, pero ya está ocupada: obtenemos `TP = 1`, `FP = 1`, `FN = 1`.

Si cambiamos **solo las puntuaciones** para que P2 se evalúe primero, P2 reclama A y P1 encuentra B libre. Con las mismas cajas y umbral, el resultado pasa a `TP = 2`, `FP = 0`, `FN = 0`.

```text
P1 primero:  P1 ──► A     P2 ──► A ocupada      B queda libre
P2 primero:  P2 ──► A     P1 ──► B              ambas emparejadas
```

El ejercicio [greedy-matching-demo.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/visual-datasets/greedy-matching-demo.mjs) usa `boxIoU` y el mismo `evaluateClass` del laboratorio para comprobar ambos recorridos:

```bash
node packages/visual-datasets/greedy-matching-demo.mjs
node --test packages/visual-datasets/tests/greedy-matching-demo.test.mjs
```

Esto no significa que debamos alterar las puntuaciones después de ver las etiquetas de test. Las puntuaciones forman parte de la salida del detector y su orden afecta al protocolo de evaluación. Un algoritmo que busque maximizar globalmente el número de parejas válidas podría dar otro resultado; no sería automáticamente comparable con este evaluador. Para comparar sistemas hay que fijar las reglas de antemano. El ejemplo tampoco reproduce todas las reglas de la [evaluación COCO](https://cocodataset.org/dataset/detection-eval.htm), incluidas las categorías especiales y sus agregaciones de AP.

## Qué cambia al mover los umbrales

El umbral de **puntuación** decide qué predicciones entran en la evaluación. Si conservamos solo las que tienen puntuación de al menos `0,85`, queda P1: `TP = 1`, `FP = 0`, `FN = 1`, precision `1` y recall `0,5`. Hemos eliminado las falsas alarmas de este ejemplo, pero seguimos sin encontrar B.

El umbral de **IoU para evaluar** decide cuánto debe coincidir una predicción con la referencia para considerarla válida. Si exigimos `0,85`, ni siquiera P1 llega al umbral y los recuentos cambian. No debemos confundirlo con el umbral de IoU que puede utilizar NMS para comparar predicciones entre sí: uno controla la supresión y el otro define la coincidencia con las anotaciones.

Para evaluar varias imágenes y clases, se conserva la identidad de cada imagen y se calcula el emparejamiento correspondiente a cada clase. El orden por puntuación y el tratamiento de duplicados importan; contar cajas solapadas sin estas reglas puede inflar los aciertos.

## Por qué este ejemplo no calcula mAP

Hemos calculado un punto de precision y recall para una selección de predicciones y un umbral de IoU. **Average precision** (AP) resume la relación entre precision y recall para diferentes cortes de puntuación bajo una definición concreta. **Mean average precision** (mAP) agrega valores de AP según el protocolo, que puede incluir varias clases y umbrales de IoU.

No existe un único cálculo universal que podamos inferir solo a partir de las siglas. La [evaluación oficial de COCO](https://cocodataset.org/dataset/detection-eval.htm) documenta su protocolo y estructuras de resultados; también contempla casos que este ejemplo omite. Para comparar detectores hay que indicar el dataset, las clases, los umbrales, la versión del evaluador y cualquier regla para objetos ignorados o grupos.

Como ejercicio, añade una cuarta predicción P4 con puntuación `0,40` e IoU `0,75` con B. Si conservamos todas las predicciones y mantenemos el mismo umbral de IoU, P4 encuentra B: calcula de nuevo TP, FP, FN, precision y recall. Después comprueba qué ocurre si el umbral de puntuación excluye P4.
