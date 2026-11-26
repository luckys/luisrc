---
id: "P135-RESIZE"
title: "Redimensionar una imagen: interpolación, proporciones y pérdida de detalle"
published: "2026-11-26T21:00:00Z"
locale: "es"
translationKey: "vision-image-resize-interpolation-aspect-ratio"
slug: "vision-redimensionar-imagenes-interpolacion-aspecto"
draft: true
status: "draft"
level: "principiante"
prerequisites: ["P002", "P135-PIXELS"]
description: "Compara vecino más próximo e interpolación lineal con OpenCV.js y aprende a conservar aproximadamente la relación de aspecto."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "images", "interpolation"]
---

Una imagen se reduce para que quepa en un modelo y una línea fina desaparece. En otra parte del sistema, una máscara de clases se amplía y aparecen valores intermedios que no corresponden a ninguna clase. Cambiar el tamaño también cambia los datos que reciben las siguientes etapas.

En la [entrega sobre píxeles](/posts/vision-imagen-pixeles-canales-histogramas) construimos una imagen pequeña. Ahora compararemos métodos de interpolación y calcularemos un tamaño que respete la proporción original, con un ejemplo que se puede verificar a mano.

## Redimensionar crea otra cuadrícula

Al cambiar de `2 × 2` a `4 × 4` hay que asignar valores a dieciséis posiciones a partir de solo cuatro valores originales. La **interpolación** especifica cómo obtenerlos. No recupera detalles que no estaban en la fuente.

Partimos de esta imagen ficticia de un canal y 8 bits:

```text
0    255
255    0
```

Con **vecino más próximo**, la ampliación de este caso conserva los valores originales y forma bloques. Con **interpolación lineal**, OpenCV combina muestras cercanas y aparecen valores intermedios. Estos son los valores observados con OpenCV.js 4.9.0 en el laboratorio:

```text
Vecino más próximo          Lineal
  0   0 255 255              0  64 191 255
  0   0 255 255             64  96 159 191
255 255   0   0            191 159  96  64
255 255   0   0            255 191  64   0
```

El valor `64` no estaba en la imagen de entrada; es el resultado de la interpolación y el redondeo del tipo de salida. El patrón exacto depende de la implementación, los tamaños y el tipo de datos, por lo que conviene probar la biblioteca y configuración que realmente se usan.

## Elegir interpolación depende de los datos

Para imágenes continuas, la interpolación lineal puede suavizar transiciones al ampliar. Al reducir, combinar información de un área puede ser una opción útil para disminuir artefactos. La [guía de transformaciones geométricas de OpenCV](https://docs.opencv.org/4.10.0/dd/d52/tutorial_js_geometric_transformations.html) describe `INTER_NEAREST`, `INTER_LINEAR` e `INTER_AREA` y sus usos habituales; no hay un método óptimo para todos los objetivos.

Una **máscara de segmentación** suele contener identificadores discretos de clase, no intensidades que deban mezclarse. Si `0` significa fondo y `255` una clase, crear un valor como `64` mediante interpolación lineal no crea una categoría válida. En ese caso suele usarse vecino más próximo para la máscara, mientras que la imagen asociada puede requerir otra interpolación. Después hay que comprobar que imagen y máscara sigan alineadas.

Reducir también puede eliminar detalles pequeños, incluso con un método adecuado. La evaluación debe comprobar la tarea posterior: que una miniatura se vea bien no garantiza que un OCR lea un carácter ni que un detector conserve un objeto pequeño.

## Conservar la relación de aspecto

La **relación de aspecto** es anchura dividida entre altura. Una imagen de `800 × 400` tiene proporción `2:1`. Si la forzamos a `300 × 300`, ambos ejes se escalan de forma distinta y la figura se deforma.

Para que quepa dentro de un límite de `300 × 300` sin recorte, elegimos el menor factor de escala:

```text
factor = min(300 / 800, 300 / 400) = 0,375
nuevo ancho = 800 × 0,375 = 300
nuevo alto  = 400 × 0,375 = 150
```

El resultado es `300 × 150`. Si el componente de destino necesita un cuadrado, puede añadirse espacio alrededor mediante *padding* o puede recortarse la imagen, según la tarea. Ambas opciones tienen efectos distintos y deben registrarse para transformar después cajas, puntos o máscaras.

Las dimensiones finales deben ser enteras. Redondear puede introducir pequeñas diferencias de proporción; en imágenes extremadamente estrechas, exigir al menos un píxel puede alterarla considerablemente. También hay que decidir si se permite ampliar una imagen que ya cabe en el límite. La función del laboratorio sí permite ampliarla.

## Laboratorio: comparar dos resultados con OpenCV.js

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) amplía el inspector anterior con estas funciones. `ready` espera a que OpenCV.js inicialice su runtime antes de crear matrices:

```javascript
import cv from '@techstark/opencv-js';

const ready = new Promise(resolve => {
  if (cv.Mat) resolve();
  else cv.onRuntimeInitialized = () => resolve();
});

export function fitInside(width, height, maxWidth, maxHeight) {
  if (![width, height, maxWidth, maxHeight].every(n => Number.isInteger(n) && n > 0)) {
    throw new TypeError('dimensions must be positive integers');
  }
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

export async function resizeGray(pixels, width, height, targetWidth, targetHeight, method) {
  if (![width, height, targetWidth, targetHeight].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(pixels) || pixels.length !== width * height
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)
      || !['nearest', 'linear', 'area'].includes(method)) {
    throw new TypeError('invalid image, dimensions or interpolation');
  }
  await ready;
  const src = cv.matFromArray(height, width, cv.CV_8UC1, pixels);
  const dst = new cv.Mat();
  try {
    const interpolation = {nearest: cv.INTER_NEAREST, linear: cv.INTER_LINEAR, area: cv.INTER_AREA}[method];
    cv.resize(src, dst, new cv.Size(targetWidth, targetHeight), 0, 0, interpolation);
    return Array.from(dst.data);
  } finally { dst.delete(); src.delete(); }
}
```

`resizeGray` admite únicamente arrays de enteros de `0` a `255` y un canal. Devuelve una lista en orden de filas; no modifica el array original. Este ejercicio no carga archivos ni transforma anotaciones automáticamente.

Con las dependencias preparadas mediante **pnpm**, ejecuta desde la raíz del monorepo:

```bash
pnpm --filter @luisrc-examples/vision-fundamentals test
```

Las pruebas comprueban los tamaños calculados, la matriz de vecino más próximo, un valor de la salida lineal y entradas inválidas. No demuestran qué método es mejor para una imagen real ni cubren todas las dimensiones y tipos de OpenCV.

## Mantener coordenadas coherentes

Si una caja está en la imagen original, sus coordenadas deben transformarse junto con la imagen. Sin recorte ni padding, una primera aproximación para coordenadas continuas es multiplicar `x` por `ancho_nuevo / ancho_original` e `y` por `alto_nuevo / alto_original`. Para índices de píxel, bordes de caja y reglas de redondeo hay que definir una convención coherente con la herramienta y el formato de anotación.

Si se añade padding o se recorta, además de escalar hay que sumar o restar el desplazamiento correspondiente. Conserva esos parámetros para volver de la imagen transformada a la original y verifica los casos cerca de los bordes.

Como ejercicio, amplía una máscara ficticia con ambos métodos y enumera los valores distintos de cada salida. Después reduce una imagen con una línea de un píxel y comprueba qué ocurre. La decisión sobre el método debe apoyarse en esas pruebas y en la tarea, no solo en el aspecto de una miniatura.
