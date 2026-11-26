---
id: "P136-CONTOURS"
title: "Contornos en OpenCV: encontrar formas y medir sus límites"
published: "2026-11-27T14:00:00Z"
locale: "es"
translationKey: "vision-contours-areas-bounding-boxes-opencv"
slug: "vision-contornos-areas-rectangulos-opencv"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "P136-MORPHOLOGY"]
description: "Encuentra contornos en una máscara, calcula rectángulos y áreas y entiende qué ocurre con agujeros y objetos pequeños."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "image-processing", "contours"]
---

Una máscara puede separar las zonas claras de una fotografía, pero todavía no nos dice dónde termina cada forma ni cuál podría ser un documento. Para dar ese paso necesitamos describir las fronteras de las regiones seleccionadas y medirlas.

En el [artículo anterior](/posts/vision-umbral-morfologia-apertura-ruido) construimos una máscara y eliminamos un punto aislado con una apertura. Ahora trabajaremos con una máscara que contiene un cuadrado y un punto para descubrir qué devuelve **OpenCV** y por qué sus medidas necesitan contexto.

## Qué es un contorno en una máscara

Un **contorno** (*contour*) es una secuencia de puntos que describe una frontera de una región. En la imagen binaria de este ejemplo, OpenCV trata los píxeles distintos de cero como primer plano y los ceros como fondo. A partir de esa separación puede extraer contornos exteriores y, según el modo elegido, también fronteras de agujeros.

La frontera no identifica por sí sola un objeto del mundo real. Una sombra puede aparecer como una región, dos objetos que se tocan pueden formar una sola y una mala máscara puede partir un documento en varios fragmentos.

```text
Imagen → máscara binaria → contornos → medidas → candidatos
                              ↑
                    depende de la máscara
```

Antes de filtrar resultados, conviene visualizar tanto la máscara como los contornos dibujados sobre la imagen original. Así podemos distinguir un fallo de segmentación de un criterio de selección demasiado estricto.

## Dos formas, dos resultados

Usaremos esta máscara de ocho columnas por seis filas. `1` representa blanco, con valor `255`; `0` representa negro:

```text
       x →  0 1 2 3 4 5 6 7
       0    0 0 0 0 0 0 0 0
       1    0 1 1 1 0 0 0 0
  y ↓  2    0 1 1 1 0 0 0 0
       3    0 1 1 1 0 0 0 0
       4    0 0 0 0 0 0 1 0
       5    0 0 0 0 0 0 0 0
```

Hay un bloque de `3 × 3` y un píxel aislado. El origen `(0, 0)` está arriba a la izquierda; `x` crece hacia la derecha e `y` hacia abajo. Con `RETR_EXTERNAL` el laboratorio obtiene dos contornos. No debemos depender del orden en que aparecen: para identificar cada uno, usaremos sus medidas.

## Rectángulo envolvente: posición y tamaño

`boundingRect` calcula un rectángulo alineado con los ejes que contiene los puntos del contorno. Para nuestras dos formas:

| Forma | `x` | `y` | Ancho | Alto |
| --- | ---: | ---: | ---: | ---: |
| Bloque | 1 | 1 | 3 | 3 |
| Punto | 6 | 4 | 1 | 1 |

`x` e `y` indican la esquina superior izquierda. El rectángulo del bloque incluye las columnas `1`, `2` y `3`, por eso su ancho es `3`. En código podemos recorrerlo usando el límite superior exclusivo: desde `x` hasta antes de `x + width`.

Este rectángulo permite recortar o descartar candidatos, pero no describe necesariamente su forma. Una hoja inclinada tendrá un rectángulo alineado con los ejes que incluye parte del fondo; recortar ese rectángulo no corrige la perspectiva.

## El área del contorno no es un recuento de píxeles

El bloque contiene **nueve píxeles blancos**, pero `contourArea` devuelve `4` para su contorno. La diferencia no es un fallo: la función calcula el área geométrica delimitada por los puntos del contorno, no el número de píxeles blancos de la máscara.

En este caso las esquinas del contorno están en `(1, 1)`, `(3, 1)`, `(3, 3)` y `(1, 3)`. Sus lados miden `2` unidades entre coordenadas y el área geométrica es `2 × 2 = 4`. El perímetro cerrado calculado con `arcLength` es `8`. El contorno de un único píxel tiene área geométrica `0`, aunque ese píxel siga existiendo en la máscara.

Si la pregunta es «¿cuántos píxeles blancos tiene esta región?», necesitamos contar los píxeles de la región o trabajar con componentes conectadas, según el problema. Si es «¿cuál es el área delimitada por esta frontera?», `contourArea` puede ser apropiado. La [referencia de OpenCV](https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html) describe las funciones y sus limitaciones geométricas.

## Agujeros y jerarquía

Imagina un anillo blanco sobre fondo negro. Su borde exterior rodea la figura y el borde del agujero rodea la zona negra interior. ¿Cuántos contornos queremos conservar? Depende de la tarea.

- `RETR_EXTERNAL` recupera solo los contornos exteriores. Es útil si solo nos interesa localizar el límite externo de una figura.
- `RETR_LIST` recupera los contornos sin establecer relaciones de anidamiento.
- `RETR_TREE` recupera los contornos y sus relaciones jerárquicas, útiles para distinguir fronteras exteriores e interiores.

Nuestro laboratorio usa `RETR_EXTERNAL`: la prueba con un agujero confirma que devuelve un único contorno exterior. Su área geométrica exterior no resta automáticamente el agujero. Si necesitamos medir superficie blanca o analizar huecos, debemos escoger otra estrategia y verificar cómo tratamos esas regiones.

La opción `CHAIN_APPROX_SIMPLE` reduce los puntos almacenados en tramos rectos, conservando sus extremos. Cambiar el modo de aproximación puede modificar la cantidad de puntos disponibles para etapas posteriores; no convierte automáticamente una forma irregular en un rectángulo perfecto. La [guía oficial sobre contornos](https://docs.opencv.org/4.x/df/d0d/tutorial_find_contours.html) muestra estas opciones en contexto.

## Laboratorio: localizar y medir contornos exteriores

El [laboratorio de la serie](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) incluye esta función. Como en las entregas anteriores, `cv` es OpenCV.js y `ready` espera a que termine la inicialización. Recibe una máscara en orden de filas y acepta solamente `0` o `255` para hacer explícita la convención del ejemplo:

```javascript
export async function externalContours(pixels, width, height) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(pixels) || pixels.length !== width * height
      || pixels.some(n => n !== 0 && n !== 255)) {
    throw new TypeError('expected a binary mask with matching dimensions');
  }
  await ready;
  const src = cv.matFromArray(height, width, cv.CV_8UC1, pixels);
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  try {
    cv.findContours(src, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const result = [];
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      try {
        const {x, y, width, height} = cv.boundingRect(contour);
        result.push({box: {x, y, width, height}, area: cv.contourArea(contour),
          perimeter: cv.arcLength(contour, true)});
      } finally { contour.delete(); }
    }
    return result;
  } finally { hierarchy.delete(); contours.delete(); src.delete(); }
}
```

La función copia medidas a objetos JavaScript y libera cada matriz de OpenCV, incluida la obtenida de `MatVector`. No devuelve los puntos ni implementa la selección de un documento.

Para reproducir la cuadrícula anterior:

```javascript
const pixels = Array(48).fill(0);
for (let y = 1; y <= 3; y++) {
  for (let x = 1; x <= 3; x++) pixels[y * 8 + x] = 255;
}
pixels[4 * 8 + 6] = 255;

const contours = await externalContours(pixels, 8, 6);
const square = contours.find(contour => contour.box.width === 3);
console.log(square);
// { box: { x: 1, y: 1, width: 3, height: 3 }, area: 4, perimeter: 8 }
```

La búsqueda por ancho sirve para reconocer el cuadrado en este ejemplo controlado, no como criterio general para identificar objetos. Las pruebas comprueban las dos figuras, un agujero, una máscara vacía y entradas incorrectas:

```bash
pnpm install --frozen-lockfile --ignore-scripts
node --test packages/vision-fundamentals/tests/*.test.mjs
```

## Cómo elegir un candidato sin confundirlo con una certeza

Un primer filtro puede descartar contornos demasiado pequeños respecto al tamaño de la imagen. También se pueden examinar la proporción del rectángulo, su posición o la forma aproximada del contorno. Cada criterio elimina candidatos, pero también puede descartar el documento que buscamos.

Por ejemplo, elegir siempre el contorno de mayor área falla si una mesa clara ocupa más superficie que una tarjeta. Exigir cuatro vértices puede fallar si una sombra rompe un borde o si hay una mano encima. Además, un cuadrilátero detectado puede ser cualquier otro objeto con cuatro lados.

Para un sistema real conviene probar con fotografías representativas y conservar ejemplos de fallos: documentos inclinados, poco contraste, reflejos, objetos superpuestos y fondos con formas parecidas. Esas imágenes permiten decidir si hay que mejorar la máscara, ajustar los criterios o utilizar otro enfoque.

El siguiente paso será trabajar con las esquinas de un candidato y la transformación de perspectiva. Antes de aplicarla, hace falta comprobar que esas esquinas corresponden realmente al documento y que están en el orden esperado.
