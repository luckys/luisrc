---
id: "P143-LAYOUT"
title: "Comprensión documental: combinar texto y coordenadas con ideas de LayoutLM"
published: "2026-11-28T16:00:00Z"
locale: "es"
translationKey: "document-understanding-layoutlm-coordinates"
slug: "document-understanding-layoutlm-coordenadas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P142-FIELD-LAB", "P142-TABLES"]
description: "Representa palabras y cajas en un sistema común y entiende qué puede aportar el layout a un modelo documental."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["document-understanding", "layoutlm", "ocr", "multimodal"]
---

Un informe contiene dos fechas: la de emisión y la de vencimiento. Reconocer ambas cadenas no basta para saber cuál corresponde a cada campo. La posición, las etiquetas cercanas y la estructura de la página pueden aportar información que se pierde al convertir todo en una sola línea de texto.

Los modelos de comprensión documental pueden combinar texto con señales de **layout**, como las cajas que localizan palabras. En esta entrega veremos la idea de LayoutLM y normalizaremos una caja a la escala que utiliza una implementación concreta. El laboratorio prepara coordenadas: no ejecuta ni evalúa un modelo preentrenado.

## Texto y posición responden a preguntas distintas

Consideremos este formulario esquemático:

```text
┌───────────────────────────────────┐
│ Fecha de emisión:     2026-11-01  │
│ Fecha de vencimiento: 2026-12-01  │
└───────────────────────────────────┘
```

Las dos fechas tienen el mismo formato. Para asociarlas a sus etiquetas podemos usar texto y cercanía espacial, además del orden de lectura. Esa relación puede romperse si el OCR confunde una palabra, si las cajas se expresan en otro sistema de coordenadas o si un modelo asocia un valor con el encabezado equivocado.

En el [laboratorio de OCR del informe](/posts/ocr-informe-escaneado-evaluar-campos), `ID` se reconoció como `1D` y una regla exacta dejó el campo sin valor. La posición podría servir como una señal adicional en un sistema diseñado para utilizarla, pero no garantiza que el modelo repare ese error ni que su respuesta sea correcta.

## Qué añade LayoutLM al texto

[LayoutLM](https://arxiv.org/abs/1912.13318) estudia el aprendizaje conjunto de texto y disposición para tareas de comprensión de documentos. La representación de palabras incorpora información espacial, de forma que el modelo puede aprender relaciones entre contenido y ubicación. El trabajo original también investiga características visuales; las capacidades y entradas concretas dependen de la versión y de la implementación.

En la implementación de **LayoutLM original** descrita por Hugging Face, se suministran palabras y cajas obtenidas mediante OCR externo. La [documentación del modelo](https://huggingface.co/docs/transformers/main/en/model_doc/layoutlm) especifica cajas `[x0, y0, x1, y1]` normalizadas entre `0` y `1000`. LayoutLMv2 y LayoutLMv3 tienen diseños multimodales y procesadores propios: no debemos asumir que todas las versiones aceptan las mismas entradas o que una representación de cajas basta para reproducirlas.

```text
página → OCR → palabras + cajas ──→ preparación / tokenización ──→ modelo
  │             │                                                │
  └────────── evidencia de página                         predicción de campos
```

Este diagrama muestra el flujo de texto y layout. Algunos modelos incorporan también la imagen; otros trabajan con texto y cajas. En ambos casos conviene conservar la página original para verificar el resultado.

## Normalizar una caja al tamaño de la página

Supongamos una página de `100 × 100` unidades, con origen arriba a la izquierda, y una palabra cuya caja es `[10, 20, 50, 60]`. El ejemplo de la documentación de LayoutLM multiplica cada coordenada por `1000`, divide por el ancho o alto correspondiente y convierte a entero:

```text
x0 = 1000 × 10 / 100 = 100     y0 = 1000 × 20 / 100 = 200
x1 = 1000 × 50 / 100 = 500     y1 = 1000 × 60 / 100 = 600

caja normalizada = [100, 200, 500, 600]
```

Las coordenadas horizontales se dividen por el ancho y las verticales por el alto. En nuestro ejemplo todas son no negativas y usamos truncamiento hacia abajo, equivalente a la conversión a entero del ejemplo documentado. Otro procesador puede aplicar reglas diferentes; hay que comprobar el contrato del modelo concreto.

Antes de normalizar, la caja y las dimensiones deben compartir el mismo marco. Una caja OCR en píxeles no se puede dividir por el ancho en puntos de PDF sin una conversión previa. También hay que aplicar de forma coherente la orientación, el recorte y cualquier transformación de perspectiva.

## Laboratorio: validar y normalizar

El [laboratorio documental](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) incluye una función que rechaza cajas fuera de la página en lugar de recortarlas silenciosamente:

```javascript
export function normalizeBox(box, width, height) {
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0
      || !Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) throw new TypeError('invalid dimensions or box');
  const [x0,y0,x1,y1] = box;
  if (x0 < 0 || y0 < 0 || x1 > width || y1 > height || x1 <= x0 || y1 <= y0) {
    throw new RangeError('box must have positive area inside the page');
  }
  const bbox = [Math.floor(1000*x0/width), Math.floor(1000*y0/height),
    Math.floor(1000*x1/width), Math.floor(1000*y1/height)];
  return {bbox,quantizedDegenerate:bbox[0] === bbox[2] || bbox[1] === bbox[3]};
}
```

```javascript
normalizeBox([10, 20, 50, 60], 100, 100);
// {bbox: [100, 200, 500, 600], quantizedDegenerate: false}
```

La marca `quantizedDegenerate` señala un efecto de discretización. En una página de `10.000 × 10.000`, la caja válida `[0, 0, 1, 1]` pasa a `[0, 0, 0, 0]` al truncar a esta escala. El dato original tenía área, pero la representación normalizada ha perdido esa diferencia. El procesador o modelo puede aceptar o tratar de otra forma cajas de anchura o altura cero; el laboratorio solo las señala para revisión.

Las pruebas cubren dimensiones inválidas, cajas fuera de página y este caso pequeño:

```bash
node --test packages/document-ingestion/tests/layout-coordinates.test.mjs
```

No recortamos ni reordenamos una caja incorrecta automáticamente. En producción puede existir una política de corrección, pero debe registrar qué se cambió y permitir revisar el origen del problema.

## Palabras, tokens y evidencia

Un OCR devuelve palabras; un tokenizer puede dividir una palabra en varios **subtokens**. La implementación debe especificar cómo se asignan las cajas a esos subtokens y qué ocurre con tokens especiales, padding y fragmentos de páginas largas. No basta con que las listas de palabras y cajas tengan inicialmente la misma longitud: hay que comprobar la correspondencia después de tokenizar.

La normalización también es una transformación con pérdida. Para explicar una predicción, conserva por separado el número de página, el texto OCR, la caja original, las dimensiones y las transformaciones aplicadas. La caja `0–1000` es una entrada para un modelo; no sustituye la evidencia original que permite superponer el resultado sobre el documento.

Una predicción estructurada debe validarse contra el documento y las reglas de la tarea. El layout puede mejorar la asociación entre etiqueta y valor, pero no evita errores de OCR, respuestas inventadas o una fecha asignada al campo incorrecto. En la siguiente entrega compararemos un pipeline de OCR y reglas con una extracción multimodal, manteniendo las referencias y los límites de cada evaluación explícitos.
