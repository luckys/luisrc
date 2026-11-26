---
id: "P135-HSV"
title: "HSV y OpenCV: entender el tono antes de buscar un color"
published: "2026-11-26T22:00:00Z"
locale: "es"
translationKey: "vision-hsv-hue-saturation-value-opencv"
slug: "vision-hsv-tono-saturacion-valor-opencv"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS"]
description: "Explora HSV, compara su representación con OpenCV de 8 bits y construye una máscara de rojo con dos intervalos."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "color", "images"]
---

Una regla que busca rojo funciona con una imagen, pero deja de encontrar el mismo objeto cuando cambia la luz. El color observado depende de la iluminación, la cámara y el entorno; cambiar de representación puede facilitar ciertas operaciones, pero no elimina esas variaciones.

En la [entrega sobre canales RGB](/posts/vision-imagen-pixeles-canales-histogramas) trabajamos con rojo, verde y azul. Ahora veremos **HSV**, una representación que organiza el color mediante tono, saturación y valor, y probaremos una máscara de ejemplo con OpenCV.js.

## Qué representan H, S y V

- **Hue o tono:** posición alrededor de un círculo de colores. En la representación matemática habitual, rojo está cerca de `0°`, verde de `120°` y azul de `240°`.
- **Saturation o saturación:** cuánto se separa el color de un gris de igual valor. Una saturación cero produce un color acromático.
- **Value o valor:** el máximo de los componentes RGB normalizados en esta transformación. No es una medida directa de luminancia percibida ni de iluminación física.

```text
            120° verde
              ▲
              │
  240° azul ◄─┼─► 0° / 360° rojo
              │
         círculo de tono
```

El dibujo solo indica posiciones sobre el círculo, no una distancia geométrica exacta entre ellas. El tono vuelve a comenzar al llegar a `360°`, por lo que un rojo cercano a `359°` está junto a uno cercano a `0°`.

Cuando la saturación es cero, el tono no distingue un color. Algunas representaciones almacenan un valor convencional, como `0`, pero eso no convierte un píxel blanco o gris en rojo.

## Explorar RGB y HSV

Abre el [explorador interactivo](/assets/interactive/hsv/index.html) y mueve los canales RGB. El resultado muestra el tono en grados y la saturación y el valor en porcentaje. Si los tres canales son iguales, muestra el tono como indefinido.

La visualización calcula HSV con una fórmula JavaScript y **no ejecuta OpenCV**. Se han probado sus cálculos y el comportamiento de los controles con un DOM simulado; la revisión visual y de accesibilidad en un navegador real sigue pendiente. El [código del explorador](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) está junto al laboratorio.

## Los rangos dependen de la representación

Para `COLOR_RGB2HSV` con una imagen de **8 bits**, OpenCV representa habitualmente `H` entre `0` y `179`, y `S` y `V` entre `0` y `255`. El tono se escala aproximadamente dividiendo los grados entre dos y se cuantiza. Hay otras conversiones y tipos de datos con rangos diferentes: comprueba la función exacta antes de reutilizar umbrales. La [documentación de OpenCV sobre espacios de color](https://docs.opencv.org/4.7.0/df/d9d/tutorial_py_colorspaces.html) recoge estos rangos para HSV de 8 bits.

En una ejecución de nuestro laboratorio obtuvimos:

| RGB de entrada | HSV de OpenCV, 8 bits | Máscara de ejemplo |
| --- | --- | ---: |
| `(255, 0, 0)` | `(0, 255, 255)` | 255 |
| `(0, 255, 0)` | `(60, 255, 255)` | 0 |
| `(0, 0, 255)` | `(120, 255, 255)` | 0 |
| `(255, 255, 255)` | `(0, 0, 255)` | 0 |
| `(255, 0, 8)` | `(179, 255, 255)` | 255 |

El blanco tiene `H = 0` en esta salida, pero su saturación es `0`. Por eso una máscara que mire solo el tono también podría seleccionar píxeles blancos o grises. El último rojo queda cerca del otro extremo de la escala de tono.

## Dos intervalos para cruzar el límite del rojo

Para ilustrar la circularidad elegimos `H` entre `0` y `10` **o** entre `170` y `179`, además de una saturación mínima de `100` y un valor mínimo de `50`. Son umbrales inventados para el ejercicio, no una definición universal de rojo.

```text
H de OpenCV:  0 ───── 10 ───────────── 170 ───── 179
              [rojo 1]                  [rojo 2]
                 └──────── OR ─────────────┘
```

`cv.inRange` produce una máscara de 8 bits: `255` para una coincidencia y `0` para el resto. Unimos ambas máscaras con `bitwise_or`. La [guía oficial de OpenCV](https://docs.opencv.org/4.x/da/d97/tutorial_threshold_inRange.html) describe este tipo de operación.

## Laboratorio con OpenCV.js

El laboratorio de esta serie está en el [repositorio de ejemplos del blog](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals). La función siguiente usa el mismo `cv` y la promesa `ready` inicializados en la primera entrega de visión:

```javascript
export async function inspectHsv(pixels, width, height) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(pixels) || pixels.length !== width * height * 3
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new TypeError('expected an RGB 8-bit array with matching dimensions');
  }
  await ready;
  const rgb = cv.matFromArray(height, width, cv.CV_8UC3, pixels);
  const hsv = new cv.Mat(), lowMask = new cv.Mat(), highMask = new cv.Mat(), mask = new cv.Mat();
  const low1 = new cv.Mat(height, width, cv.CV_8UC3, [0, 100, 50, 0]);
  const high1 = new cv.Mat(height, width, cv.CV_8UC3, [10, 255, 255, 0]);
  const low2 = new cv.Mat(height, width, cv.CV_8UC3, [170, 100, 50, 0]);
  const high2 = new cv.Mat(height, width, cv.CV_8UC3, [179, 255, 255, 0]);
  try {
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    cv.inRange(hsv, low1, high1, lowMask);
    cv.inRange(hsv, low2, high2, highMask);
    cv.bitwise_or(lowMask, highMask, mask);
    return {hsv: Array.from(hsv.data), mask: Array.from(mask.data)};
  } finally {
    high2.delete(); low2.delete(); high1.delete(); low1.delete();
    mask.delete(); highMask.delete(); lowMask.delete(); hsv.delete(); rgb.delete();
  }
}
```

La función espera RGB explícito y valores enteros de 8 bits; no lee archivos. Libera las matrices temporales tras copiar los datos de salida. Para ejecutarla con el ejemplo de cinco píxeles, utiliza la prueba incluida en el repositorio:

```bash
pnpm --filter @luisrc-examples/vision-fundamentals test
```

Las pruebas comprueban los colores de la tabla, el rojo en ambos extremos, el blanco y las entradas inválidas. No evalúan fotografías reales ni garantizan que los umbrales funcionen con una cámara o iluminación concretas.

## Una máscara es una hipótesis que hay que evaluar

Una misma superficie puede cambiar de HSV por sombras, reflejos o balance de blancos. Un fondo puede tener colores similares al objeto buscado. Por eso conviene probar con imágenes representativas, revisar falsos positivos y negativos y documentar las condiciones de captura.

Como ejercicio, mueve el explorador desde rojo puro hacia un gris y observa qué ocurre con la saturación. Después modifica un umbral en una copia del laboratorio y comprueba cómo cambia la máscara de los cinco píxeles. Antes de aplicarlo a imágenes reales, prepara casos variados y una forma de evaluar los errores.
