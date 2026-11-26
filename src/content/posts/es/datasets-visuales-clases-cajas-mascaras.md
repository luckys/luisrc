---
id: "P137-ANNOTATIONS"
title: "Datasets visuales: clases, bounding boxes y máscaras sin confundir sus coordenadas"
published: "2026-11-27T17:00:00Z"
locale: "es"
translationKey: "visual-datasets-classes-boxes-masks"
slug: "datasets-visuales-clases-cajas-mascaras"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P087", "P135-PIXELS"]
description: "Aprende qué representa cada tipo de anotación visual y convierte una caja de píxeles a coordenadas normalizadas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "datasets", "annotations", "machine-learning"]
---

Una caja puede tener coordenadas válidas y aun así señalar el objeto equivocado. También puede describir el objeto correcto, pero terminar en otro lugar si quien la lee interpreta su primer par de números como el centro en vez de como la esquina superior izquierda.

En un dataset visual, la imagen y sus anotaciones forman un contrato. Ese contrato debe decir qué se etiqueta, en qué sistema de coordenadas y cómo se representan los casos difíciles. Sin esas reglas, dos archivos con el mismo aspecto pueden significar cosas distintas.

## Una imagen, tres preguntas distintas

Imagina una fotografía con dos recibos sobre una mesa. Según la tarea, podemos pedir información diferente:

| Tarea | Pregunta | Anotación habitual |
| --- | --- | --- |
| Clasificación | ¿Qué contiene la imagen? | Una o varias etiquetas para la imagen completa |
| Detección | ¿Dónde está cada recibo? | Una categoría y una bounding box por objeto |
| Segmentación | ¿Qué píxeles pertenecen a cada región u objeto? | Una máscara por clase o por instancia, según la tarea |

Una etiqueta de imagen como `receipt` no indica si hay uno o dos recibos ni dónde están. Una **bounding box** encierra un objeto, pero también incluye fondo cuando el objeto no ocupa todo el rectángulo. Una **máscara** puede representar una silueta más precisa, a cambio de mayor esfuerzo de anotación y revisión.

En segmentación semántica, los píxeles de dos recibos pueden compartir la misma clase sin distinguir cuál pertenece a cada uno. En segmentación por instancia se distingue cada objeto, incluso cuando comparten categoría. El formato concreto de una máscara depende de la herramienta: puede almacenarse como imagen de etiquetas, polígonos u otra codificación.

```text
Imagen                 Clasificación       Detección           Segmentación
┌────────────────┐     [receipt]            ┌──────┐            ██  █████
│  recibo  recibo│                          │objeto│ ┌──────┐   ██  █████
└────────────────┘                          └──────┘ │objeto│   ██  █████
                                                     └──────┘
```

El dibujo es esquemático: las cajas son rectángulos y las máscaras pueden seguir formas irregulares.

## Cómo describir una bounding box

En esta serie usaremos el origen `(0, 0)` arriba a la izquierda, con `x` hacia la derecha e `y` hacia abajo. Consideremos una imagen de `100 × 80` píxeles y una caja con esquina superior izquierda `(10, 20)`, ancho `40` y alto `20`:

```text
(0,0) ─────────────────────────────→ x
  │
  │    (10,20) ┌───────────────┐
  │            │    recibo     │  alto 20
  │            └───────────────┘
  │                 ancho 40
  ↓ y
```

La caja llega hasta `x = 50` e `y = 40`. En nuestro laboratorio usamos límites superiores exclusivos para expresar regiones: por ejemplo, si las coordenadas son enteras, se incluyen las columnas desde `10` hasta `49`. Esto permite que una caja llegue al borde derecho cuando `x + width` es igual al ancho de la imagen.

Hay varias convenciones habituales:

- **Esquina y tamaño:** `x`, `y`, `width`, `height` describen la esquina superior izquierda y las dimensiones.
- **Dos esquinas:** `x_min`, `y_min`, `x_max`, `y_max` describen límites opuestos. Hay que comprobar si el límite máximo es inclusivo o exclusivo en la biblioteca concreta.
- **Centro y tamaño:** `x_center`, `y_center`, `width`, `height` describen el centro y las dimensiones. Pueden estar en píxeles o normalizadas.

Anotar «formato XYWH» sin explicar si `x` e `y` representan el centro o una esquina no basta. También hay que dejar claro si la orientación EXIF se ha aplicado y si las coordenadas corresponden a la imagen original o a una versión redimensionada.

## De píxeles a coordenadas normalizadas

El formato de detección de **Ultralytics YOLO** usa una línea por objeto: `class x_center y_center width height`, con coordenadas normalizadas respecto a las dimensiones de la imagen. Los identificadores de clase empiezan en cero. La [documentación oficial del formato](https://docs.ultralytics.com/datasets/detect/) detalla también cómo organiza las imágenes y etiquetas.

Para nuestro ejemplo:

```text
centro x = 10 + 40 / 2 = 30        centro y = 20 + 20 / 2 = 30
x normalizado = 30 / 100 = 0.3     y normalizado = 30 / 80 = 0.375
ancho normalizado = 40 / 100 = 0.4 alto normalizado = 20 / 80 = 0.25

línea YOLO: 0 0.3 0.375 0.4 0.25
```

La anchura y la coordenada horizontal se dividen por el ancho de la imagen; la altura y la coordenada vertical, por su alto. Dividir todo por `100` produciría una caja con posición y altura incorrectas. Aunque cada número normalizado esté entre `0` y `1`, hay que comprobar que los límites de la caja también caben en la imagen.

## Un laboratorio pequeño y comprobable

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) contiene una imagen SVG sintética de `100 × 80` y este registro. Es un formato didáctico propio, no un archivo COCO ni un archivo de etiquetas YOLO:

```json
{
  "classes": ["receipt"],
  "images": [{
    "id": "receipt-1",
    "file": "receipt.svg",
    "width": 100,
    "height": 80,
    "labels": ["receipt"],
    "boxes": [{"classId": 0, "x": 10, "y": 20, "width": 40, "height": 20}]
  }]
}
```

La etiqueta `receipt` describe la imagen; la caja identifica la posición de la instancia. El laboratorio comprueba, entre otras cosas, que las dimensiones sean positivas, la clase exista y la caja no salga de la imagen. Después calcula su equivalente normalizado:

```javascript
export function toYolo(box, width, height) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0)
      || !validBox(box, width, height, Number.MAX_SAFE_INTEGER)) {
    throw new TypeError('invalid box or dimensions');
  }
  return [box.classId, (box.x + box.width / 2) / width, (box.y + box.height / 2) / height,
    box.width / width, box.height / height];
}
```

`validBox` es la función auxiliar del laboratorio que comprueba los límites y el identificador. Puedes ejecutar la comprobación y las pruebas desde la raíz del repositorio:

```bash
node packages/visual-datasets/check.mjs
node --test packages/visual-datasets/tests/*.test.mjs
```

La salida es `receipt-1 0 0.3 0.375 0.4 0.25`. Las pruebas cubren cajas fuera de límites, tamaños inválidos, clases desconocidas y una caja que toca los bordes derecho e inferior.

El verificador solo examina los metadatos: **no abre la imagen**, no comprueba máscaras y no sabe si el recibo está realmente dentro de la caja. Para un dataset real habría que leer las dimensiones efectivas de cada archivo y visualizar muestras con sus anotaciones superpuestas.

## Acordar las reglas antes de etiquetar

La corrección estructural no resuelve las decisiones de anotación. Por ejemplo, si un recibo está parcialmente tapado, ¿la caja rodea solo la parte visible o también la posición estimada de la parte oculta? ¿Se etiqueta un recibo muy pequeño o borroso? ¿Qué ocurre cuando hay dos objetos superpuestos?

Conviene escribir esas decisiones con ejemplos, revisar los desacuerdos entre personas y conservar una versión de las instrucciones junto con el dataset. También hay que definir las clases negativas y qué significa una imagen sin cajas: puede ser un fondo válido o un archivo aún sin etiquetar. Mezclar ambos casos puede enseñar al modelo que un objeto sin anotar es fondo.

Después de revisar las anotaciones hay otra pregunta: ¿cómo sabemos si una caja se parece a otra y si nuestro conjunto de evaluación contiene imágenes realmente nuevas? En las siguientes entregas trataremos **IoU**, limpieza y separación de datos, incluidos duplicados y fotografías casi idénticas.
