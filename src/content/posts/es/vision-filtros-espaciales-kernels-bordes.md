---
id: "P136-KERNELS"
title: "Filtros espaciales y bordes: qué calcula un kernel en OpenCV"
published: "2026-11-27T12:00:00Z"
locale: "es"
translationKey: "vision-spatial-filters-kernels-edges"
slug: "vision-filtros-espaciales-kernels-bordes"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P085", "P135-PIXELS"]
description: "Aplica un kernel Sobel a una imagen pequeña y observa el signo de la respuesta y el efecto de los bordes."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "image-processing", "edges"]
---

Una imagen uniforme no contiene un cambio de intensidad en su interior. Sin embargo, un filtro puede dibujarle un borde alrededor si trata todo lo que queda fuera como negro. El resultado depende tanto del kernel como de la regla utilizada en los límites de la imagen.

En la [introducción a píxeles](/posts/vision-imagen-pixeles-canales-histogramas) representamos una imagen como una cuadrícula. Ahora aplicaremos un filtro a vecindarios de esa cuadrícula y veremos cómo conservar respuestas negativas en OpenCV.

## Un kernel combina píxeles vecinos

Un **kernel** es una matriz pequeña de pesos. Para obtener una salida en una posición, colocamos el kernel sobre un vecindario de la imagen, multiplicamos cada píxel por el peso correspondiente y sumamos los resultados. Repetimos la operación al desplazar el kernel.

Usaremos un kernel Sobel horizontal de `3 × 3`:

```text
Imagen, vecindario          Kernel Sobel X
  0    0  100               -1   0   1
  0    0  100               -2   0   2
  0    0  100               -1   0   1
```

En el píxel central, la suma es `100 + 200 + 100 = 400`: a la derecha hay mayor intensidad que a la izquierda. Si invertimos el patrón, la respuesta central es `-400`. El signo conserva información sobre la dirección del cambio; el valor absoluto conserva su magnitud, pero pierde ese signo.

Un filtro Sobel aproxima una derivada y combina información de varias filas. Su respuesta no es un diagnóstico de que exista un objeto ni una línea perfecta: ruido, textura y cambios de iluminación también pueden generar respuestas. Para construir un detector completo pueden añadirse suavizado, umbrales u otras etapas, que deben evaluarse para la imagen y tarea concretas.

## Correlación y convolución: el giro del kernel importa

A menudo se habla de «convolución» para describir esta operación. Matemáticamente, la convolución invierte el kernel respecto a ambos ejes antes de aplicarlo; la **correlación cruzada** lo aplica sin ese giro. Para un kernel simétrico pueden coincidir, pero para un kernel direccional como este el signo puede cambiar.

`filter2D` de OpenCV calcula correlación con el kernel proporcionado, como aclara la [documentación oficial](https://docs.opencv.org/4.13.0/da/dc5/group__gapi__filters.html). El artículo sobre [convolución y correlación en CNN](/posts/cnn-convolution-kernel-cross-correlation) desarrolla la diferencia con otro ejemplo.

## Qué ocurre en los bordes

Al centrar un kernel en una esquina faltan píxeles fuera de la imagen. La biblioteca necesita una política para esos valores. En el laboratorio comparamos:

- **Relleno constante cero:** trata el exterior como intensidad `0`.
- **Réplica:** prolonga el valor del píxel más cercano del borde.

Para una imagen `3 × 3` cuyos nueve píxeles valen `100`, OpenCV devuelve estas respuestas con el mismo kernel:

```text
Borde replicado       Exterior a cero
  0    0    0           300   0  -300
  0    0    0           400   0  -400
  0    0    0           300   0  -300
```

Con réplica no hay cambio de intensidad ni dentro ni al prolongar el borde. Con ceros aparece una transición artificial entre `100` y el exterior. Ninguna política es correcta para todos los casos: debe elegirse según el significado de la imagen y comprobarse en sus límites.

## Por qué necesitamos una salida con signo

Los píxeles de entrada son enteros sin signo entre `0` y `255`, pero la suma de productos puede ser negativa o superar `255`. Guardar directamente el resultado en un tipo sin signo de 8 bits puede recortar o saturar valores y perder la dirección del borde.

El ejemplo usa `CV_16S`, que representa enteros con signo de 16 bits y es suficiente para este kernel y esta entrada concreta. Para mostrar un gradiente en pantalla se puede calcular y escalar una magnitud, pero conviene conservar el resultado original si después se necesita el signo. La [guía de Sobel de OpenCV](https://docs.opencv.org/4.12.0/d2/d2c/tutorial_sobel_derivatives.html) muestra esta separación entre cálculo y visualización.

## Laboratorio con OpenCV.js

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) añade `sobelX` al inspector de la serie. La función utiliza `cv` y la promesa `ready` inicializados en la primera entrega; recibe una imagen gris de 8 bits en orden de filas:

```javascript
export async function sobelX(pixels, width, height, border) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(pixels) || pixels.length !== width * height
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)
      || !['zero', 'replicate'].includes(border)) {
    throw new TypeError('invalid grayscale image or border mode');
  }
  await ready;
  const src = cv.matFromArray(height, width, cv.CV_8UC1, pixels);
  const kernel = cv.matFromArray(3, 3, cv.CV_32FC1, [-1,0,1, -2,0,2, -1,0,1]);
  const dst = new cv.Mat();
  try {
    const mode = border === 'zero' ? cv.BORDER_CONSTANT : cv.BORDER_REPLICATE;
    cv.filter2D(src, dst, cv.CV_16S, kernel, new cv.Point(-1, -1), 0, mode);
    return Array.from(dst.data16S);
  } finally { dst.delete(); kernel.delete(); src.delete(); }
}
```

Con las dependencias preparadas mediante **pnpm**, ejecuta desde la raíz del monorepo:

```bash
pnpm --filter @luisrc-examples/vision-fundamentals test
```

Las pruebas comprueban las respuestas centrales positiva y negativa, el efecto de ambas políticas de borde y el rechazo de entradas inválidas. No muestran todavía una imagen en pantalla ni localizan un documento. El laboratorio devuelve los valores firmados en un array para que podamos examinarlos antes de cualquier normalización.

Como ejercicio, cambia en una copia la imagen para que la transición vaya de arriba abajo y observa la respuesta del kernel horizontal. Después diseña una prueba con un kernel vertical y documenta qué cambia. En las siguientes entregas combinaremos estas ideas con umbrales, morfología y contornos antes de rectificar un documento.
