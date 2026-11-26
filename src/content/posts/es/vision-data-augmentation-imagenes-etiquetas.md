---
id: "P138-AUGMENTATION"
title: "Data augmentation en visión: transforma la imagen sin estropear la etiqueta"
published: "2026-11-28T01:00:00Z"
locale: "es"
translationKey: "vision-data-augmentation-images-labels"
slug: "vision-data-augmentation-imagenes-etiquetas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-ANNOTATIONS", "P137-SPLITS", "P138-IMBALANCE"]
description: "Comprueba cuándo un aumento conserva la etiqueta y cómo mover las bounding boxes junto con la imagen."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "data-augmentation", "datasets", "classification"]
---

Si volteamos una imagen de un recibo, probablemente siga siendo un recibo. Si volteamos una señal que indica «girar a la derecha», su dirección visual cambia. Aplicar la misma transformación y conservar siempre la misma etiqueta puede introducir ejemplos incorrectos en el entrenamiento.

El **data augmentation** crea variantes de ejemplos existentes para exponer al modelo a cambios que esperamos encontrar o que queremos que aprenda a tolerar. No crea información independiente de la nada: las variantes heredan el contenido y también pueden heredar los errores de sus imágenes originales.

## Empezar por la tarea, no por la transformación

Algunas transformaciones frecuentes son giros, volteos, recortes o cambios de brillo y contraste. Antes de aplicarlas, hay que preguntarse si la respuesta correcta sigue siendo la misma:

| Tarea | Transformación | Qué revisar |
| --- | --- | --- |
| Reconocer si hay un recibo | Volteo horizontal | Puede conservar la clase, pero una imagen con texto invertido quizá no represente el uso real. |
| Clasificar una señal por dirección | Volteo horizontal | Una flecha hacia la izquierda puede pasar a apuntar a la derecha. |
| Identificar una lesión pequeña | Recorte | El recorte puede eliminar la lesión y dejar una etiqueta que ya no describe la imagen. |
| Detectar un defecto de color | Cambiar el color | La transformación puede modificar la señal que define el defecto. |

No basta con que la imagen resultante parezca plausible. Debemos comprobar la relación entre la transformación, la etiqueta y la distribución de imágenes que esperamos durante el uso.

## Transformar imagen y anotación juntas

En clasificación, una etiqueta puede describir la imagen completa. En detección, las **bounding boxes** indican dónde está cada objeto: si movemos la imagen, debemos mover también las cajas. En segmentación, la máscara necesita la misma transformación geométrica; para sus etiquetas discretas suele emplearse interpolación de vecino más próximo para no crear clases intermedias.

```text
imagen original ── transformación geométrica ──→ imagen transformada
cajas originales ── mismos parámetros ──────────→ cajas transformadas
máscara original ─ mismos parámetros ──────────→ máscara transformada
```

Si el volteo es aleatorio, se decide una vez para la muestra y se aplica la misma decisión a todas sus partes. Decidir por separado para la imagen y para las cajas produciría anotaciones inconsistentes. Las [transformaciones v2 de Torchvision](https://docs.pytorch.org/vision/stable/auto_examples/transforms/plot_transforms_getting_started.html) admiten transformar imágenes y cajas conjuntamente; su guía de [transformaciones personalizadas](https://docs.pytorch.org/vision/stable/auto_examples/transforms/plot_custom_transforms.html) explica por qué compartir los parámetros aleatorios.

## Dónde termina una caja después de un volteo

Usaremos una imagen de ancho `5` y una caja que ocupa las dos primeras columnas. Como en el [artículo sobre formatos](/posts/datasets-visuales-convertir-coco-yolo), la caja se describe mediante `x`, `y`, `width` y `height`, con límite superior exclusivo:

```text
Original                     Volteada horizontalmente
columnas: 0 1 2 3 4         columnas: 0 1 2 3 4
          A A · · ·                    · · · A A
          A A · · ·                    · · · A A

caja: x=0, width=2          caja: x=3, width=2
```

La caja original cubre desde `x = 0` hasta antes de `x = 2`. Al reflejarla, cubre desde `x = 3` hasta antes de `x = 5`. Para esta convención:

```text
nuevo_x = ancho_imagen - x_original - ancho_caja
        = 5 - 0 - 2 = 3
```

La posición vertical y las dimensiones no cambian en un volteo horizontal. Esta fórmula se aplica a los límites de la caja; al calcular el índice de un píxel individual, la relación es `nuevo_x = ancho_imagen - 1 - x`. Confundir ambas expresiones puede desplazar la caja una columna.

## Laboratorio: un volteo comprobable

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) contiene una implementación pequeña para imágenes grises representadas como arrays y cajas en coordenadas absolutas. No usa aleatoriedad ni procesa archivos de imagen: aplica siempre el volteo para que podamos inspeccionar el cálculo.

```javascript
export function horizontalFlip(image, boxes) {
  if (!Array.isArray(image) || image.length === 0 || !Array.isArray(image[0]) || image[0].length === 0
      || image.some(row => !Array.isArray(row) || row.length !== image[0].length || !row.every(Number.isFinite))
      || !Array.isArray(boxes)) throw new TypeError('invalid image or boxes');
  const width = image[0].length, height = image.length;
  for (const box of boxes) {
    if (!box || !Number.isInteger(box.classId) || box.classId < 0
        || ![box.x, box.y, box.width, box.height].every(Number.isFinite)
        || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0
        || box.x + box.width > width || box.y + box.height > height) throw new TypeError('invalid box');
  }
  return {
    image: image.map(row => [...row].reverse()),
    boxes: boxes.map(box => ({...box, x: width - box.x - box.width})),
  };
}
```

El resultado usa copias de las filas y de las cajas, de forma que no modifica los datos de entrada. La función conserva `classId`: eso solo es correcto si la etiqueta sigue siendo válida después del volteo. En una tarea donde la clase representa dirección, habría que cambiar la etiqueta o no aplicar esta transformación.

```javascript
const image = [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]];
const boxes = [{classId: 3, x: 0, y: 0, width: 2, height: 2}];
const result = horizontalFlip(image, boxes);

// result.image = [[5,4,3,2,1], [10,9,8,7,6]]
// result.boxes = [{classId:3, x:3, y:0, width:2, height:2}]
```

Las pruebas comprueban una caja que toca cada borde, el resultado de aplicar dos volteos, la ausencia de modificaciones en la entrada y el rechazo de cajas fuera de límites:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

## Dividir antes de generar variantes

Si guardamos un original en train y una copia volteada en test, el modelo puede encontrarse con una versión muy parecida de una imagen que ya vio. Para evitar esa fuga, primero hay que decidir las particiones por la unidad apropiada, como documento o sesión; después generamos los aumentos de entrenamiento dentro de la partición correspondiente. La entrega sobre [duplicados y grupos](/posts/datasets-visuales-duplicados-splits-fugas) desarrolla esta decisión.

El preprocesado necesario para alimentar el modelo, como cambiar el tamaño o normalizar según el contrato de unos pesos preentrenados, puede aplicarse también a validation y test. Es distinto de aplicar aumentos aleatorios de entrenamiento sin un protocolo: para comparar modelos conviene mantener una evaluación definida y reproducible.

También se puede estudiar robustez ante giros, ruido o cambios de iluminación mediante un conjunto de evaluación transformado, siempre identificándolo como tal y conservando la evaluación original cuando corresponda. Si se usa **test-time augmentation**, hay que declarar cómo se generan y combinan las predicciones y medir el coste adicional.

## Cómo saber si un aumento ayuda

Compara un baseline sin ese aumento con otro que lo use, manteniendo el resto del protocolo tan controlado como sea práctico. Evalúa en validation, revisa las clases minoritarias y observa ejemplos transformados junto a sus anotaciones. La mejora global puede ocultar que ciertos defectos pequeños se recortan o se vuelven irreconocibles.

Si el aumento parece útil, fija la configuración y mide con un test reservado. Para interpretar resultados, documenta qué transformaciones se aplicaron, sus rangos o probabilidades, las semillas cuando correspondan y cualquier cambio de etiquetas. El objetivo es generar variaciones útiles para la tarea, no aumentar una cifra de imágenes sin comprobar qué representan.
