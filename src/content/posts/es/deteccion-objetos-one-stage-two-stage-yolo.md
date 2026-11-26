---
id: "P139-ARCHITECTURES"
title: "Detectores de una y dos etapas: qué ocurre antes de obtener una caja"
published: "2026-11-28T05:00:00Z"
locale: "es"
translationKey: "object-detection-one-stage-two-stage-yolo"
slug: "deteccion-objetos-one-stage-two-stage-yolo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-ANNOTATIONS", "P139-NMS"]
description: "Compara propuestas de región y predicciones densas, y decodifica un ejemplo de cuadrícula sin confundirlo con una versión concreta de YOLO."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "object-detection", "yolo", "deep-learning"]
---

Una aplicación necesita localizar varias piezas en una fotografía, no solo decidir si hay alguna pieza. Para cada objeto espera una posición y una categoría. Distintas familias de detectores organizan esa búsqueda de maneras diferentes.

Dos enfoques conocidos son los detectores **de dos etapas**, que primero generan regiones candidatas y luego las clasifican y refinan, y los **de una etapa**, que producen predicciones de detección de forma más directa a partir de características de la imagen. Estas categorías ayudan a entender el diseño, pero no bastan para predecir la velocidad o la calidad de una implementación concreta.

## Clasificar una imagen no es localizar objetos

Un clasificador puede responder «la imagen contiene una pieza». Un detector añade cajas y clases para instancias individuales, junto con puntuaciones que permiten ordenar o filtrar candidatos:

```text
clasificación: imagen → clase o clases de la imagen

detección:     imagen → caja A + clase + puntuación
                      → caja B + clase + puntuación
                      → ...
```

Los artículos sobre [cajas y anotaciones](/posts/datasets-visuales-clases-cajas-mascaras) e [IoU](/posts/datasets-visuales-intersection-over-union-iou) explican cómo representar y comparar esas posiciones. La salida no es necesariamente definitiva: puede requerir filtrado o [NMS](/posts/deteccion-objetos-nms-cajas-redundantes), según el modelo.

## Dos etapas: proponer regiones y refinarlas

En un detector de dos etapas, la primera etapa propone regiones que podrían contener objetos. La segunda examina características asociadas a esas regiones y predice clases y ajustes de caja.

```text
imagen → backbone → mapas de características
                         │
                         ├→ propuestas de regiones
                         │          ↓
                         └────→ características por región → clase y caja refinada
```

**Faster R-CNN** es un ejemplo clásico: introduce una *Region Proposal Network* que comparte características convolucionales con el detector. El [artículo original](https://arxiv.org/abs/1506.01497) describe ese mecanismo y sus experimentos.

«Dos etapas» describe cómo se organiza la predicción, no que haya que ejecutar dos modelos completamente separados ni que la primera etapa entregue siempre cajas correctas. Una propuesta omitida puede dificultar que la segunda etapa recupere ese objeto; una mala clasificación o un mal ajuste también pueden producir errores.

## Una etapa: predicciones densas

En muchos detectores de una etapa, las cabezas de detección trabajan directamente sobre mapas de características y producen candidatos de posición y clase en múltiples ubicaciones. Algunas arquitecturas usan **anchors**, cajas de referencia que se ajustan; otras son **anchor-free** y emplean otra representación. En ambos casos hay que consultar la implementación para saber cómo se asignan ejemplos durante el entrenamiento y cómo se decodifican las salidas.

El [YOLO original](https://arxiv.org/abs/1506.02640) planteó la detección como una predicción conjunta de cajas y clases sobre la imagen completa. La familia ha evolucionado: no todas sus versiones usan los mismos anchors, campos de salida o estrategias de postprocesado. Por ejemplo, la [documentación de arquitectura de Ultralytics](https://docs.ultralytics.com/guides/yolo-architecture/) describe cabezas modernas distintas de las versiones anteriores.

**RetinaNet** es otro detector de una etapa; su [artículo sobre focal loss](https://arxiv.org/abs/1708.02002) aborda el desequilibrio entre numerosos candidatos de fondo y objetos. Un mapa denso ofrece muchas oportunidades para localizar objetos, pero también plantea la necesidad de manejar negativos y predicciones redundantes.

## Un ejemplo didáctico de cuadrícula

Para entender una posible codificación, imaginemos una cuadrícula `2 × 2` sobre una imagen de `100 × 50`. Una celda contiene un candidato cuyo centro está a mitad de la celda superior derecha:

```text
               imagen de 100 × 50 píxeles
             x=0          x=50        x=100
           ┌──────────────┬──────────────┐ y=0
           │              │      ●       │
           ├──────────────┼──────────────┤ y=25
           │              │              │
           └──────────────┴──────────────┘ y=50

● centro en (75, 12,5)
```

Nuestro ejemplo recibe la columna y fila de la celda, desplazamientos `dx` y `dy` relativos a ella, y ancho y alto relativos a toda la imagen. Si `col=1`, `row=0`, `dx=0,5` y `dy=0,5`:

```text
centro_x = (col + dx) / tamaño_cuadrícula × ancho_imagen  = 75
centro_y = (row + dy) / tamaño_cuadrícula × alto_imagen   = 12,5
```

Con ancho relativo `0,2` y alto relativo `0,4`, la caja mide `20 × 20` píxeles. Sus esquinas son `[65, 2,5, 85, 22,5]` en formato `[x1, y1, x2, y2]`.

Para ilustrar una puntuación combinada, multiplicaremos `objectness = 0,8` por una puntuación condicional de clase `0,75`: obtenemos `0,6`. **Este contrato es inventado para el ejercicio**: no es la salida de una versión concreta de YOLO y no demuestra que la puntuación resultante esté calibrada. En un modelo real hay que seguir su documentación y su código de inferencia.

## Laboratorio: decodificar sin entrenar un detector

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye `decodeToyGrid`, una función que valida y convierte esa representación a coordenadas de imagen:

```javascript
export function decodeToyGrid(candidate, gridSize, imageWidth, imageHeight) {
  if (!candidate || ![gridSize,imageWidth,imageHeight].every(n => Number.isInteger(n) && n > 0)) {
    throw new TypeError('invalid grid or image size');
  }
  const {col,row,dx,dy,width,height,objectness,classProbability} = candidate;
  if (![col,row].every(n => Number.isInteger(n) && n >= 0 && n < gridSize)
      || ![dx,dy].every(n => Number.isFinite(n) && n >= 0 && n < 1)
      || ![width,height].every(n => Number.isFinite(n) && n > 0 && n <= 1)
      || ![objectness,classProbability].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
    throw new TypeError('invalid candidate');
  }
  const cx = (col + dx) / gridSize * imageWidth;
  const cy = (row + dy) / gridSize * imageHeight;
  const w = width * imageWidth, h = height * imageHeight;
  return {box: [cx-w/2, cy-h/2, cx+w/2, cy+h/2], score: objectness * classProbability};
}
```

Podemos verificar el candidato anterior:

```javascript
const result = decodeToyGrid({
  col:1, row:0, dx:0.5, dy:0.5, width:0.2, height:0.4,
  objectness:0.8, classProbability:0.75,
}, 2, 100, 50);
// result.box = [65, 2.5, 85, 22.5]
// result.score ≈ 0.6
```

Una caja puede salir parcialmente de la imagen. La función conserva esas coordenadas para hacer visible el caso; recortar al borde (*clipping*) es una decisión posterior que debe coordinarse con la representación y la evaluación utilizadas. Las pruebas cubren el cálculo, esa salida fuera de límites y entradas inválidas:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

El laboratorio no ejecuta una red, no aprende parámetros ni localiza objetos en fotografías. Su propósito es hacer explícita la relación entre cuadrícula, coordenadas y puntuación.

## Qué comparar al elegir un detector

Una etapa frente a dos etapas no establece una clasificación universal de «rápido» y «preciso». La resolución, el backbone, el número de candidatos, la implementación, la cuantización y el hardware afectan al resultado. También importa si medimos solo la red o incluimos preprocesado, transferencia de datos y postprocesado.

Compara modelos con el mismo conjunto de test y un protocolo de [precision, recall y AP](/posts/deteccion-objetos-average-precision-map) documentado. Revisa por separado los objetos pequeños, las clases poco frecuentes y las escenas donde varios objetos se solapan. Un promedio global puede ocultar fallos en la situación que más importa a la aplicación.

La siguiente pieza práctica será ajustar un detector sobre clases sencillas y medir sus predicciones. Para que esa comparación sea útil, habrá que preservar un test independiente y registrar tanto el modelo como los datos y parámetros utilizados.
