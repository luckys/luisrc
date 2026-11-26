---
id: "P137-IOU"
title: "Intersection over Union: cómo medir el solapamiento de dos cajas"
published: "2026-11-27T18:00:00Z"
locale: "es"
translationKey: "visual-datasets-intersection-over-union-iou"
slug: "datasets-visuales-intersection-over-union-iou"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-ANNOTATIONS"]
description: "Calcula IoU paso a paso, mueve dos cajas en una visualización y descubre qué información no proporciona esta medida."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "datasets", "object-detection", "metrics"]
---

Un detector sitúa un rectángulo cerca de un recibo. A simple vista parece acertar, pero ¿cómo expresamos cuánto coincide su predicción con la caja anotada? Una posibilidad es medir qué parte de la superficie cubierta por ambas cajas comparten.

Esa medida se llama **Intersection over Union**, o **IoU**. Se usa para comparar regiones, entre ellas bounding boxes y máscaras. En el [artículo anterior](/posts/datasets-visuales-clases-cajas-mascaras) definimos las coordenadas de una caja; ahora veremos cómo compararlas sin confundir el solapamiento con la calidad completa de un detector.

## Intersección y unión

Para dos regiones `A` y `B`, la **intersección** es la parte que comparten. La **unión** cubre todo lo que pertenece a una región, a la otra o a ambas. IoU divide el área compartida entre el área total de la unión:

```text
            área de A ∩ B
IoU = ─────────────────────────
            área de A ∪ B

área de A ∪ B = área de A + área de B − área de A ∩ B
```

Restamos la intersección porque al sumar ambas áreas la hemos contado dos veces. Si las regiones tienen área positiva, el resultado está entre `0` y `1`: cero indica que no comparten superficie y uno que coinciden en toda su área. La [definición de Google](https://developers.google.com/machine-learning/glossary#intersection-over-union-iou) usa la misma relación para comparar cajas de detección.

## Calcular IoU paso a paso

Tomemos dos cajas expresadas como `[x1, y1, x2, y2]`, con límites máximos exclusivos y coordenadas en la misma imagen:

```text
A = [0, 0, 4, 4]      B = [2, 2, 6, 6]

      x  0 1 2 3 4 5
 y = 0   A A A A · ·
     1   A A A A · ·
     2   A A X X B B
     3   A A X X B B
     4   · · B B B B
     5   · · B B B B

X: zona compartida por A y B
```

Cada caja tiene un área de `4 × 4 = 16`. La zona común mide `2 × 2 = 4`, así que la unión es `16 + 16 − 4 = 28`. Por tanto, `IoU = 4 / 28 ≈ 0.143`.

Para calcular el rectángulo compartido tomamos el mayor límite izquierdo y superior, y el menor límite derecho e inferior. Si una diferencia es negativa, usamos cero: las cajas no se solapan en ese eje. Si solo se tocan por un borde, la superficie compartida también es cero.

## Mueve una caja y observa el resultado

Abre el [explorador interactivo de IoU](/assets/interactive/iou/index.html). La caja azul permanece fija y el control mueve la naranja horizontalmente; la zona blanca representa la intersección. El resultado también aparece como texto y el control se puede manejar con el teclado.

Prueba tres posiciones: cuando las cajas coinciden, el valor es `1`; al desplazar una parte, el valor disminuye; cuando no comparten superficie, es `0`. En esta demostración ambas cajas conservan el mismo tamaño y la misma posición vertical para que puedas centrarte en el desplazamiento horizontal.

## Código para cajas alineadas con los ejes

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye esta implementación. Recibe cajas con esquinas `[x1, y1, x2, y2]` y exige ancho y alto positivos:

```javascript
export function boxIoU(a, b) {
  for (const box of [a, b]) {
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)
        || box[2] <= box[0] || box[3] <= box[1]) {
      throw new TypeError('expected [x1, y1, x2, y2] with positive area');
    }
  }
  const width = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const height = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const intersection = width * height;
  const areaA = (a[2] - a[0]) * (a[3] - a[1]);
  const areaB = (b[2] - b[0]) * (b[3] - b[1]);
  return intersection / (areaA + areaB - intersection);
}
```

Por ejemplo, `boxIoU([0, 0, 4, 4], [2, 2, 6, 6])` devuelve `4 / 28`. El orden de los argumentos no cambia el resultado. El código no acepta cajas degeneradas de área cero; rechazar esos datos hace explícita la decisión en vez de dividir entre cero.

Las pruebas cubren coincidencia total, separación, contacto por un borde, una caja dentro de otra y entradas inválidas. Desde la raíz del repositorio:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

Para procesar conjuntos grandes hay bibliotecas vectorizadas como [`torchvision.ops.box_iou`](https://docs.pytorch.org/vision/stable/generated/torchvision.ops.box_iou.html), que calcula comparaciones entre conjuntos de cajas. Hay que comprobar el formato de entrada: `xyxy`, `xywh` y centro más tamaño no son intercambiables.

## IoU en máscaras y en evaluación

La misma idea se aplica a dos máscaras binarias: contamos los píxeles que ambas marcan como parte de la región y los dividimos entre los píxeles marcados por al menos una. Las máscaras deben referirse a la misma imagen y al mismo sistema de coordenadas. Si ambas están vacías, la unión es cero: la operación no está definida sin una convención adicional. Una evaluación debe documentar cómo trata ese caso.

En detección se puede comparar cada predicción con una anotación de referencia y considerar una coincidencia si supera un umbral de IoU. Por ejemplo, una comparación de `0.143` no supera `0.5`. Eso solo describe el criterio geométrico para ese par: también importan la categoría, las reglas de emparejamiento y las predicciones o anotaciones que quedan sin pareja.

Un umbral mayor exige más solapamiento. No existe un único valor correcto para todas las tareas: una aplicación que necesite recortes precisos puede requerir una evaluación distinta de otra donde baste localizar aproximadamente un objeto. Además, un desplazamiento pequeño en píxeles puede afectar proporcionalmente más a una caja pequeña.

## Lo que IoU no te cuenta

Un valor alto no confirma que la etiqueta de referencia sea correcta ni que la predicción tenga la clase adecuada. Tampoco expresa por sí solo cuántos objetos omitió el modelo o cuántas detecciones falsas produjo en todo un conjunto. Para evaluar un detector se necesitan, además, reglas de emparejamiento y métricas que agreguen resultados como **precision** y **recall**.

IoU también puede ayudar a revisar desacuerdos entre anotadores, siempre que primero sepamos qué cajas corresponden al mismo objeto y ambas sigan la misma guía. Si la guía no aclara cómo tratar la parte oculta de un recibo, un desacuerdo puede señalar una decisión editorial pendiente, no necesariamente un error de una persona.

En la siguiente entrega veremos cómo limpiar y dividir un dataset visual para que fotografías duplicadas o casi idénticas no hagan que una evaluación parezca mejor de lo que realmente es.
