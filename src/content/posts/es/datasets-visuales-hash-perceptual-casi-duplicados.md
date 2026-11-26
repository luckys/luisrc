---
id: "P137-PERCEPTUAL-HASH"
title: "Hashes perceptuales: cómo encontrar posibles imágenes casi duplicadas"
published: "2026-11-27T20:00:00Z"
locale: "es"
translationKey: "visual-datasets-perceptual-hashing-near-duplicates"
slug: "datasets-visuales-hash-perceptual-casi-duplicados"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "P137-SPLITS"]
description: "Calcula un difference hash, compara distancias de Hamming y revisa sus límites para buscar imágenes parecidas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "datasets", "data-quality", "image-hashing"]
---

Dos archivos pueden representar la misma imagen y tener hashes SHA-256 distintos. Basta cambiar la compresión o los metadatos. Si solo buscamos bytes idénticos, esas copias pueden terminar en train y test sin activar ninguna alarma.

Un **hash perceptual** intenta resumir ciertos rasgos de la imagen para encontrar candidatos parecidos. No reconoce el significado de lo que aparece ni demuestra que dos archivos sean duplicados. Su utilidad está en reducir el número de pares que una persona o un proceso posterior debe revisar.

En la entrega sobre [duplicados y particiones](/posts/datasets-visuales-duplicados-splits-fugas) comparamos hashes de bytes y grupos declarados. Ahora añadiremos un **difference hash**, también llamado **dHash**, y veremos un resultado que obliga a mirar con cuidado el preprocesado.

## SHA-256 y dHash responden a preguntas diferentes

**SHA-256** trabaja sobre los bytes del archivo. Si copiamos exactamente los bytes, obtenemos el mismo resultado; si cambiamos cómo está guardada la imagen, normalmente cambia el hash aunque la representación visual se parezca.

El dHash del laboratorio trabaja con una versión pequeña en escala de grises. En lugar de conservar todos los valores, registra si cada píxel es más oscuro que su vecino de la derecha. Dos imágenes con patrones similares pueden producir cadenas de bits parecidas, aunque sus bytes sean distintos.

```text
Archivo ── SHA-256 de bytes ─────────→ copia exacta candidata
   │
   └── orientar → grises → 9 × 8 → comparar vecinos → dHash de 64 bits
                                                              │
                                           distancia de Hamming entre pares
                                                              ↓
                                                   candidatos a revisar
```

Hay distintos algoritmos de hash perceptual, tamaños y formas de preparar la imagen. No conviene comparar directamente hashes producidos con configuraciones distintas. La biblioteca [ImageHash](https://github.com/JohannesBuchner/imagehash) documenta varias familias, entre ellas dHash, y utiliza distancia de Hamming para comparar sus resultados.

## Un bit por cada diferencia horizontal

Para obtener un hash de 64 bits usamos una imagen gris de `9 × 8`: hay nueve valores en cada fila y, por tanto, ocho pares de vecinos horizontales. Repetimos la comparación en las ocho filas.

En este laboratorio asignamos `1` si el valor de la izquierda es **menor** que el de la derecha; en caso contrario, incluido el empate, asignamos `0`:

```text
Una fila gris:   10  40  40  20  80   5   5  90  30
Comparaciones:     1   0   0   1   0   0   1   0

8 bits por fila × 8 filas = 64 bits
```

El primer bit es `1` porque `10 < 40`. El segundo es `0` porque `40` y `40` son iguales. El hash guarda esas relaciones, no las intensidades originales. Por eso dos imágenes distintas pueden compartir una cadena de bits.

## Distancia de Hamming

La **distancia de Hamming** cuenta cuántas posiciones son diferentes entre dos cadenas de la misma longitud:

```text
hash A:     0 1 0 1
hash B:     0 1 1 1
                ↑
distancia:  1 bit diferente
```

Con hashes de `64` bits, la distancia puede ir de `0` a `64`. Una distancia baja indica que este algoritmo y esta preparación han producido patrones similares; no significa por sí sola que se trate de la misma fotografía. Distancia cero tampoco demuestra que los archivos sean iguales.

Elegir un umbral es una decisión de evaluación. Uno muy estricto puede dejar fuera versiones relacionadas; uno más permisivo puede incluir imágenes diferentes. Antes de fijarlo, conviene etiquetar pares representativos como relacionados o no relacionados y medir qué encuentra y qué omite para el caso concreto.

## Código: del mapa gris al hash

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) separa el cálculo del hash de la lectura y el redimensionado de imágenes. La función recibe `72` intensidades enteras en orden de filas:

```javascript
export function differenceHash(pixels) {
  if (!Array.isArray(pixels) || pixels.length !== 72
      || pixels.some(n => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new TypeError('expected 9 x 8 grayscale 8-bit pixels');
  }
  let bits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits += pixels[y * 9 + x] < pixels[y * 9 + x + 1] ? '1' : '0';
    }
  }
  return bits;
}

export function hammingDistance(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0
      || a.length !== b.length || !/^[01]+$/.test(a) || !/^[01]+$/.test(b)) {
    throw new TypeError('expected equal-length non-empty bit strings');
  }
  return [...a].reduce((sum, bit, i) => sum + Number(bit !== b[i]), 0);
}
```

Las pruebas incluyen filas crecientes y decrecientes, intensidades iguales y entradas inválidas. Usamos cadenas de bits por claridad; en un sistema grande se podrían empaquetar para reducir espacio y acelerar comparaciones.

## Un resultado que depende del procesamiento

El script `dhash-demo.mjs` usa los recibos sintéticos de la entrega anterior. Con **sharp 0.35.5**, orienta la imagen, combina transparencias sobre blanco, convierte a grises y redimensiona a `9 × 8` con Lanczos3. Compara el SVG original con una conversión PNG y con una variante del recibo.

En la ejecución de este laboratorio obtuvimos:

| Comparación con el SVG original | SHA-256 de bytes | Distancia dHash |
| --- | --- | ---: |
| El mismo SVG | Igual | 0 |
| PNG generado desde el SVG | Distinto | 11 |
| Variante SVG | Distinto | 0 |

El resultado no es contradictorio. La variante cambia detalles que este resumen de 64 comparaciones no distingue. En la comparación SVG-PNG, sharp puede renderizar el SVG directamente al tamaño pequeño, mientras que el PNG ya fue rasterizado antes de redimensionarse. Esas rutas de procesamiento pueden producir pequeñas diferencias en los valores vecinos y cambiar bits, incluso cuando las imágenes representan el mismo dibujo.

La tabla describe una ejecución concreta, no un benchmark ni una garantía de que la distancia sea siempre `11`. Versiones, decodificadores, orientación, transparencia, interpolación y formato de entrada pueden modificar el resultado. Si queremos comparar hashes de forma consistente, debemos fijar y documentar la preparación, y comprobarla con ejemplos de nuestro propio dataset.

Para reproducirlo desde la raíz del repositorio:

```bash
pnpm install --frozen-lockfile --ignore-scripts
node packages/visual-datasets/dhash-demo.mjs
node --test packages/visual-datasets/tests/*.test.mjs
```

## Cómo usarlo sin borrar datos por accidente

Una estrategia práctica es calcular primero hashes exactos, generar después candidatos perceptuales y revisar sus imágenes junto con la procedencia. Si se confirma que varias capturas corresponden al mismo documento y el objetivo es evaluar documentos nuevos, se pueden mantener dentro del mismo grupo al repartir las particiones.

Un hash perceptual sencillo puede fallar con recortes, rotaciones, cambios de iluminación o composiciones parecidas. Además, dos documentos diferentes de una misma plantilla pueden generar hashes cercanos aunque sus datos no coincidan. Según la tarea pueden hacer falta métodos adicionales, como comparar regiones, metadatos o representaciones visuales, siempre con una evaluación de sus propios errores.

Para colecciones grandes, comparar todos los pares también crece rápidamente: con `n` imágenes hay `n × (n − 1) / 2` pares posibles. Un índice de búsqueda de vecinos o una primera etapa de filtrado puede reducir candidatos, pero introduce decisiones que también deben verificarse. El resultado útil es una lista revisable y una división justificada, no una promesa de que el dataset ya no contiene fugas.
