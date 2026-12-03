---
id: "P142-FIELD-METRICS"
title: "CER, WER y exactitud por campo: cómo medir errores de OCR que importan"
published: "2026-11-28T13:00:00Z"
locale: "es"
translationKey: "ocr-cer-wer-field-accuracy"
slug: "ocr-cer-wer-exactitud-campos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OCR", "P142-CTC"]
description: "Compara errores por carácter y palabra con la exactitud de importes e identificadores extraídos de un documento."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["ocr", "evaluation", "documents", "data-quality"]
---

Un OCR lee casi todo un informe correctamente, pero convierte un importe de `100` en `900`. Si el resto del documento es largo, un único carácter equivocado puede apenas mover el error medio. Para quien utiliza el importe, el fallo puede ser decisivo.

**CER** y **WER** resumen diferencias entre texto reconocido y una referencia. La **exactitud por campo** responde a otra pregunta: si el valor que necesitamos extraer coincide con el esperado. Las tres medidas son útiles cuando se conoce lo que cada una deja fuera.

En la [entrega anterior sobre OCR](/posts/ocr-documentos-escaneados-confidence-cer) ejecutamos Tesseract.js sobre un PDF sintético y calculamos CER. Aquí ampliaremos la evaluación a palabras y campos sin repetir aquel reconocimiento.

## Una misma sustitución, tres resultados

Supongamos esta referencia y esta salida:

```text
Referencia:  importe 100
Reconocido:  importe 900
                     ↑
```

Hay una sustitución de carácter. Si contamos puntos de código Unicode después de normalizar el texto, la referencia tiene once caracteres, incluido el espacio: `CER = 1 / 11 ≈ 0,091`.

Si definimos palabra como una secuencia separada por espacios, hay dos palabras de referencia y una cambia: `WER = 1 / 2 = 0,5`. Si extraemos el campo `importe`, el valor `900` no coincide con `100`: su exactitud en este caso es `0`.

| Medida | Qué compara en el ejemplo | Resultado |
| --- | --- | ---: |
| CER | Caracteres | 1 error / 11 caracteres |
| WER | Palabras | 1 error / 2 palabras |
| Exactitud del importe | Valor completo | Incorrecto |

Ninguna cifra sustituye a las demás. CER permite seguir cambios pequeños en el texto; WER revela palabras alteradas; el campo muestra si el dato concreto puede utilizarse según la regla de negocio definida.

<iframe src="/assets/visuals/ocr-metrics-demo/ocr-metrics-demo.html" title="Comparar CER, WER y exactitud por campo" loading="lazy" width="100%" height="900" style="border:0;border-radius:12px"></iframe>

[Abre el visor de métricas OCR](/assets/visuals/ocr-metrics-demo/ocr-metrics-demo.html) para comparar una sustitución, inserciones y un campo extraído incorrectamente aunque el texto sea correcto. Los escenarios son ficticios y utilizan las funciones del laboratorio; no ejecutan un motor OCR.

## Distancia de edición y denominador

Una forma habitual de calcular CER y WER utiliza la **distancia de Levenshtein**: el número mínimo de inserciones, borrados y sustituciones para transformar una secuencia en otra.

```text
CER = ediciones de caracteres / caracteres de referencia
WER = ediciones de palabras   / palabras de referencia
```

La referencia debe establecerse antes de evaluar y revisarse: si contiene un error, la métrica puede penalizar una salida correcta. Si la referencia está vacía, estas divisiones no están definidas. El laboratorio rechaza ese caso y deja que el protocolo decida cómo registrar una salida inesperada.

Como el denominador es la longitud de referencia, una tasa puede superar `1` cuando hay muchas inserciones. Por ejemplo, comparar `uno` con `uno dos tres` da dos inserciones sobre una palabra de referencia: WER `2`. No significa que haya un límite matemático de 100 % con esta definición.

La [especificación de evaluación OCR-D](https://ocr-d.de/en/spec/ocrd_eval) explica la distancia de edición y también presenta una variante normalizada de CER/WER con otro denominador. No hay que comparar directamente cifras si sus definiciones o reglas de normalización difieren.

## Normalizar es una decisión de evaluación

En nuestro laboratorio aplicamos **NFC**, reducimos secuencias de espacios a un espacio y eliminamos espacios al principio y al final. Conservamos mayúsculas, acentos y puntuación. Para CER contamos puntos de código Unicode; para WER dividimos por espacios después de normalizar.

Esto hace que `café` compuesto y su representación canónicamente equivalente se comparen igual, pero `café` y `cafe` sigan siendo distintos. También implica que no medimos diferencias en la cantidad de espacios ni en saltos de línea. Una medida de estructura debe comprobarlos por separado si son relevantes.

La palabra «carácter» puede significar punto de código o **grafema**, una unidad percibida que puede estar formada por varios puntos de código. OCR-D define su granularidad mediante grafemas; nuestro laboratorio anterior usa puntos de código. Ambas decisiones deben declararse al interpretar o comparar resultados. La tokenización de WER tampoco es universal: dividir por espacios no equivale a un segmentador lingüístico y puede tratar puntuación y lenguas sin espacios de otra forma.

## Laboratorio: WER y campos

El [laboratorio documental](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) conserva el cálculo de CER de la entrega anterior y añade `wordErrorRate` y `fieldAccuracy` en un módulo independiente:

```javascript
wordErrorRate('importe 100', 'importe 900');
// {edits: 1, referenceWords: 2, rate: 0.5}

fieldAccuracy(
  {total: '100', id: 'A1', date: '2024-01-01'},
  {total: '900', id: 'A1'},
);
// total: incorrect; id: correct; date: missing; accuracy: 1/3
```

La evaluación por campo compara las claves esperadas y distingue un valor incorrecto de una clave ausente. En este ejemplo, una ausencia cuenta como fallo y las claves adicionales no participan en el denominador. Eso no detecta por sí solo campos extra inesperados: si importan, hay que medirlos aparte.

El núcleo de la comparación es explícito:

```javascript
const fields = Object.entries(reference).map(([key, expected]) => {
  if (typeof expected !== 'string') throw new TypeError('reference must be text');
  if (!Object.hasOwn(observed,key)) return {key, expected, observed:null, status:'missing'};
  if (typeof observed[key] !== 'string') throw new TypeError('observed value must be text');
  return {key,expected,observed:observed[key],
    status:canonicalText(expected)===canonicalText(observed[key])?'correct':'incorrect'};
});
const accuracy = fields.filter(field => field.status === 'correct').length / fields.length;
```

Este fragmento pertenece a la función completa, que valida los objetos y exige al menos un campo esperado. La igualdad utiliza la normalización indicada antes; no convierte monedas, interpreta fechas ni corrige errores.

Las pruebas comprueban sustituciones, Unicode equivalente, inserciones, campos ausentes y valores inválidos:

```bash
node --test packages/document-ingestion/tests/field-evaluation.test.mjs
```

Los valores de esta tabla están construidos a mano para mostrar las métricas. No son una nueva captura de Tesseract ni una medición sobre informes reales.

## Leer bien no es extraer bien

En un pipeline documental hay al menos dos puntos donde puede aparecer un error:

```text
imagen → OCR: texto y posiciones → extracción de campos → validación de valores
           │                              │
     CER / WER del texto           exactitud por campo
```

El OCR puede reconocer `100` correctamente y el extractor asignar ese número al campo equivocado. También puede leer `900` en vez de `100` y que el extractor copie fielmente el error. Medir cada etapa permite investigar causas diferentes; una única exactitud final no dice dónde comenzó el fallo.

En campos estructurados hay que definir qué equivalencias son válidas. ¿`100,00 €` y `100.00 EUR` representan lo mismo en ese documento? Una conversión de formato puede ser apropiada si el idioma y la moneda están claros, pero una normalización permisiva podría ocultar una confusión entre separadores decimales. Conserva el texto original y documenta la regla que produce el valor normalizado.

Para tablas, una lista de palabras correctas tampoco garantiza filas y columnas correctas. Conviene evaluar relaciones como «importe de esta fila», además del texto, y revisar campos críticos por separado. El artículo sobre [orden de lectura y columnas](/posts/document-layout-orden-lectura-columnas-pdf) muestra cómo el contenido puede estar presente y, aun así, quedar asociado a la sección equivocada.

## Agregar resultados sin ocultar fallos

Si calculamos un CER global sumando ediciones y dividiendo por la suma de caracteres de referencia, las páginas largas pesan más. Si promediamos el CER por página, cada página incluida tiene el mismo peso. Ambos resúmenes pueden ser útiles, pero responden a preguntas diferentes.

Para campos, informa también cuántas referencias hay por tipo y cuántos valores faltan, son incorrectos o no se pueden evaluar. Un promedio sobre muchos campos fáciles puede ocultar errores en importes o identificadores. Además, una extracción con confidence alto no es necesariamente correcta: el [experimento con Tesseract.js](/posts/ocr-documentos-escaneados-confidence-cer) muestra por qué hay que contrastar esa señal con una referencia.

El siguiente paso práctico es construir un informe escaneado ficticio con campos anotados antes del reconocimiento y medir las etapas de OCR y extracción por separado. Eso permitirá observar errores reales del pipeline sin confundirlos con los ejemplos calculados a mano de esta entrega.
