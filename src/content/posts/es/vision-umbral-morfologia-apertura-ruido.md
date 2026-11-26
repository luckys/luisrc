---
id: "P136-MORPHOLOGY"
title: "Umbrales y morfología: cómo limpiar una máscara sin perder de vista sus límites"
published: "2026-11-27T13:00:00Z"
locale: "es"
translationKey: "vision-threshold-morphology-opening-noise"
slug: "vision-umbral-morfologia-apertura-ruido"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "P136-KERNELS"]
description: "Transforma una imagen en una máscara binaria y observa cómo la apertura elimina puntos aislados y puede borrar detalles importantes."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "image-processing", "segmentation"]
---

Imagina que quieres localizar una hoja blanca sobre una mesa oscura. Puedes empezar separando los píxeles claros de los oscuros. El problema aparece cuando un reflejo en la mesa también es blanco, o cuando la sombra de una mano oscurece parte de la hoja: un único número no sabe qué es una hoja.

En este artículo convertiremos una imagen en una **máscara binaria** y veremos cómo una operación morfológica puede eliminar un punto aislado. Usaremos una cuadrícula pequeña para entender qué ocurre y por qué limpiar una máscara también puede eliminar información útil.

Partimos de los [píxeles y canales](/posts/vision-imagen-pixeles-canales-histogramas) y de los [filtros espaciales](/posts/vision-filtros-espaciales-kernels-bordes). El objetivo ahora no es encontrar bordes, sino decidir qué píxeles pertenecen a una región que nos interesa.

## De intensidades a una máscara

En una imagen gris de ocho bits, cada píxel tiene una intensidad entre `0` y `255`. Una **umbralización** (*thresholding*) binaria compara cada intensidad con un límite y produce dos valores. Con `THRESH_BINARY` de OpenCV:

```text
intensidad > umbral   → 255 (blanco, región seleccionada)
intensidad ≤ umbral   →   0 (negro, fondo)
```

Si el umbral es `128`, un píxel con valor `128` queda negro y otro con `129` queda blanco. La comparación es estrictamente mayor: el valor igual al umbral pertenece al fondo. La [documentación de OpenCV](https://docs.opencv.org/4.x/d7/d4d/tutorial_py_thresholding.html) describe esta y otras variantes.

La máscara no contiene la probabilidad de que un píxel sea parte del objeto: `255` solo indica que ha cumplido nuestra condición. Tampoco distingue una hoja de un reflejo si ambos superan el umbral.

## Un ejemplo que podemos seguir a mano

En esta imagen `7 × 7` hay un bloque claro, un punto aislado de intensidad `129` y otro de intensidad `128`. El resto vale `0`:

```text
Entrada                        Después de threshold(128)
129   0   0   0   0   0   0     1 0 0 0 0 0 0
  0   0   0   0   0   0   0     0 0 0 0 0 0 0
  0   0 255 255 255   0   0     0 0 1 1 1 0 0
  0   0 255 255 255   0   0     0 0 1 1 1 0 0
  0   0 255 255 255   0   0     0 0 1 1 1 0 0
  0   0   0   0   0   0   0     0 0 0 0 0 0 0
  0   0   0   0   0   0 128     0 0 0 0 0 0 0
```

En la máscara escribimos `1` para abreviar `255` y `0` para negro. Hay diez píxeles blancos: los nueve del bloque y el punto aislado. El `128` se descarta porque no supera el umbral.

Ahora bien, ¿qué hacemos con el punto aislado si sabemos que no nos interesa? Una opción es aplicar **morfología matemática**, que modifica las regiones según su forma y su vecindad.

## Erosión y dilatación

Las operaciones morfológicas usan un **elemento estructurante** (*structuring element*) para recorrer la máscara. En este ejemplo es un cuadrado de `3 × 3`:

```text
1 1 1
1 1 1
1 1 1
```

Con este cuadrado y considerando el blanco como región de interés:

- La **erosión** mantiene blanco un píxel si todas las posiciones cubiertas por el cuadrado son blancas. Las regiones blancas se reducen y los puntos aislados desaparecen.
- La **dilatación** pone blanco un píxel si al menos una posición cubierta por el cuadrado es blanca. Las regiones blancas se expanden y pueden llegar a unirse.

Estas reglas describen el elemento cuadrado de este ejemplo. Cambiar su forma o tamaño cambia el vecindario que participa en la operación. En los bordes también importa qué valores se asignan al exterior de la imagen.

## Apertura: erosionar y después dilatar

La **apertura** (*opening*) aplica primero erosión y después dilatación con el mismo elemento estructurante. Con nuestra máscara, el resultado es:

```text
Máscara inicial          Después de erosionar     Después de dilatar
1 0 0 0 0 0 0            0 0 0 0 0 0 0           0 0 0 0 0 0 0
0 0 0 0 0 0 0            0 0 0 0 0 0 0           0 0 0 0 0 0 0
0 0 1 1 1 0 0            0 0 0 0 0 0 0           0 0 1 1 1 0 0
0 0 1 1 1 0 0            0 0 0 1 0 0 0           0 0 1 1 1 0 0
0 0 1 1 1 0 0            0 0 0 0 0 0 0           0 0 1 1 1 0 0
0 0 0 0 0 0 0            0 0 0 0 0 0 0           0 0 0 0 0 0 0
0 0 0 0 0 0 0            0 0 0 0 0 0 0           0 0 0 0 0 0 0
```

El punto aislado desaparece en la erosión porque no tiene vecinos blancos que completen el cuadrado. En el bloque solo sobrevive su píxel central. La dilatación expande ese píxel y reconstruye el bloque de `3 × 3`, pero no puede recuperar el punto que ya desapareció.

Esto no significa que la apertura reconstruya siempre la forma original. Una línea fina, una letra pequeña o una esquina estrecha también pueden desaparecer o cambiar. Si ese detalle es justo lo que queremos detectar, eliminarlo sería un error, no una mejora.

El orden contrario, dilatación seguida de erosión, se llama **cierre** (*closing*) y puede ayudar a cerrar pequeños huecos oscuros o unir interrupciones. También modifica las formas y debe comprobarse con datos representativos. La [guía de operaciones morfológicas de OpenCV](https://docs.opencv.org/4.x/d9/d61/tutorial_py_morphological_ops.html) muestra ambas operaciones.

## Laboratorio con OpenCV.js

La siguiente función forma parte del [laboratorio de visión](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals). Como en los artículos anteriores, `cv` es OpenCV.js y `ready` espera a que termine su inicialización. La función recibe los píxeles grises en orden de filas y devuelve las dos máscaras:

```javascript
export async function thresholdAndOpen(pixels, width, height, threshold) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(pixels) || pixels.length !== width * height
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)
      || !Number.isInteger(threshold) || threshold < 0 || threshold > 255) {
    throw new TypeError('invalid grayscale image or threshold');
  }
  await ready;
  const src = cv.matFromArray(height, width, cv.CV_8UC1, pixels);
  const binary = new cv.Mat(), opened = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  try {
    cv.threshold(src, binary, threshold, 255, cv.THRESH_BINARY);
    cv.morphologyEx(binary, opened, cv.MORPH_OPEN, kernel, new cv.Point(-1, -1),
      1, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
    return {binary: Array.from(binary.data), opened: Array.from(opened.data)};
  } finally { kernel.delete(); opened.delete(); binary.delete(); src.delete(); }
}
```

`MORPH_OPEN` realiza la erosión y la dilatación. El código establece explícitamente que el exterior es negro: esto influye en objetos que tocan el borde. Además, copia los resultados a arrays antes de liberar las matrices de OpenCV en `finally`.

Puedes reproducir el ejemplo y comprobar los valores:

```javascript
const pixels = Array(49).fill(0);
pixels[0] = 129;
pixels[48] = 128;
for (let y = 2; y <= 4; y++) {
  for (let x = 2; x <= 4; x++) pixels[y * 7 + x] = 255;
}

const {binary, opened} = await thresholdAndOpen(pixels, 7, 7, 128);
console.log(binary.filter(value => value === 255).length); // 10
console.log(opened.filter(value => value === 255).length); // 9
```

Las pruebas del laboratorio verifican también que el punto de `129` desaparece, que el bloque permanece y que las entradas incorrectas se rechazan. Para ejecutarlas desde la raíz del repositorio de ejemplos:

```bash
pnpm install --frozen-lockfile
node --test packages/vision-fundamentals/tests/*.test.mjs
```

## Elegir el umbral y la polaridad

El ejemplo selecciona píxeles claros. Si queremos trabajar con texto oscuro sobre papel claro, quizá interese invertir la máscara para que las letras sean blancas. Con `THRESH_BINARY_INV`, la condición se invierte: los valores que no superan el umbral pasan a blanco. Lo importante es saber qué representa el blanco antes de aplicar morfología.

Un umbral global compara todos los píxeles con el mismo valor. Puede funcionar con iluminación uniforme, pero una sombra puede hacer que una parte del objeto termine en el fondo. Existen alternativas como el **umbral adaptativo**, que calcula límites según zonas de la imagen, y el **método de Otsu**, que estima un umbral global a partir de la distribución de intensidades. Ninguno garantiza una segmentación correcta en todas las imágenes.

Al evaluar una solución, conviene probar fotografías con distintas luces, tamaños, fondos y objetos cercanos al borde. No basta con contar los puntos eliminados: también hay que observar si se conservan las letras, líneas o detalles que necesita la siguiente etapa.

## De la máscara a los contornos

Una máscara puede servir como entrada para buscar contornos, medir regiones o preparar un documento para su rectificación:

```text
Imagen → escala de grises → umbral → máscara → apertura opcional → contornos
```

Cada flecha introduce decisiones. El umbral determina qué se selecciona; la apertura puede quitar puntos aislados, pero también detalles; y los contornos que obtengamos dependerán de ambas. En el siguiente paso estudiaremos cómo localizar esas formas y qué información podemos extraer de ellas.
