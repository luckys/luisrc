---
id: "P139-NMS"
title: "Non-Maximum Suppression: cómo reducir cajas redundantes en detección de objetos"
published: "2026-11-28T02:00:00Z"
locale: "es"
translationKey: "object-detection-non-maximum-suppression"
slug: "deteccion-objetos-nms-cajas-redundantes"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-IOU", "P138-TEST-COMPARISON"]
description: "Sigue NMS paso a paso con cajas, puntuaciones e IoU y conoce los casos en los que puede eliminar objetos reales."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "object-detection", "nms", "bounding-boxes"]
---

Un detector puede dibujar varias cajas ligeramente distintas alrededor de la misma pieza. Si contamos cada caja como un objeto, una sola pieza parece convertirse en tres. **Non-Maximum Suppression**, o **NMS**, es una técnica habitual para reducir esas predicciones redundantes.

NMS toma una decisión geométrica basada en puntuaciones y solapamiento. No sabe con certeza si dos cajas corresponden al mismo objeto; por eso también puede eliminar una detección correcta cuando hay objetos muy próximos.

En el artículo sobre [Intersection over Union](/posts/datasets-visuales-intersection-over-union-iou) calculamos cuánto se solapan dos cajas. Ahora utilizaremos esa medida para elegir qué predicciones conservar.

## Qué devuelve una detección

Una predicción de detección suele incluir una caja, una clase y una puntuación. Su significado exacto depende del modelo: una puntuación alta ordena los candidatos según el criterio del detector, pero no debemos asumir sin comprobarlo que sea una probabilidad calibrada.

```text
Imagen → detector → candidatos con caja, clase y puntuación
                           ↓
                   filtro de puntuación
                           ↓
                    NMS, si se usa
                           ↓
                   detecciones conservadas
```

Muchos pipelines filtran candidatos con puntuación baja y después aplican NMS. Otros diseños pueden incorporar o evitar esa etapa. Consulta el contrato del modelo concreto antes de suponer qué procesamiento posterior necesita.

## NMS paso a paso

Usaremos cajas `[x1, y1, x2, y2]`, alineadas con los ejes. En el ejemplo, A, B y C pertenecen a la clase `0`; D pertenece a la clase `1`:

| ID | Caja | Puntuación | Clase |
| --- | --- | ---: | ---: |
| A | `[0, 0, 4, 4]` | 0,90 | 0 |
| B | `[1, 0, 5, 4]` | 0,80 | 0 |
| C | `[10, 0, 14, 4]` | 0,70 | 0 |
| D | `[0, 0, 4, 4]` | 0,60 | 1 |

Con un umbral de IoU de `0,5`, aplicamos NMS **por clase**:

1. Ordenamos por puntuación y conservamos A, la de mayor valor.
2. Comparamos B con A. Su intersección mide `3 × 4 = 12` y su unión es `16 + 16 − 12 = 20`: IoU `12/20 = 0,6`. Como supera `0,5` y ambas son de la clase `0`, descartamos B.
3. C no se solapa con A y se conserva.
4. D coincide geométricamente con A, pero tiene otra clase. Con NMS por clase no se suprime por esa comparación y se conserva.

El resultado es **A, C y D**. Con NMS que ignore clases, D podría suprimirse también. La elección depende de si dos categorías pueden referirse al mismo lugar y del comportamiento que esperamos de la aplicación.

<iframe src="/assets/visuals/nms-demo/nms-demo.html" title="Explorar la supresión no máxima por clase" loading="lazy" width="100%" height="1150" style="border:0;border-radius:12px"></iframe>

[Abre el visor de NMS](/assets/visuals/nms-demo/nms-demo.html) y mueve el umbral. Con 0,5 se suprime B; al llegar a 0,6 se conserva porque el IoU ya no es mayor que el umbral. D sigue en otra clase. La tabla indica el estado sin depender del color; las cajas son datos sintéticos, no predicciones de un detector real.

La implementación que usaremos descarta cuando `IoU > umbral`. Si el valor es exactamente igual al umbral, conserva la caja. Esta es también la convención documentada para [`torchvision.ops.nms`](https://docs.pytorch.org/vision/stable/generated/torchvision.ops.nms.html); otras herramientas deben comprobarse por separado.

## Código: una implementación pequeña por clase

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) reutiliza `boxIoU` de la entrega anterior. Esta versión está pensada para entender el algoritmo, no para procesar eficientemente miles de candidatos:

```javascript
import {boxIoU} from './iou.mjs';

export function nmsByClass(detections, threshold) {
  if (!Array.isArray(detections) || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new TypeError('invalid detections or threshold');
  }
  const ranked = detections.map((detection, index) => {
    if (!detection || !Number.isInteger(detection.classId) || detection.classId < 0
        || !Number.isFinite(detection.score) || detection.score < 0 || detection.score > 1) {
      throw new TypeError('invalid class or score');
    }
    boxIoU(detection.box, detection.box); // validate even when there is only one candidate
    return {detection, index};
  }).sort((a, b) => b.detection.score - a.detection.score || a.index - b.index);
  const kept = [];
  for (const {detection} of ranked) {
    if (!kept.some(other => other.classId === detection.classId && boxIoU(other.box, detection.box) > threshold)) {
      kept.push(detection);
    }
  }
  return kept;
}
```

Como recorremos de mayor a menor puntuación, cada candidato se compara con los ya conservados de su clase. En caso de empate, este código conserva primero el que aparecía antes en la entrada. La documentación de Torchvision advierte de que, para puntuaciones idénticas, su implementación no garantiza necesariamente la misma selección en CPU y GPU.

Podemos ejecutar el ejemplo completo:

```javascript
const detections = [
  {id:'A', box:[0,0,4,4], score:0.9, classId:0},
  {id:'B', box:[1,0,5,4], score:0.8, classId:0},
  {id:'C', box:[10,0,14,4], score:0.7, classId:0},
  {id:'D', box:[0,0,4,4], score:0.6, classId:1},
];
console.log(nmsByClass(detections, 0.5).map(item => item.id));
// ['A', 'C', 'D']
```

Las pruebas cubren clases diferentes, igualdad con el umbral, empates, cajas inválidas y una lista vacía:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

## Umbral de puntuación y umbral de IoU no son lo mismo

El umbral de **puntuación** decide qué candidatos llegan a considerarse. El umbral de **IoU de NMS** controla cuánto pueden solaparse las cajas de la misma clase antes de suprimir una de ellas. Cambiar uno u otro puede afectar de forma distinta al número de detecciones y a los errores.

Un umbral de IoU bajo puede eliminar duplicados agresivamente, pero también suprimir dos objetos reales próximos. Uno más alto permite más solapamiento y puede conservar más duplicados. No hay un valor universal: hay que elegirlo en validation para la tarea concreta y comprobar después el comportamiento con un test reservado.

Por ejemplo, en una imagen de piezas apiladas dos cajas correctas pueden solaparse mucho porque las piezas están parcialmente ocluidas. NMS no ve esa explicación: solo compara geometría, clase y puntuación. Revisa ejemplos antes y después de la supresión, especialmente en escenas con objetos pequeños o densos.

## NMS no sustituye la evaluación del detector

Conservar una caja no demuestra que su clase o posición sea correcta, y eliminar duplicados no calcula precision ni recall. Para evaluar necesitamos comparar las predicciones con anotaciones de referencia, definir cómo se emparejan y contabilizar detecciones falsas y objetos omitidos.

Hay alternativas, como [Soft-NMS](https://arxiv.org/abs/1704.04503), que reduce puntuaciones en lugar de descartar inmediatamente algunos candidatos solapados. También existen detectores diseñados para funcionar sin una etapa tradicional de NMS. Cada enfoque requiere comprobar sus propios compromisos y su implementación concreta.

En la siguiente entrega podremos usar estas cajas para estudiar precision, recall y average precision en detección, donde el emparejamiento y el umbral de IoU forman parte del protocolo de evaluación.
