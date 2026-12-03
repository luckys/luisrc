---
id: "P142-TABLES"
title: "Reconstruir tablas después del OCR: palabras, celdas y relaciones"
published: "2026-11-28T15:00:00Z"
locale: "es"
translationKey: "ocr-reconstruct-tables-rows-columns"
slug: "ocr-reconstruir-tablas-filas-columnas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OCR", "P142-FIELD-LAB"]
description: "Asocia palabras a celdas conocidas y entiende por qué reconocer texto no basta para reconstruir una tabla."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["ocr", "documents", "tables", "layout"]
---

Un OCR reconoce correctamente las palabras «Manzana», «2», «Pera» y «5». Sin embargo, si asigna el `5` a la fila de Manzana, el texto está presente y la tabla sigue siendo incorrecta.

Reconstruir una tabla exige recuperar relaciones: qué palabras pertenecen a cada celda, qué celdas comparten fila o columna y cuáles abarcan varias de ellas. Es una tarea distinta de reconocer caracteres, aunque ambas dependan de la calidad de la imagen y del layout.

En el [laboratorio del informe escaneado](/posts/ocr-informe-escaneado-evaluar-campos) un error en una etiqueta impidió extraer un campo. Ahora veremos otro tipo de fallo: un valor puede leerse bien y quedar asociado a la fila equivocada.

## Texto correcto no implica estructura correcta

Consideremos esta tabla ficticia:

```text
┌───────────┬──────────┐
│ Producto  │ Cantidad │
├───────────┼──────────┤
│ Manzana   │ 2        │
├───────────┼──────────┤
│ Pera      │ 5        │
└───────────┴──────────┘
```

Una extracción lineal podría producir `Producto Cantidad Manzana Pera 2 5`. Contiene las mismas palabras, pero no expresa directamente que `2` pertenece a Manzana y `5` a Pera. El orden de lectura y las posiciones ayudan, siempre que se interpreten en el sistema de coordenadas correcto.

Una tabla también puede tener celdas vacías, encabezados que ocupan varias columnas, filas agrupadas o líneas ausentes. Un CSV sencillo puede perder parte de esa información; una representación más rica puede conservar IDs de fila y columna, celdas combinadas, texto, cajas y referencias a la página.

## Las etapas de un pipeline de tablas

Una estrategia posible separa varias decisiones:

```text
página → localizar tabla → identificar filas y columnas → definir celdas
           │                                          │
           └──────── OCR: palabras y cajas ───────────┤
                                                      ↓
                                     asignar palabras y revisar relaciones
```

Las etapas no tienen por qué ejecutarse en ese orden exacto: algunos modelos usan señales visuales y textuales conjuntamente. El punto importante es que una caja de tabla no determina automáticamente su estructura, y una palabra con coordenadas no dice por sí sola cuál es su encabezado.

Los sistemas de reconocimiento de estructura pueden detectar filas, columnas y celdas que abarcan varias posiciones. Por ejemplo, la [documentación de Table Transformer](https://github.com/microsoft/table-transformer/blob/main/docs/INFERENCE.md) distingue la detección de la tabla de la reconstrucción de sus celdas y formatos de salida. Nuestro ejemplo no ejecuta ese modelo.

## Un ejemplo con celdas ya conocidas

Para aislar el problema de asignación, supongamos que ya conocemos cuatro celdas rectangulares en una página y que el OCR devuelve cajas para dos palabras:

```text
coordenadas de página, origen arriba a la izquierda

(0,0)       (50,0)       (100,0)
  ┌────────────┬────────────┐
  │ r1c1       │ r1c2       │  y=20
  ├────────────┼────────────┤
  │ Manzana    │ 2          │  y=40
  └────────────┴────────────┘
```

La celda `r2c1` abarca `[0, 20, 50, 40]` y `r2c2` abarca `[50, 20, 100, 40]`. Usamos cajas `[x1, y1, x2, y2]` en las mismas unidades y con límites superiores exclusivos para las regiones. La caja de «Manzana» cabe en la primera; la de `2`, en la segunda.

Esta es una simplificación: los rectángulos de celdas ya nos los han dado. En un documento real aún habría que detectarlos o inferirlos, corregir la orientación y decidir qué hacer con líneas torcidas o celdas combinadas.

## Laboratorio: asignar sin forzar palabras ambiguas

El [laboratorio documental](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) incluye `assignWordsToCells`. Recibe cajas de celdas y palabras ya reconocidas. Solo asigna una palabra si su caja completa cabe en **una única** celda; conserva también las celdas vacías:

```javascript
const cells = [
  {id:'r1c1', bbox:[0,0,50,20]}, {id:'r1c2', bbox:[50,0,100,20]},
  {id:'r2c1', bbox:[0,20,50,40]}, {id:'r2c2', bbox:[50,20,100,40]},
];
const words = [
  {id:'a', text:'Manzana', bbox:[2,22,30,30]},
  {id:'b', text:'2', bbox:[55,22,60,30]},
];
const result = assignWordsToCells(cells, words);
console.log(result.cells.map(cell => cell.words.map(word => word.text)));
// [[], [], ['Manzana'], ['2']]
console.log(result.unassigned); // []
```

El núcleo de la regla de contención es:

```javascript
const [x1,y1,x2,y2] = word.bbox;
const matches = cells.map((cell,i) => ({cell,i})).filter(({cell}) =>
  x1 >= cell.bbox[0] && y1 >= cell.bbox[1]
  && x2 <= cell.bbox[2] && y2 <= cell.bbox[3]);
if (matches.length === 1) result[matches[0].i].words.push({...word,bbox:[...word.bbox]});
else unassigned.push({id:word.id,reason:matches.length ? 'ambiguous' : 'outside_or_crosses'});
```

Una palabra cuya caja cruza el límite entre dos celdas no cabe completamente en ninguna y queda como `outside_or_crosses`. Si dos celdas se solapan y contienen la misma palabra, queda como `ambiguous`. En ambos casos necesitamos revisión o una política adicional; la función no inventa una asignación.

<iframe src="/assets/visuals/table-cells-demo/table-cells-demo.html" title="Mover una palabra entre celdas de una tabla" loading="lazy" width="100%" height="1150" style="border:0;border-radius:12px"></iframe>

[Abre el visor de asignación de celdas](/assets/visuals/table-cells-demo/table-cells-demo.html) para desplazar la caja de «2». Al cruzar el límite queda sin asignar; cuando cabe por completo en la celda izquierda, la regla la asigna allí aunque esa relación no coincida con la intención original. La demo utiliza coordenadas sintéticas y no ejecuta OCR.

El código completo valida cajas y IDs, copia las palabras y ordena por coordenada vertical y luego horizontal dentro de cada celda. Ese orden sencillo sirve para el ejemplo, pero puede fallar con líneas inclinadas, distintos alfabetos o cajas de una misma línea con alturas diferentes. Las pruebas cubren celdas vacías, cruces, solapamientos y entradas inválidas:

```bash
node --test packages/document-ingestion/tests/table-cells.test.mjs
```

No hemos ejecutado OCR sobre la tabla de este ejemplo: las palabras y sus coordenadas son datos sintéticos. La función tampoco detecta filas, columnas ni celdas combinadas.

## Coordenadas, celdas combinadas y orden

Si una caja viene del OCR en píxeles de una imagen rasterizada y las celdas están en puntos PDF, no podemos compararlas directamente. Necesitamos la escala, el origen y cualquier rotación o recorte aplicados. Un error de transformación puede desplazar todas las palabras aunque el OCR las haya localizado correctamente.

Una celda que ocupa dos columnas necesita una representación con ese alcance, por ejemplo `rowSpan` y `colSpan`, además de su caja y contenido. Dividirla artificialmente en dos puede duplicar o perder un encabezado. Las celdas vacías también importan: eliminarlas desplaza posiciones y puede asociar un valor con la columna equivocada.

La contención completa es conservadora: si la caja OCR sobresale un píxel por error, deja la palabra sin asignar. Una alternativa puede utilizar centro o proporción de solapamiento, pero también puede asignar texto a la celda incorrecta. La regla y sus casos no resueltos deben evaluarse sobre tablas representativas antes de automatizar decisiones.

## Evaluar contenido y estructura por separado

Una prueba útil no se limita a comprobar que aparezca el número `5`. Debe comprobar que esté en la fila de Pera y la columna Cantidad. También conviene medir celdas ausentes, vacías o combinadas, además de los errores de texto dentro de cada celda.

La investigación sobre [reconocimiento de estructuras de tablas](https://arxiv.org/abs/2111.07129) describe las dificultades de las tablas densas y las celdas que abarcan varias filas o columnas. Para un sistema concreto, conserva ejemplos con anotaciones de referencia y revisa tanto el contenido como las relaciones, especialmente en tablas sin bordes o con encabezados complejos.

El [artículo sobre orden de lectura](/posts/document-layout-orden-lectura-columnas-pdf) muestra un problema parecido fuera de tablas: todas las palabras pueden estar presentes y, aun así, quedar asociadas al bloque equivocado. En ambos casos, conservar posiciones y procedencia facilita volver a la página para revisar el resultado.
