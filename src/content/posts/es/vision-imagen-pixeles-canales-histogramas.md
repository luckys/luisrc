---
id: "P135-PIXELS"
title: "Píxeles, canales e histogramas: cómo representa una imagen el ordenador"
published: "2026-11-26T20:00:00Z"
locale: "es"
translationKey: "computer-vision-pixels-channels-histograms"
slug: "vision-imagen-pixeles-canales-histogramas"
draft: true
status: "draft"
level: "principiante"
prerequisites: ["P002"]
description: "Construye una imagen RGB pequeña con OpenCV.js y observa canales, escala de grises e histogramas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "images", "fundamentals"]
---

Una imagen aparece roja en una aplicación y azul en otra. El archivo no necesariamente está dañado: puede que una biblioteca interprete el primer canal como rojo y otra lo interprete como azul.

Antes de detectar objetos o entrenar una red, conviene saber qué valores recibe el programa y en qué orden. Construiremos una imagen diminuta y usaremos OpenCV.js para observar sus canales, convertirla a grises y contar sus valores.

## Una imagen es una cuadrícula de muestras

Una imagen rasterizada tiene una anchura y una altura en **píxeles**. Cada posición contiene uno o varios valores, según la representación. Una imagen RGB almacena habitualmente tres canales: rojo, verde y azul. En una representación con 8 bits sin signo por canal, cada valor entero va de `0` a `255`.

Nuestra imagen ficticia tiene 3 columnas y 2 filas. Cada celda muestra sus componentes RGB:

```text
             x=0             x=1             x=2
y=0       (255,0,0)       (0,255,0)       (0,0,255)
             rojo            verde            azul

y=1      (255,255,255)     (0,0,0)        (255,0,0)
             blanco          negro            rojo
```

El origen habitual de una imagen en memoria está arriba a la izquierda: `x` aumenta hacia la derecha e `y` hacia abajo. En muchos arrays se accede por `[fila, columna, canal]`, es decir, `[y, x, canal]`. Comprueba la convención concreta de cada API antes de intercambiar coordenadas.

La resolución de esta imagen es `3 × 2 = 6` píxeles. Sus datos RGB sin comprimir ocupan `3 × 2 × 3 = 18` bytes para valores de 8 bits, sin contar metadatos ni estructuras adicionales. Un archivo PNG o JPEG no tiene por qué ocupar esa cantidad: el formato puede aplicar compresión y almacenar otros datos.

## RGB y BGR contienen los mismos canales en distinto orden

El rojo puro es `(255, 0, 0)` en RGB. Si una función espera BGR, ese mismo color se expresa `(0, 0, 255)`. Interpretar una tupla sin conocer su orden puede intercambiar rojo y azul.

OpenCV utiliza BGR en numerosos flujos de lectura de imagen, pero no debes asumir que todos sus datos llegan en ese orden. En OpenCV.js, por ejemplo, una entrada procedente de un canvas puede tener canales RGBA. En nuestro laboratorio construimos explícitamente un `Mat` RGB y aplicamos `COLOR_RGB2BGR`; no estamos leyendo un archivo ni un canvas.

## Convertir a grises no es elegir un solo canal

Una imagen en **escala de grises** almacena una intensidad por píxel. La conversión habitual combina los canales con pesos distintos. Para nuestros valores de entrada, OpenCV produce aproximadamente `76` para rojo puro, `150` para verde y `29` para azul; blanco da `255` y negro `0`.

```text
RGB       rojo   verde   azul   blanco  negro   rojo
gris       76     150     29      255      0      76
```

La conversión reduce tres valores a uno y pierde información de color. Dos colores distintos pueden producir intensidades similares. Los resultados concretos dependen de la conversión, del tipo de datos y del redondeo; no equivalen automáticamente a una medición física de luz.

## Un histograma cuenta valores, no posiciones

Un **histograma** agrupa píxeles por valor. Para el canal rojo de nuestra imagen hay tres píxeles con `R = 255` y tres con `R = 0`; los demás valores tienen frecuencia cero.

```text
Frecuencia en canal rojo
valor   0 │ ███  3 píxeles
valor 255 │ ███  3 píxeles
```

El histograma no dice dónde están esos píxeles. Si cambiamos su posición sin cambiar sus valores, seguirá siendo el mismo aunque la imagen se vea diferente. También hay que distinguir el conteo bruto de un histograma normalizado antes de comparar imágenes de tamaños distintos.

La [documentación de OpenCV sobre histogramas](https://docs.opencv.org/4.x/d8/dbc/tutorial_histogram_calculation.html) explica la selección de canales, bins y rangos. En el ejercicio usamos 256 bins para el intervalo `[0, 256)`, de modo que `255` queda incluido.

## Los histogramas separados también pierden relaciones entre canales

Hay otra pérdida menos evidente. Considera dos imágenes RGB de cuatro píxeles: la primera tiene dos píxeles rojos y dos verdes; la segunda, dos amarillos y dos negros. Sus colores son distintos, pero si contamos cada canal por separado, los tres histogramas coinciden:

<img src="/assets/visuals/vision-series/histogramas-marginales.svg" alt="Dos cuadrículas de cuatro píxeles: una alterna rojo y verde y otra amarillo y negro. Ambas tienen dos valores 0 y dos valores 255 en rojo y verde, y cuatro valores 0 en azul." width="920" height="430" loading="lazy" style="width:100%;height:auto" />

En la primera imagen, rojo y verde no aparecen juntos en el mismo píxel. En la segunda sí aparecen juntos en los píxeles amarillos y faltan juntos en los negros. Los histogramas **marginales** dicen cuántas veces aparece cada valor en cada canal, pero no cómo se combinan los canales en un píxel. Tampoco conservan las posiciones.

El ejercicio [histogram-correlation.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vision-fundamentals/histogram-correlation.mjs) pasa ambas imágenes al inspector con OpenCV.js y compara los 256 bins de cada canal. Los histogramas R, G y B coinciden; al convertir a gris, los valores son `[76, 150, 76, 150]` y `[226, 0, 226, 0]`, respectivamente. Esa diferencia concreta depende de la conversión y del redondeo de OpenCV.

```bash
node --test packages/vision-fundamentals/tests/histogram-correlation.test.mjs
node packages/vision-fundamentals/histogram-correlation.mjs
```

Un histograma **conjunto** podría contar combinaciones de canales y distinguir estos colores, aunque seguiría sin conservar su ubicación. El coste crece con las dimensiones y los bins: 256 bins para cada uno de tres canales producen `256³ = 16.777.216` celdas; con cuatro bytes por celda serían 64 MiB solo para los contadores, sin estructuras adicionales. Reducir bins o utilizar una representación dispersa puede ahorrar memoria, a cambio de otras decisiones y posibles pérdidas de detalle. La [documentación de OpenCV](https://docs.opencv.org/4.x/d8/dbc/tutorial_histogram_calculation.html) distingue dimensiones, bins y rangos para histogramas multidimensionales.

## Laboratorio con OpenCV.js

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) fija OpenCV.js **4.9.0-release.3**. El siguiente código crea la matriz RGB, genera BGR y grises y calcula un histograma por canal. Copiamos los resultados a arrays de JavaScript antes de liberar los objetos de OpenCV:

```javascript
import cv from '@techstark/opencv-js';

const ready = new Promise(resolve => {
  if (cv.Mat) resolve();
  else cv.onRuntimeInitialized = () => resolve();
});

export const DEMO_RGB = Object.freeze([
  255, 0, 0,  0, 255, 0,  0, 0, 255,
  255, 255, 255,  0, 0, 0,  255, 0, 0,
]);

export async function inspectRgb(pixels, width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0
      || !Array.isArray(pixels) || pixels.length !== width * height * 3
      || pixels.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
    throw new TypeError('expected an RGB 8-bit array with matching dimensions');
  }
  await ready;
  const rgb = cv.matFromArray(height, width, cv.CV_8UC3, pixels);
  const bgr = new cv.Mat(), gray = new cv.Mat(), source = new cv.MatVector(), mask = new cv.Mat();
  try {
    cv.cvtColor(rgb, bgr, cv.COLOR_RGB2BGR);
    cv.cvtColor(rgb, gray, cv.COLOR_RGB2GRAY);
    source.push_back(rgb);
    const histogram = {};
    for (const [channel, name] of ['red', 'green', 'blue'].entries()) {
      const hist = new cv.Mat();
      try {
        cv.calcHist(source, [channel], mask, hist, [256], [0, 256], false);
        histogram[name] = Array.from(hist.data32F);
      } finally { hist.delete(); }
    }
    return {shape: [height, width, 3], rgbFirst: Array.from(rgb.data.slice(0, 3)),
            bgrFirst: Array.from(bgr.data.slice(0, 3)), gray: Array.from(gray.data), histogram};
  } finally {
    mask.delete(); source.delete(); gray.delete(); bgr.delete(); rgb.delete();
  }
}
```

Tras preparar el monorepo con **pnpm**, ejecuta desde su raíz:

```bash
pnpm --filter @luisrc-examples/vision-fundamentals test
node packages/vision-fundamentals/inspect.mjs
```

Las pruebas comprueban la forma `[2, 3, 3]`, el cambio de orden del primer píxel, los seis valores de gris, algunos bins y la suma del histograma. El programa no lee archivos ni es todavía un inspector interactivo completo. Los arrays son pequeños para poder comprobar cada valor a mano; no representan una evaluación de rendimiento de OpenCV.

## Profundidad y resolución condicionan el resultado

No todas las imágenes usan 8 bits por canal ni tres canales. Una imagen puede ser de escala de grises, incluir alfa o usar una profundidad distinta. Convertir valores de mayor profundidad a 8 bits requiere decidir cómo se escalan o recortan; reducirlos sin esa decisión puede perder diferencias relevantes.

Cambiar la resolución también modifica la información disponible. Al reducir una imagen hay que combinar o descartar muestras; al ampliarla se estiman valores nuevos mediante interpolación. En la [siguiente entrega](/posts/vision-redimensionar-imagenes-interpolacion-aspecto) compararemos esos cambios y la relación de aspecto. También puedes continuar con la [representación HSV](/posts/vision-hsv-tono-saturacion-valor-opencv).
