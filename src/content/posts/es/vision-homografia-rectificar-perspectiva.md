---
id: "P136-PERSPECTIVE"
title: "Homografías y perspectiva: cómo enderezar la imagen de un documento plano"
published: "2026-11-27T15:00:00Z"
locale: "es"
translationKey: "vision-homography-perspective-rectification"
slug: "vision-homografia-rectificar-perspectiva"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "P136-CONTOURS"]
description: "Relaciona las cuatro esquinas de un documento con un rectángulo y comprueba la transformación con OpenCV.js."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "image-processing", "geometry"]
---

Al fotografiar una hoja desde un ángulo, sus bordes paralelos pueden parecer convergentes y el texto de una parte puede verse más pequeño. Recortar el rectángulo que la rodea no corrige esa deformación: conserva la perspectiva de la fotografía.

Si la hoja es aproximadamente plana y conocemos sus cuatro esquinas, podemos proyectarla sobre un rectángulo. Eso es lo que hace una **transformación de perspectiva**. No busca las esquinas por nosotros ni recupera detalles que la cámara no capturó, pero puede hacer más cómoda la lectura y preparar la imagen para otras etapas.

En la entrega sobre [contornos](/posts/vision-contornos-areas-rectangulos-opencv) aprendimos a localizar y medir formas en una máscara. Aquí partiremos de cuatro esquinas ya conocidas para concentrarnos en la geometría; detectar automáticamente la hoja es un problema aparte.

## De un cuadrilátero a un rectángulo

Imagina que hemos identificado los puntos `A`, `B`, `C` y `D` en la fotografía. Queremos que correspondan, respectivamente, a las cuatro esquinas de la imagen de salida:

```text
Fotografía, origen               Imagen rectificada, destino

       A────────B                A'────────────B'
      /          \               │              │
     /            \              │              │
    D──────────────C             D'────────────C'

A ↔ A'   B ↔ B'   C ↔ C'   D ↔ D'
```

El esquema es ilustrativo. En el código usaremos el orden superior izquierda, superior derecha, inferior derecha e inferior izquierda, tanto en origen como en destino. Las correspondencias son fundamentales: si asignamos `A` a la esquina equivocada, el programa transformará la imagen según esa asignación, aunque el resultado no sea el que queríamos.

En una imagen de salida de ancho `W` y alto `H`, las coordenadas de sus esquinas son `(0, 0)`, `(W - 1, 0)`, `(W - 1, H - 1)` y `(0, H - 1)`. Restamos uno porque los índices de píxel empiezan en cero.

## Qué hace una homografía

Una **homografía** relaciona puntos de un plano con puntos de otro mediante una matriz `3 × 3`. Si un punto del origen es `(x, y)`, sus coordenadas transformadas `(x', y')` se obtienen así:

```text
w  = h31·x + h32·y + h33
x' = (h11·x + h12·y + h13) / w
y' = (h21·x + h22·y + h23) / w
```

La división por `w` permite representar cambios de perspectiva que una transformación afín general no puede expresar. La matriz se define hasta un factor de escala: multiplicar todos sus elementos por el mismo número distinto de cero representa la misma relación de puntos.

Para calcular una transformación entre cuadriláteros, `getPerspectiveTransform` usa cuatro pares de puntos correspondientes. Los puntos deben estar en posición válida: por ejemplo, cuatro puntos colineales no definen un cuadrilátero que podamos convertir en un rectángulo. La [introducción de OpenCV a las homografías](https://docs.opencv.org/4.x/d9/dab/tutorial_homography.html) explica su relación con superficies planas y otros usos.

## Elegir el tamaño y el orden de salida

La transformación necesita un ancho y un alto de salida. Podemos escogerlos según el uso: un tamaño conocido para tarjetas de una clase concreta, o una estimación basada en las longitudes de los lados observados. La proporción elegida influye en la forma final: si forzamos una hoja ancha a un rectángulo demasiado estrecho, el contenido se verá comprimido.

Para conservar una proporción física correcta necesitamos información fiable sobre el documento o su geometría; cuatro esquinas observadas por sí solas no nos dicen que el documento original era, por ejemplo, A4. La salida tampoco gana detalle real por elegir muchos más píxeles que los presentes en la fotografía.

El orden requiere cuidado. Ordenar cuatro puntos únicamente por su coordenada vertical puede equivocarse si el documento está muy girado. Una comprobación de convexidad y sentido del recorrido ayuda a descartar algunas entradas inválidas, pero no demuestra que los puntos sean las esquinas del documento ni cuál debe ser la esquina superior izquierda.

## Cómo se calcula cada píxel de salida

`warpPerspective` utiliza la matriz de transformación para remuestrear la imagen. Habitualmente trabaja desde cada posición de destino hacia la posición correspondiente de origen, para evitar dejar huecos por posiciones de salida que nadie haya rellenado. Si esa posición de origen cae entre píxeles, necesitamos una regla de **interpolación**.

El laboratorio usa **vecino más próximo** (`INTER_NEAREST`) para que los valores pequeños del ejemplo sean fáciles de comprobar. En una fotografía, la interpolación lineal puede dar un aspecto más suave, aunque modifica valores y no siempre es la mejor elección. Para una máscara de etiquetas discretas suele interesar vecino más próximo, porque no inventa categorías intermedias.

Si la posición calculada queda fuera de la imagen, también hay que decidir qué valor utilizar. Nuestro ejemplo establece borde constante negro. La [guía de transformaciones geométricas de OpenCV.js](https://docs.opencv.org/4.x/dd/d52/tutorial_js_geometric_transformations.html) documenta `getPerspectiveTransform`, `warpPerspective` y sus opciones.

## Laboratorio: rectificar una cuadrícula

El [laboratorio de visión](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) contiene esta función. Usa `cv` y la promesa `ready` de las entregas anteriores. Recibe una imagen gris de ocho bits y cuatro esquinas ordenadas:

```javascript
export async function rectifyGray(pixels, width, height, corners, outWidth, outHeight) {
  if (![width, height, outWidth, outHeight].every(n => Number.isInteger(n) && n >= 2)
      || !Array.isArray(pixels) || pixels.length !== width * height
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)
      || !Array.isArray(corners) || corners.length !== 4
      || corners.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)
        || p[0] < 0 || p[0] > width - 1 || p[1] < 0 || p[1] > height - 1)) {
    throw new TypeError('invalid image, output dimensions or corners');
  }
  const turns = corners.map((a, i) => {
    const b = corners[(i + 1) % 4], c = corners[(i + 2) % 4];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  });
  if (!turns.every(turn => turn > 0)) {
    throw new TypeError('corners must form a convex clockwise quadrilateral');
  }
  await ready;
  const src = cv.matFromArray(height, width, cv.CV_8UC1, pixels);
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat());
  const to = cv.matFromArray(4, 1, cv.CV_32FC2,
    [0, 0, outWidth - 1, 0, outWidth - 1, outHeight - 1, 0, outHeight - 1]);
  const matrix = cv.getPerspectiveTransform(from, to), dst = new cv.Mat();
  try {
    cv.warpPerspective(src, dst, matrix, new cv.Size(outWidth, outHeight),
      cv.INTER_NEAREST, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
    return Array.from(dst.data);
  } finally { dst.delete(); matrix.delete(); to.delete(); from.delete(); src.delete(); }
}
```

Los productos cruzados de `turns` comprueban que el recorrido es convexo y horario en las coordenadas de imagen, donde `y` crece hacia abajo. Esa comprobación rechaza puntos cruzados o alineados en este ejemplo, pero no determina si la primera esquina es la correcta. Hay que establecer esa correspondencia antes de llamar a la función.

Probemos con un trapecio de `5 × 5`. Marcamos sus cuatro esquinas con intensidades distintas para comprobar su posición después de transformarlo:

```javascript
const pixels = Array(25).fill(0);
pixels[1] = 40;  // (1, 0)
pixels[3] = 80;  // (3, 0)
pixels[24] = 120; // (4, 4)
pixels[20] = 160; // (0, 4)

const result = await rectifyGray(
  pixels, 5, 5, [[1, 0], [3, 0], [4, 4], [0, 4]], 5, 5,
);
console.log([result[0], result[4], result[24], result[20]]);
// [40, 80, 120, 160]
```

Esta prueba verifica las correspondencias en las esquinas, no la calidad de un escáner completo. Otra prueba comprueba que una transformación identidad conserva una cuadrícula pequeña; las demás rechazan tamaños y cuadriláteros inválidos. Para ejecutarlas desde la raíz del repositorio de ejemplos:

```bash
pnpm install --frozen-lockfile --ignore-scripts
node --test packages/vision-fundamentals/tests/*.test.mjs
```

## Cuándo no basta con enderezar

Una hoja arrugada o curvada no es un único plano, por lo que una sola homografía no corregirá toda su superficie. Una lente con distorsión notable puede necesitar calibración; los reflejos y el desenfoque seguirán presentes tras la transformación. Si una esquina está oculta, el resultado dependerá de cómo se estime su posición.

Además, un cuadrilátero correcto geométricamente no tiene por qué ser el documento. Antes de automatizar el proceso, conviene probar la detección y la rectificación juntas con fotografías representativas y revisar tanto las esquinas como la imagen final. La siguiente pieza del laboratorio será precisamente conectar esas etapas y comprobarlas con un documento fotografiado.
