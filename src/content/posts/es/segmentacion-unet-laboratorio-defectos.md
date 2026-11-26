---
id: "P140-UNET-LAB"
title: "U-Net paso a paso: segmentar defectos sintéticos y evaluar la máscara"
published: "2026-11-28T09:00:00Z"
locale: "es"
translationKey: "unet-synthetic-defect-segmentation-lab"
slug: "segmentacion-unet-laboratorio-defectos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P140-TYPES", "P140-METRICS", "DL-CNN-ARCHITECTURES"]
description: "Entrena un encoder-decoder pequeño con conexión de salto y compara sus máscaras con un baseline de fondo."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "segmentation", "unet", "pytorch"]
---

Un clasificador puede decir que una superficie contiene un defecto. Si necesitamos medir su forma o su área, hace falta saber qué píxeles pertenecen a él. Una red de segmentación intenta producir esa máscara, pero su resultado debe compararse con anotaciones y con un baseline sencillo.

Vamos a entrenar una red pequeña inspirada en **U-Net** sobre defectos sintéticos. Después compararemos sus máscaras con las referencias en imágenes reservadas, incluidas imágenes sin defecto. No usaremos fotografías reales y el resultado no demuestra que el modelo sirva para inspección industrial.

## Encoder y decoder: contexto y resolución

Una CNN que reduce la resolución puede reunir información de una región amplia. Para segmentar, sin embargo, también necesitamos una salida alineada con los píxeles originales. Un **encoder-decoder** combina ambas necesidades: el encoder transforma y reduce mapas de características; el decoder aumenta su resolución para producir un mapa espacial.

U-Net añade **conexiones de salto** (*skip connections*) entre niveles del encoder y del decoder. Al combinar características de mayor resolución con las procesadas a menor resolución, el decoder tiene acceso a información espacial que puede ayudar a localizar detalles. No hay garantía de que una conexión de salto conserve todos los bordes ni de que cualquier red con saltos sea la U-Net original.

```text
imagen 32 × 32 → encoder 32 × 32 ──────────┐
                         │                  │ conexión de salto
                         ↓                  │
                   encoder 16 × 16          │
                         ↓                  │
                  ampliar a 32 × 32         │
                         └──── concatenar ←─┘
                                  ↓
                            decoder → logits por píxel
```

El [artículo original de U-Net](https://arxiv.org/abs/1505.04597) describe un camino de contracción y otro de expansión para segmentación biomédica. Nuestra red tiene una sola reducción y una sola conexión de salto: es una simplificación educativa, no reproduce la arquitectura ni el experimento originales.

## Un conjunto pequeño con y sin defectos

Cada imagen sintética es una matriz gris de `32 × 32` con ruido de fondo. En aproximadamente tres cuartas partes se añade un rectángulo brillante de ancho y alto entre 3 y 8 píxeles; su máscara anotada contiene `1` dentro del rectángulo y `0` fuera. El resto de las imágenes no tiene defecto y su máscara es completamente cero.

Fijamos el protocolo antes de consultar el test:

- **Train:** 128 imágenes generadas con seed `201`.
- **Test:** 48 imágenes generadas después de entrenar, con seed `202`.
- **Entrenamiento:** seed de modelo `7`, 25 epochs, batch de 16 y Adam con learning rate `0,003`.
- **Salida:** probabilidad por píxel mediante sigmoid y umbral fijo `0,5`.
- **Baseline:** una máscara que siempre predice fondo.

El script comprueba que no haya imágenes con bytes idénticos entre train y test. Los dos conjuntos proceden de la misma familia de imágenes generadas: no hay una prueba de generalización a cámaras, materiales o defectos reales. Tampoco usamos validation ni una búsqueda de hiperparámetros.

## Una conexión de salto en código

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/toy-segmentation) contiene la red, el generador y las pruebas. Este es el recorrido principal de la red:

```python
def forward(self, x):
    skip = self.enc1(x)
    low = self.enc2(F.max_pool2d(skip, 2))
    up = F.interpolate(low, size=skip.shape[-2:], mode='bilinear', align_corners=False)
    return self.dec(torch.cat([skip, up], dim=1))
```

`skip` conserva un mapa de `32 × 32` con ocho canales. Tras el pooling y el segundo encoder obtenemos `16 × 16` con 16 canales; al ampliar vuelve a `32 × 32`. La concatenación reúne 24 canales y el decoder produce un logit por píxel.

Para entrenar utilizamos **binary cross-entropy con logits** y `pos_weight=4`:

```python
logits = model(train_x[idx])
loss = F.binary_cross_entropy_with_logits(
    logits, train_y[idx], pos_weight=torch.tensor(4.0)
)
loss.backward()
optimizer.step()
```

El peso aumenta la contribución de los píxeles positivos en esta pérdida. Es una decisión fijada para el ejercicio, no una garantía de equilibrio ni un valor universal. Existen otras opciones, como pérdidas basadas en Dice o combinaciones de pérdidas; hay que comparar su comportamiento y documentar cómo tratan clases raras y máscaras vacías. PyTorch documenta las [entradas y el peso positivo de esta función](https://docs.pytorch.org/docs/stable/generated/torch.nn.functional.binary_cross_entropy_with_logits.html).

## Una predicción del test

La figura muestra una de las imágenes reservadas, su máscara de referencia y la predicción generada por el experimento. Blanco significa defecto en las máscaras; negro significa fondo.

![Imagen sintética gris con un defecto rectangular, su máscara de referencia y una predicción que añade algunos píxeles en el borde](/assets/visuals/segmentation/synthetic-example.svg)

En este ejemplo concreto hay `18` píxeles positivos acertados, `3` falsos positivos y ningún falso negativo. Su IoU es `18/21 ≈ 0,857` y su Dice es `36/39 ≈ 0,923`. Las fórmulas y el tratamiento de máscaras vacías se desarrollan en el artículo sobre [IoU y Dice](/posts/segmentacion-metricas-iou-dice-mascaras).

## Resultado agregado y baseline

En el test generado hay 36 imágenes con defecto y 12 sin él. Con el umbral fijado de `0,5`:

| Resultado | Siempre fondo | Red entrenada |
| --- | ---: | ---: |
| TP / FP / FN globales | 0 / 0 / 1.112 | 1.108 / 70 / 4 |
| IoU global | 0 | 0,937 |
| Dice global | 0 | 0,968 |
| Dice medio en imágenes con defecto | 0 | 0,961 |
| Imágenes sin defecto con algún FP | 0 de 12 | 0 de 12 |

El baseline no produce falsas alarmas en las imágenes vacías, pero omite todos los defectos. La red recupera casi todos los píxeles anotados en este conjunto y añade algunos píxeles de fondo. El Dice global se calcula sumando los recuentos antes de dividir; el Dice medio de la tabla promedia por separado las 36 imágenes con defecto. No son el mismo agregado.

Que no haya falsas alarmas en 12 imágenes vacías no demuestra que la tasa real sea cero. La muestra es pequeña y el generador hace que el defecto sea un rectángulo brillante sobre un fondo muy limitado. La pérdida de entrenamiento bajó de `0,7468` a `0,00665`; por sí sola tampoco demuestra calidad fuera de estos datos.

## Reproducir y ampliar la comprobación

Desde la raíz del repositorio de ejemplos, con Node y Docker:

```bash
node packages/convolutional-networks/fetch-runtime.mjs
node packages/toy-segmentation/run.mjs test
node --test packages/toy-segmentation/tests/*.test.mjs
node packages/toy-segmentation/run.mjs run > /tmp/segmentation.json
node packages/toy-segmentation/render.mjs /tmp/segmentation.json /tmp/segmentation.svg
```

El runtime de PyTorch está fijado por digest y el contenedor ejecuta el experimento sin red. Las pruebas comprueban dimensiones, gradientes, generación reproducible y casos básicos de métricas; otra prueba comprueba que la figura incluya todas las filas. Una segunda ejecución en el mismo runtime produjo el mismo informe byte por byte. El [informe guardado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/toy-segmentation/results/experiment.json) contiene hashes, métricas y dos ejemplos.

Para acercarnos a un uso real tendríamos que anotar defectos variados, definir imágenes sin defecto, agrupar capturas relacionadas y reservar un test representativo. También convendría revisar errores por tamaño y tipo, medir falsas alarmas en suficientes negativos y comprobar cómo afecta el umbral. El resultado de este laboratorio nos permite recorrer el flujo completo, pero sus condiciones sencillas no sustituyen esa evaluación.
