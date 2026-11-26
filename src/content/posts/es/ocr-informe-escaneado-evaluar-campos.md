---
id: "P142-FIELD-LAB"
title: "OCR de un informe escaneado: un carácter equivocado y un campo perdido"
published: "2026-11-28T14:00:00Z"
locale: "es"
translationKey: "ocr-scanned-report-field-evaluation"
slug: "ocr-informe-escaneado-evaluar-campos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OCR", "P142-FIELD-METRICS"]
description: "Reconoce un PDF de imagen ficticio y compara CER, WER y campos para investigar una etiqueta mal leída."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["ocr", "pdf", "evaluation", "documents"]
---

El informe dice `ID: A-104`. El OCR devuelve `1D: A-104`: el valor está presente, pero la etiqueta empieza por un uno en vez de una letra. Un extractor que busca exactamente `ID:` no encuentra el campo.

Este fallo apareció al reconocer un informe ficticio y limpio que generamos para el laboratorio. Vamos a seguirlo desde el PDF hasta la evaluación, sin corregir la captura original. Es un ejemplo pequeño, no una estimación de calidad para documentos reales.

## El documento y la referencia

Creamos una página con cuatro campos ficticios: ID, fecha, importe y estado. La referencia de texto y los valores esperados se escriben antes de ejecutar OCR. Después rasterizamos la página y construimos un nuevo PDF que contiene solo la imagen; `pdftotext` no extrae texto de ese archivo.

<img src="/assets/visuals/ocr-fields/report.png" alt="Informe ficticio con ID A-104, fecha 2026-11-01, importe 100,00 EUR y estado Revisado" width="420" loading="lazy" style="width:100%;max-width:420px;height:auto" />

La página original mide `612 × 792` puntos PDF. La rasterizamos a `144 DPI`, por lo que la imagen de entrada al OCR tiene `1.224 × 1.584` píxeles. El documento está generado por ordenador y no simula manchas, perspectiva o escritura manual.

```text
referencia fijada → PDF original → imagen → PDF solo imagen
                                                ↓
                                      rasterizar a 144 DPI
                                                ↓
                                 Tesseract.js → texto reconocido
                                                ↓
                                extractor → campos y evaluación
```

La [guía de calidad de Tesseract](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) describe cómo la imagen y la segmentación pueden afectar al reconocimiento. Una resolución o configuración que funciona en este ejemplo no es necesariamente la adecuada para otro documento.

## La captura de OCR

Usamos **Tesseract.js 7.0.0**, el modelo español `spa` de `tessdata_fast` fijado por revisión y hash, modo LSTM y `PSM 6`, que trata la imagen como un bloque uniforme de texto. La imagen se procesa localmente. La salida relevante fue:

```text
INFORME DE REVISION
1D: A-104

Fecha: 2026-11-01

Importe: 100,00 EUR

Estado: Revisado
```

El motor reconoció `A-104`, pero cambió `ID` por `1D`. Los saltos de línea adicionales se conservan en la captura. Las métricas de texto que usamos normalizan secuencias de whitespace, así que no consideran esos saltos una diferencia; si el formato es importante, hace falta evaluarlo por separado.

## Extraer campos sin inventar valores

El extractor del laboratorio busca líneas que comiencen exactamente por `ID:`, `Fecha:`, `Importe:` o `Estado:`. Si una etiqueta aparece más de una vez, marca el campo como ambiguo en vez de escoger silenciosamente una opción. Si una etiqueta no aparece, el campo queda ausente.

```javascript
const extracted = extractFields(ocrText);
const result = fieldAccuracy(expectedFields, extracted.fields);
```

En esta captura, el extractor devuelve fecha, importe y estado. No devuelve ID, porque `1D:` no coincide con `ID:`. El valor visible en el texto no basta: hay que asociarlo a la etiqueta correcta.

Podríamos añadir una regla que acepte `1D:` como posible variante, pero antes habría que comprobar que no confunda otras etiquetas en un conjunto representativo. También podría enviarse el caso a revisión cuando falte un campo obligatorio. Ninguna de esas políticas debe borrar el texto original ni presentarse como una corrección segura sin evidencia.

## Tres métricas para un mismo resultado

La referencia normalizada contiene 84 caracteres y 12 palabras. La captura presenta una sustitución en la etiqueta:

| Medida | Resultado de esta captura |
| --- | ---: |
| CER | `1/84 ≈ 0,0119` |
| WER | `1/12 ≈ 0,0833` |
| Campos exactos | `3/4 = 0,75` |
| Campo ausente | ID |

El CER bajo es coherente con que casi todo el texto sea correcto. La exactitud por campo muestra que ese único error impide recuperar uno de los cuatro valores con esta regla. El [artículo sobre CER, WER y campos](/posts/ocr-cer-wer-exactitud-campos) explica sus denominadores y normalización.

Esta medición mezcla el resultado de OCR con un extractor de etiquetas concreto. No podemos atribuir todo el fallo al motor ni concluir que otro extractor encontraría el campo de forma segura. La captura permite investigar ambas etapas por separado.

## Reproducir sin sobrescribir la observación

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion/field-report) incluye el script, la referencia, el PDF de imagen, la imagen utilizada y el informe de la primera captura. Desde la raíz del repositorio de ejemplos, con dependencias instaladas mediante pnpm y Poppler disponible:

```bash
pnpm install --frozen-lockfile --ignore-scripts
mkdir -p packages/document-ingestion/.cache/ocr-model
node packages/document-ingestion/fetch-ocr-model.mjs
node --test packages/document-ingestion/field-report/tests/*.test.mjs packages/document-ingestion/tests/field-evaluation.test.mjs
node packages/document-ingestion/field-report/verify.mjs
node packages/document-ingestion/field-report/capture.mjs /tmp/ocr-report-new
```

El descargador comprueba el hash del modelo fijado; el directorio de salida de la captura debe no existir para evitar sobrescribir resultados. `verify.mjs` contrasta los hashes del PDF y la imagen archivados y recalcula extracción, CER, WER y campos a partir del texto capturado. No ejecuta otra vez OCR ni verifica por sí solo la transformación entre PDF e imagen.

Una segunda ejecución en el mismo entorno produjo la misma imagen rasterizada, el mismo texto y las mismas métricas. El hash del PDF difería entre ejecuciones; por ello conservamos el PDF y su hash de la primera captura, sin afirmar que el archivo completo sea determinista. La captura utilizó Poppler `24.08.0` y `pdf-lib 1.17.1`.

## Qué no demuestra este resultado

Solo hay una página sintética, con tipografía limpia y una disposición simple. No hemos medido tablas, fotografías inclinadas, varios idiomas ni documentos deteriorados. Tampoco tenemos una muestra suficiente para estimar qué proporción de IDs fallaría en producción.

Para avanzar, reuniría documentos autorizados y diversos, fijaría referencias por campo antes de ejecutar el sistema y separaría desarrollo de test. Después revisaría errores de reconocimiento, asociación y formato, con especial atención a importes e identificadores. El objetivo no sería simplemente reducir CER, sino saber qué datos son fiables para la tarea y cuándo pedir revisión humana.
