---
id: "P137-FORMATS"
title: "De COCO a YOLO: convertir cajas sin cambiar su significado"
published: "2026-11-27T21:00:00Z"
locale: "es"
translationKey: "visual-datasets-convert-coco-yolo"
slug: "datasets-visuales-convertir-coco-yolo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-ANNOTATIONS", "P137-IOU"]
description: "Convierte un ejemplo de cajas COCO a coordenadas YOLO y revisa clases, referencias y datos que no se trasladan."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "datasets", "annotations", "object-detection"]
---

Un archivo de etiquetas puede convertirse sin errores de sintaxis y, aun así, enseñar al modelo la clase equivocada. Ocurre si copiamos un identificador de categoría sin comprobar cómo lo interpreta el formato de destino, o si confundimos la esquina de una caja con su centro.

Vamos a convertir un ejemplo pequeño de anotaciones de detección de estilo **COCO** a líneas de detección **YOLO**. El objetivo es entender las decisiones de la conversión y verificar los resultados; el código no pretende sustituir un conversor completo de datasets.

En la [introducción a anotaciones visuales](/posts/datasets-visuales-clases-cajas-mascaras) vimos clases, cajas y máscaras. Aquí nos centraremos en cajas horizontales y en la relación entre imágenes, categorías y anotaciones.

## Un mismo objeto, dos representaciones

En un JSON de estilo COCO, las listas `images`, `categories` y `annotations` se relacionan mediante identificadores. Una anotación apunta a una imagen mediante `image_id` y a una categoría mediante `category_id`. Su `bbox` tiene la forma `[x, y, width, height]`, en coordenadas de la imagen, con `x` e `y` en la esquina superior izquierda. Puedes consultar la [descripción de los datos de COCO](https://github.com/cocodataset/cocodataset.github.io/blob/master/dataset/format-data.htm).

En el formato de detección de **Ultralytics YOLO**, cada línea de etiquetas contiene `class x_center y_center width height`; las coordenadas se normalizan con respecto al ancho y alto de la imagen y las clases se numeran desde cero. La [documentación de Ultralytics](https://docs.ultralytics.com/datasets/detect/) detalla la organización y la orientación esperada de las imágenes.

```text
COCO: imagen 1 ── anotación ── categoría 7
                  [x,y,w,h]          receipt
                       │                 │
                 convertir caja     crear mapa de clases
                       └────────┬────────┘
                                ↓
YOLO:           0  x_centro  y_centro  ancho  alto
```

Además de transformar números, hay que conservar la asociación entre cada caja, su imagen y el nombre de su clase.

## El ejemplo de entrada

El [laboratorio de la serie](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye este JSON mínimo y el SVG sintético de `100 × 80` que ya utilizamos. Es un ejemplo de los campos necesarios para este ejercicio, no una especificación completa de COCO:

```json
{
  "images": [{"id": 1, "file_name": "receipt.svg", "width": 100, "height": 80}],
  "categories": [{"id": 7, "name": "receipt"}, {"id": 42, "name": "invoice"}],
  "annotations": [{"id": 9, "image_id": 1, "category_id": 7,
                   "bbox": [10, 20, 40, 20], "iscrowd": 0}]
}
```

La caja pertenece a `receipt`, cuya categoría original tiene ID `7`. Los identificadores de origen no tienen por qué ser consecutivos ni empezar en cero. En nuestro conversor usamos el orden de `categories` para construir este mapa explícito:

| ID de origen | Nombre | Índice YOLO |
| ---: | --- | ---: |
| 7 | receipt | 0 |
| 42 | invoice | 1 |

Si cambiamos el orden de las categorías, cambia este mapa. Por eso hay que guardar los nombres y su correspondencia junto con las etiquetas exportadas y usar el mismo mapa para todas las particiones. Nunca hay que restar uno al ID suponiendo que eso resolverá todos los datasets.

## Convertir la caja paso a paso

Para `bbox = [10, 20, 40, 20]` en una imagen de `100 × 80`:

```text
centro x = 10 + 40 / 2 = 30      centro y = 20 + 20 / 2 = 30
centro normalizado: 30/100 = 0.3, 30/80 = 0.375
ancho y alto normalizados: 40/100 = 0.4, 20/80 = 0.25

categoría 7 → índice 0
línea resultante: 0 0.3 0.375 0.4 0.25
```

Las coordenadas deben describir la misma versión y orientación de la imagen que leerá la herramienta de destino. Si se gira, recorta o redimensiona una imagen sin transformar sus cajas, los números dejan de señalar la región original. El SVG es solo una imagen sintética para inspeccionar los cálculos: antes de entrenar, comprueba que la herramienta que uses admite el formato de imagen elegido o conviértelo sin perder la correspondencia.

## Un conversor limitado y comprobable

La función `cocoToYolo` del laboratorio construye un mapa de categorías, comprueba que cada imagen y anotación tenga un identificador único, valida las referencias y delega la conversión de cada caja en `toYolo`. Estas son las líneas que hacen la conversión una vez validados los registros:

```javascript
const image = images.get(annotation.image_id);
const [x, y, width, height] = annotation.bbox;
const values = toYolo(
  {classId: categories.get(annotation.category_id), x, y, width, height},
  image.width,
  image.height,
);
image.lines.push(values.join(' '));
```

`images` y `categories` son mapas construidos previamente por la función completa. La validación rechaza cajas fuera de las dimensiones declaradas, referencias desconocidas, IDs repetidos y anotaciones con `iscrowd` distinto de `0`. Esa última restricción es deliberada: el ejemplo no define cómo representar grupos de objetos en el formato de destino y prefiere señalar el caso para revisarlo.

El resultado conserva imágenes sin anotaciones como una lista vacía, pero eso **no demuestra que sean negativos revisados**. Podrían estar pendientes de etiquetar. La documentación de Ultralytics indica que, para una imagen sin objetos, no es obligatorio crear un archivo de etiquetas; antes de aplicarlo hay que distinguir una imagen realmente negativa de una anotación ausente.

Ejecuta la muestra y sus pruebas desde la raíz del repositorio de ejemplos:

```bash
node packages/visual-datasets/coco-yolo-demo.mjs
node --test packages/visual-datasets/tests/*.test.mjs
```

La salida muestra el mapa `0=receipt, 1=invoice` y la línea `0 0.3 0.375 0.4 0.25` para `receipt.svg`. Las pruebas cubren categorías con IDs discontinuos, imágenes sin cajas, referencias inválidas, cajas fuera de límites y duplicados de identificador.

## Qué no conserva esta conversión

El ejemplo extrae únicamente cajas y nombres de clase. No exporta máscaras de segmentación, keypoints, áreas originales, atributos adicionales ni relaciones de grupos. No abre los archivos de imagen para contrastar dimensiones, no genera un directorio de entrenamiento y no escribe archivos `.txt` o un `data.yaml`: muestra las líneas resultantes para que podamos comprobarlas.

Esta pérdida puede ser aceptable si la tarea de destino es exclusivamente detección y se conservan los originales. Si después queremos segmentar objetos, una caja no permite reconstruir la máscara original. Antes de convertir, conviene inventariar los campos que necesita cada tarea y guardar la fuente sin modificar.

## Comprobar la exportación antes de entrenar

Una revisión fiable combina varias comprobaciones:

1. Validar que todas las anotaciones apunten a imágenes y categorías existentes, y que las cajas tengan área positiva y estén dentro de las dimensiones esperadas.
2. Comprobar la orientación y las dimensiones de los archivos reales, no solo las del manifiesto.
3. Dibujar una muestra de cajas convertidas sobre sus imágenes y comparar nombre de clase, posición y tamaño con el origen.
4. Contar imágenes y objetos por clase y partición, revisar negativos y documentar el mapa de categorías.
5. Ejecutar las comprobaciones de [duplicados y fugas entre particiones](/posts/datasets-visuales-duplicados-splits-fugas).

Una conversión de vuelta a las coordenadas originales puede ayudar a detectar errores de cálculo, con una tolerancia adecuada al redondeo. No sustituye la inspección visual: si una clase ya estaba mal en el origen, volver a ella no descubrirá el error.
