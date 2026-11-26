---
id: "P138-VIT"
title: "Vision Transformer: de una imagen a una secuencia de patches"
published: "2026-11-27T22:00:00Z"
locale: "es"
translationKey: "vision-transformer-image-patches-versus-cnn"
slug: "vision-transformer-patches-frente-cnn"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "DL-CNN-ARCHITECTURES"]
description: "Divide una imagen en patches, proyecta cada región y compara las decisiones de un Vision Transformer con las de una CNN."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "vision-transformer", "deep-learning", "cnn"]
---

Una CNN procesa una imagen combinando información de vecindarios locales. Un **Vision Transformer** clásico empieza de otra manera: divide la imagen en regiones, convierte cada una en un vector y trata esos vectores como una secuencia.

Esa diferencia no significa que un enfoque sea siempre mejor. Cambia cómo se representa la imagen y qué operaciones se realizan para combinar información. Vamos a seguir una imagen pequeña hasta obtener sus primeros vectores y después veremos qué hace falta para convertirlos en una clasificación.

Si necesitas repasar filtros y vecindarios, puedes volver al artículo sobre [kernels y bordes](/posts/vision-filtros-espaciales-kernels-bordes). La [serie de CNN](/posts/cnn-arquitecturas-vgg-resnet-residual-blocks) desarrolla cómo apilar capas y combinar sus salidas.

## De una imagen a cuatro patches

Tomemos esta imagen gris de `4 × 4`. Cada número representa la intensidad de un píxel. La dividimos en regiones no solapadas de `2 × 2`:

```text
Imagen                     Patches, en orden de filas
┌───────┬───────┐
│  1  2 │  3  4 │          A = [1, 2, 5, 6]      B = [3, 4, 7, 8]
│  5  6 │  7  8 │
├───────┼───────┤          C = [9, 10, 13, 14]   D = [11, 12, 15, 16]
│  9 10 │ 11 12 │
│ 13 14 │ 15 16 │
└───────┴───────┘
```

Cada **patch** se aplana como un vector. El orden elegido debe ser coherente: aquí recorremos primero las filas de patches y, dentro de cada patch, sus filas de píxeles. El resultado es una secuencia de cuatro vectores, cada uno con cuatro valores.

Para una imagen de altura `H`, ancho `W` y `C` canales, con patches cuadrados de lado `P` que dividen exactamente ambas dimensiones:

```text
número de patches N = (H / P) × (W / P)
valores por patch  = P × P × C
```

Por ejemplo, `224 × 224` con patches de `16 × 16` produce `14 × 14 = 196` patches. Si la imagen es RGB, cada patch aplanado tiene `16 × 16 × 3 = 768` valores. Para tamaños no divisibles hay que definir una política, como redimensionar, recortar o añadir padding; la implementación concreta determina cuál se usa.

## Cada patch se proyecta al mismo espacio

El Vision Transformer original aplica una proyección lineal aprendida a cada patch aplanado para obtener un vector de dimensión `D`. Se usan los mismos pesos para todos los patches. Después se añade información de posición y se procesa la secuencia con bloques Transformer.

```text
imagen → patches → proyección compartida → embeddings + posición
                                                    │
                               token de clase + secuencia
                                                    ↓
                                      Transformer encoder → head → logits
```

En el [artículo original de ViT](https://arxiv.org/abs/2010.11929), se añade un token de clasificación aprendido al principio de la secuencia y su representación final alimenta la head. Otros modelos pueden agregar los tokens de otra forma: el token de clase no es una obligación de todas las arquitecturas de visión basadas en Transformers.

La **información posicional** permite que el modelo distinga posiciones de la cuadrícula. Sin esa información, dos secuencias con los mismos vectores en distinto orden carecerían de una señal explícita que identifique dónde estaba cada patch. En el ViT original se aprenden embeddings de posición; cambiar la resolución o la cuadrícula puede requerir una adaptación de esos embeddings, según la implementación.

## Laboratorio: aplanar y proyectar

El [laboratorio de Vision Transformer](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-transformer) implementa solo la preparación de patches y una proyección lineal. No entrena un modelo, no calcula attention y no produce predicciones de clase.

```javascript
const image = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
];
const patches = patchify(image, 2);
// [[1,2,5,6], [3,4,7,8], [9,10,13,14], [11,12,15,16]]

const weights = [[1,0], [0,1], [1,0], [0,1]];
const bias = [0, 1];
const vectors = projectPatches(patches, weights, bias);
// [[6,9], [10,13], [22,25], [26,29]]
```

La matriz de pesos tiene cuatro filas, una por valor del patch, y dos columnas, una por componente de salida. El primer vector se calcula así:

```text
primera componente = 1×1 + 2×0 + 5×1 + 6×0 + 0 = 6
segunda componente = 1×0 + 2×1 + 5×0 + 6×1 + 1 = 9
```

Los pesos están elegidos a mano para que podamos comprobar la cuenta; en un modelo real se aprenden durante el entrenamiento. La proyección reduce cuatro valores a dos en este ejemplo, pero `D` es una decisión de arquitectura y no tiene que ser siempre menor que el tamaño del patch.

La extracción recorre las regiones en orden y conserva el orden de los píxeles dentro de cada una:

```javascript
const patches = [];
for (let y = 0; y < image.length; y += size) {
  for (let x = 0; x < image[0].length; x += size) {
    const patch = [];
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) patch.push(image[y + dy][x + dx]);
    }
    patches.push(patch);
  }
}
```

El código completo valida que la imagen sea rectangular, que sus dimensiones sean divisibles por el tamaño del patch y que la matriz de proyección sea compatible. Para ejecutar las pruebas desde la raíz del repositorio de ejemplos:

```bash
node --test packages/vision-transformer/tests/*.test.mjs
```

## CNN y ViT combinan información de forma distinta

Una CNN suele aplicar filtros compartidos sobre vecindarios locales; al apilar capas, las representaciones pueden incorporar información de zonas cada vez mayores. En un ViT clásico, la **self-attention global** permite que cada token de patch interactúe con otros tokens en una misma capa de atención. Eso no garantiza que aprenda relaciones útiles: depende de datos, arquitectura y entrenamiento.

La comparación tampoco se reduce a «local frente a global». Las CNN pueden adquirir contexto amplio mediante su arquitectura, y existen Transformers visuales con atención local o jerárquica y modelos híbridos. Elegir requiere medir el modelo concreto en el entorno de despliegue, con el mismo protocolo y datos representativos.

El tamaño del patch también afecta al coste. Para `224 × 224`, pasar de patches `16 × 16` a `8 × 8` aumenta el número de patches de `196` a `784`. En atención global convencional, el número de pares de tokens crece aproximadamente con el cuadrado de la longitud de la secuencia: cuatro veces más patches implican alrededor de dieciséis veces más pares entre patches. Esto **no implica** que todo el modelo sea dieciséis veces más lento: proyecciones, memoria, implementación y hardware también influyen.

## Qué comprobar al reutilizar un modelo visual

Antes de comparar una CNN con un ViT, documenta pesos de origen, licencia, resolución, normalización, etiquetas y versión del modelo. Comprueba que ambos se evalúan con el mismo conjunto reservado y que el preprocesado corresponde a cada conjunto de pesos. Compara métricas por clase, memoria y latencia en el hardware previsto, no solo accuracy global.

En el [laboratorio anterior de transfer learning con CNN](/posts/cnn-transfer-learning-freeze-fine-tuning-controles), reutilizar un backbone sintético no superó a entrenar desde cero bajo su protocolo de validación. Ese experimento ayuda a entender los controles, pero no compara ViT ni aporta un test final independiente. Para responder cuál conviene en una tarea real hace falta diseñar esa comparación y reservar datos apropiados antes de consultar los resultados.
