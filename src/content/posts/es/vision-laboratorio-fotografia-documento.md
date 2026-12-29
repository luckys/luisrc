---
id: "P136-DOCUMENT-LAB"
title: "De una fotografía a una región rectificada: un laboratorio con OpenCV"
published: "2026-11-27T16:00:00Z"
locale: "es"
translationKey: "vision-photograph-document-rectification-lab"
slug: "vision-laboratorio-fotografia-documento"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P136-MORPHOLOGY", "P136-CONTOURS", "P136-PERSPECTIVE"]
description: "Prueba umbrales, contornos y rectificación con una fotografía real y analiza un fallo de detección."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "opencv", "image-processing", "documents"]
---

Un contorno grande con cuatro esquinas parece un buen candidato para localizar un documento. Hasta que una sombra o una zona impresa se une a su borde y el contorno termina en otra parte de la fotografía.

Vamos a comprobarlo con una imagen real. El laboratorio busca un cuadrilátero en una fotografía de una página con un sudoku y después rectifica el tablero. En esta muestra, el candidato automático es incorrecto; usaremos esquinas seleccionadas manualmente para separar el fallo de detección del funcionamiento de la transformación.

Este ejercicio reúne [umbrales y morfología](/posts/vision-umbral-morfologia-apertura-ruido), [contornos](/posts/vision-contornos-areas-rectangulos-opencv) y [homografías](/posts/vision-homografia-rectificar-perspectiva). La región que intentamos localizar es el tablero impreso, no el borde completo de la hoja.

## Una cadena con puntos de inspección

```text
Fotografía
   │
   ├── escala de grises → umbral invertido → máscara → contornos
   │                                               → cuadrilátero candidato
   │                                                    │
   │                                             revisión de esquinas
   │                                                    ↓
   └─────────────────────────────────────────────→ rectificación
                                                        │
                                                   imagen de salida
```

Cada paso puede introducir errores. Si el candidato no coincide con el tablero, no sirve de mucho ajustar la imagen rectificada sin revisar primero la máscara y las esquinas.

## La fotografía y su preparación

Utilizaremos [`sudoku.png` del repositorio de OpenCV](https://github.com/opencv/opencv/blob/4.x/samples/data/sudoku.png), una fotografía de `558 × 563` píxeles. La página tiene iluminación desigual, texto y otras regiones oscuras cerca del tablero. El laboratorio descarga la imagen por separado; consulta el repositorio de origen para conocer las condiciones aplicables antes de redistribuirla.

Convertimos la fotografía a grises y seleccionamos como primer plano las intensidades menores o iguales a `70`. Esto equivale a un umbral binario invertido para este límite: la tinta oscura pasa a blanco en la máscara. El valor `70` es una elección para observar esta imagen, no un ajuste universal.

Buscamos contornos exteriores y aproximamos cada uno a un polígono. El parámetro de aproximación es el `2 %` del perímetro del contorno: cuanto mayor es esa tolerancia, mayor puede ser la simplificación y pueden desaparecer detalles relevantes. Entre los polígonos convexos de cuatro vértices, escogemos el de mayor área geométrica del contorno original.

La [documentación de OpenCV](https://docs.opencv.org/4.x/da/d0c/tutorial_bounding_rects_circles.html) muestra `approxPolyDP`; el [ejemplo oficial de cuadrados](https://docs.opencv.org/4.x/d2/d64/samples_2python_2snippets_2squares_8py-example.html) combina aproximación y comprobación de convexidad. Ninguna de estas condiciones reconoce por sí sola el contenido de un documento.

## El candidato automático se equivoca

Al ejecutar el laboratorio con la muestra indicada obtenemos:

```text
Área del contorno: 213227
Puntos: [[491,69], [72,85], [0,562], [520,521]]
```

Los dos primeros puntos están cerca del borde superior del tablero, pero `(0, 562)` es la esquina inferior izquierda de la fotografía, no del sudoku. En esta máscara algunas zonas oscuras se conectan y el contorno seleccionado abarca más de lo que queremos. El orden de los puntos devueltos tampoco debe interpretarse automáticamente como «superior izquierda primero».

Probar otros umbrales cambia el resultado, pero eso no convierte la selección del área mayor en una solución general. Una iluminación diferente, una mano o un fondo oscuro pueden generar otros candidatos. En producción habría que estudiar imágenes representativas y evaluar tanto los aciertos como los fallos.

## Rectificación con esquinas revisadas

Para comprobar la etapa geométrica, marcamos manualmente cuatro posiciones aproximadas en el borde del tablero:

```text
superior izquierda   (73, 85)       superior derecha  (491, 69)
inferior izquierda   (37, 515)      inferior derecha  (512, 516)
```

Las pasamos en sentido horario empezando arriba a la izquierda y elegimos una salida cuadrada de `450 × 450` píxeles. La función `rectifyGray`, desarrollada en el [artículo anterior](/posts/vision-homografia-rectificar-perspectiva), calcula la homografía y utiliza vecino más próximo. El cuadrado es una decisión para este tablero; no permite deducir automáticamente las proporciones de una hoja desconocida.

```javascript
const mask = pixels.map(value => value <= 70 ? 255 : 0);
const candidate = await largestQuadrilateral(mask, width, height, 0.02);
console.log('Automatic candidate:', candidate);

const corners = [[73, 85], [491, 69], [512, 516], [37, 515]];
const output = await rectifyGray(pixels, width, height, corners, 450, 450);
```

Al revisar el PNG resultante se ve el tablero aproximadamente de frente y las cifras quedan dentro de la región. Algunas líneas siguen curvadas y la iluminación continúa siendo desigual. La transformación no elimina por sí sola la curvatura del papel ni corrige sombras; tampoco hemos medido la precisión de lectura de las cifras.

## Ejecutar el laboratorio

El [código completo y sus pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-fundamentals) viven en el repositorio de ejemplos. Desde su raíz:

```bash
pnpm install --frozen-lockfile --ignore-scripts
curl -fL https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/sudoku.png -o /tmp/sudoku.png
node packages/vision-fundamentals/sudoku-photo.mjs /tmp/sudoku.png /tmp/sudoku-rectificado.png
node --test packages/vision-fundamentals/tests/*.test.mjs
```

El script comprueba las dimensiones de la muestra, imprime el candidato automático y escribe la imagen usando las esquinas manuales. La descarga apunta a una rama que puede cambiar; si cambia la imagen, las coordenadas y los resultados de este artículo pueden dejar de corresponder. No necesita subir la fotografía a ningún servicio.

Las pruebas automáticas verifican las funciones con imágenes pequeñas: entre otros casos, la detección de un rectángulo, el rechazo de entradas inválidas y la correspondencia de las cuatro esquinas. La inspección de esta fotografía es una comprobación adicional, no una prueba estadística de rendimiento.

## Medir el error sin esconder la peor esquina

Podemos comparar el candidato registrado con las cuatro posiciones manuales aproximadas. El detector no garantiza el orden de sus vértices, así que el ejercicio [corner-error.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vision-fundamentals/corner-error.mjs) prueba las 24 asignaciones posibles y elige la que minimiza la suma de distancias euclídeas a los puntos manuales. Las distancias son:

| Posición manual aproximada | Candidato emparejado | Distancia |
| --- | --- | ---: |
| `(73, 85)` | `(72, 85)` | 1,00 píxel |
| `(491, 69)` | `(491, 69)` | 0,00 píxeles |
| `(512, 516)` | `(520, 521)` | 9,43 píxeles |
| `(37, 515)` | `(0, 562)` | 59,82 píxeles |

La media es **17,56 píxeles**, pero la peor esquina está casi 60 píxeles alejada. Normalizada por la diagonal de la imagen `√(558² + 563²)`, la media es aproximadamente **2,22 %**. Esta normalización facilita describir el error relativo al tamaño de la imagen, pero el porcentaje medio por sí solo oculta la esquina equivocada. En una evaluación convendría conservar las distancias individuales, los casos sin detección y las imágenes que no producen cuatro puntos.

```bash
node packages/vision-fundamentals/corner-error.mjs
node --test packages/vision-fundamentals/tests/corner-error.test.mjs
```

El script usa los puntos ya escritos en este artículo: **no vuelve a descargar la imagen ni ejecuta OpenCV**. Los puntos manuales son aproximados y no constituyen una referencia independiente validada. Además, elegir la asignación de menor distancia no comprueba el orden necesario para una homografía, la convexidad ni que ambos cuadriláteros delimiten la misma región. Es una forma transparente de examinar este fallo, no una métrica universal ni una estimación de rendimiento sobre fotografías nuevas.

## Qué haría falta para automatizarlo

Antes de usar este enfoque sin supervisión, reuniría fotografías con diferentes luces, inclinaciones, fondos y documentos, con sus esquinas anotadas. Compararía los puntos detectados con esas referencias y revisaría los casos en los que no aparece ningún candidato o aparece uno equivocado. También permitiría al usuario corregir las esquinas cuando la confianza o la calidad sean insuficientes.

Se pueden probar otras estrategias de segmentación, líneas, características geométricas o modelos entrenados, pero cada una introduce sus propios errores y necesita evaluación. El experimento de hoy deja una conclusión concreta: la homografía puede rectificar el tablero con puntos razonables, mientras que esta selección automática no ha encontrado las cuatro esquinas correctas en la muestra.
