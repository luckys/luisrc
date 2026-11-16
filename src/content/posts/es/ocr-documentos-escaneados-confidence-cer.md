---
id: "INGEST-OCR"
title: "OCR de documentos: reconocer texto sin confundir confidence con precisión"
published: "2026-11-01T09:00:00Z"
locale: "es"
translationKey: "document-ingestion-ocr"
slug: "ocr-documentos-escaneados-confidence-cer"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P112"]
description: "OCR real con Tesseract.js: del PDF de imagen a palabras y coordenadas, cómo medir CER y por qué el score de confidence no es una probabilidad de acierto."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["ocr", "tesseract", "rag", "evaluation"]
---

La palabra «checksum» se reconoció correctamente, pero recibió un confidence de 42,646103. Un filtro que descartase todo lo que estuviera por debajo de 50 habría eliminado una palabra correcta del documento.

El **OCR**, optical character recognition, produce una hipótesis de texto a partir de una imagen. Para incorporarla a un índice necesitamos conservar esa hipótesis, relacionarla con la página y evaluar sus errores. El score interno del motor puede ayudar a revisar casos, pero no sustituye una referencia con la que comprobarlos.

Partimos del PDF de imagen de la [entrega anterior](/posts/ingesta-documental-extraer-texto-pdf-html-rag). Su extracción digital tenía cero palabras. Ahora lo rasterizamos y ejecutamos **Tesseract.js 7.0.0** con un modelo español fijado por revisión y checksum.

## Antes del OCR hay que convertir la página en una imagen

Nuestro archivo SCAN contiene una página de 612 × 792 puntos. Lo renderizamos con **pdftoppm** a 144 DPI y obtenemos una imagen de 1.224 × 1.584 píxeles. El modelo recibe esos píxeles, no las instrucciones del PDF.

La relación es dos píxeles por punto: 144/72 = 2. Eso permite convertir las cajas del OCR al sistema del PDF para superponerlas. Si mezclásemos ambas unidades sin convertirlas, una caja válida parecería estar en un lugar incorrecto de la página.

La resolución de este experimento queda fijada antes de la captura. Un escaneo limpio y generado por nosotros puede reconocerse bien a esa escala; no deducimos que 144 DPI sea una elección óptima para documentos arbitrarios. La [guía de calidad de Tesseract](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) explica por qué resolución, ruido, inclinación y segmentación pueden cambiar el resultado.

También conservamos la imagen realmente utilizada. Guardar solo el PDF y el texto dificultaría revisar qué vio el motor si entre ambos hubo rasterización, rotación o recorte.

<img src="/assets/visuals/document-ingestion/INGEST-OCR.svg" alt="El PDF se rasteriza con una resolución declarada; Tesseract recibe píxeles y devuelve texto y cajas. Una referencia independiente permite calcular CER. Confidence se mantiene como una señal distinta." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Idioma, modelo y segmentación forman parte del resultado

Usamos el modelo **spa** de **tessdata_fast 4.1.0**, con commit y SHA-256 registrados en `ocr-model.json`. El archivo del modelo se descarga una vez y permanece en una carpeta ignorada por Git; no se incluye en el visor del blog.

El worker utiliza **LSTM_ONLY** y el modo de segmentación de página 3. Esa configuración forma parte del protocolo, igual que las versiones de Tesseract.js y su core WASM. Otra configuración podría producir otra segmentación o diferentes hipótesis.

El fragmento que ejecutó el reconocimiento solicita expresamente texto, TSV y bloques:

```javascript
try {
 await worker.setParameters({tessedit_pageseg_mode:String(protocol.ocr.psm),user_defined_dpi:String(protocol.pdf.rasterDpi)});
 output=(await worker.recognize(imageInput,{},{text:true,tsv:true,blocks:true})).data;
}finally{await worker.terminate();}
```

`worker` se crea con el modelo local español, `imageInput` contiene el PNG y `protocol` fija PSM y DPI. El `finally` libera el worker también si falla el reconocimiento. La [API de Tesseract.js](https://github.com/naptha/tesseract.js/blob/master/docs/api.md) describe las salidas disponibles y su activación.

No enviamos el documento a un servicio externo. El motor WASM se ejecuta localmente en Node; el navegador del lector tampoco vuelve a ejecutarlo, sino que reproduce la captura.

## Texto, palabras y cajas necesitan un contrato coherente

La salida contiene texto completo, bloques y TSV. No asumimos que todos los adaptadores expongan la misma estructura o añadan una cabecera al TSV.

En esta versión, el TSV empieza directamente por filas de datos. Nuestro primer lector lo interpretó como si tuviese cabecera y produjo un array auxiliar vacío, aunque el texto y los bloques del motor estaban completos. La comparación entre esas salidas permitió detectar el fallo.

La captura original se conserva intacta. Un adaptador corregido obtiene las palabras desde ese mismo TSV, sin repetir el OCR ni cambiar su texto. Sus pruebas incluyen el caso sin cabecera, un caso con ella y una palabra con confidence cero que debe conservarse.

La lectura corregida comienza así:

```javascript
const lines=tsv.trimEnd().split('\n');
if(lines[0]?.startsWith('level\t')) lines.shift();
const words=[];
```

El esquema de columnas está declarado en el módulo. Cada fila de nivel palabra se valida y se convierte a texto, confidence y caja. El verificador contrasta después esas cajas con las de `blocks`, una salida diferente del motor. Que un archivo JSON exista no demuestra que el adaptador haya leído bien su contenido.

## Confidence no significa porcentaje de palabras correctas

La captura contiene 178 palabras, un confidence global de 95 y scores por palabra entre 42,646103 y 97,022095. Esos valores son señales del motor; no hemos calibrado una correspondencia entre ellos y una probabilidad de corrección.

«Checksum», con score 42,646103, coincide con la referencia. No podemos interpretar su score como «un 42,6 % de posibilidades de estar bien». Tampoco podemos deducir del 95 global que el 5 % del documento tenga errores.

Un umbral puede servir para crear una cola de revisión si evaluamos cómo funciona sobre documentos representativos. En nuestro pipeline no lo usamos para borrar palabras: eliminar contenido por confianza antes de medir recuperación podría crear omisiones difíciles de explicar.

El visor permite subir un umbral de **resaltado**, manteniendo todas las palabras. Así podemos inspeccionar qué marcaría una regla sin confundir esa visualización con una decisión de descartar texto.

<img src="/assets/interactive/document-ingestion/ocr-confidence.svg" alt="Distribución de confidence de las 178 palabras. Dos palabras tienen scores inferiores a 90 y ambas coinciden con la referencia; el gráfico no mide probabilidad ni porcentaje de errores." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## CER necesita texto de referencia y una normalización declarada

Para medir errores utilizamos **character error rate**, CER:

```text
CER = distancia de Levenshtein(referencia, OCR) / caracteres de referencia
```

La distancia cuenta inserciones, borrados y sustituciones necesarios para transformar una cadena en otra. En el ejemplo «caché» frente a «cache» hay una sustitución sobre cinco caracteres: CER 0,2.

En este protocolo normalizamos ambas cadenas a **NFC**, plegamos whitespace y preservamos mayúsculas. Contamos puntos de código Unicode mediante `Array.from`, no unidades UTF-16 de `String.length`. La elección debe declararse para que «error de carácter» tenga un significado reproducible.

Esto evita tratar una misma letra acentuada, representada de forma compuesta o descompuesta, como una diferencia de reconocimiento. También implica que aquí no medimos fidelidad de saltos de línea ni de espacios: los hemos normalizado para esa métrica concreta.

Las pruebas comprueban la sustitución del acento, diferencias de mayúsculas y equivalencia Unicode. Una referencia vacía necesita otro tratamiento y se rechaza en esta función; no dividimos por cero ni inventamos una puntuación perfecta.

## Un CER cero en un escaneo limpio tiene un alcance pequeño

La referencia normalizada tiene **1.158 caracteres**. La observación conserva cero ediciones y, por tanto, CER 0. Ese resultado pertenece a una página sintética limpia, con tipografía y contenido conocidos.

No prueba calidad en fotos, manuscritos, formularios o documentos deteriorados. Tampoco significa que tengamos una extracción semántica completa: reconocer todos los caracteres no conserva automáticamente las relaciones entre columnas, filas de una tabla o encabezados.

En la [entrega sobre layout](/posts/document-layout-orden-lectura-columnas-pdf) veremos un caso donde todas las palabras están disponibles y, aun así, un orden de lectura mezcla dos procedimientos diferentes.

## Visor: inspecciona la palabra que un filtro habría eliminado

Abre **OCR**, selecciona la primera aparición de «checksum» y revisa su caja, score y posición en la imagen. Cambia el umbral de resaltado a 50: la palabra se marca, pero sigue en la tabla y en el texto.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="OCR guardado con coordenadas, confidence y comparación con referencia" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para leer la página y recorrer todas las palabras. El umbral modifica el resaltado local, no la captura ni el corpus.

## Garantías y límites

Conservamos imagen, modelo identificado, configuración, texto, bloques, TSV y referencia anterior al reconocimiento. El verificador recalcula CER y cajas sin ejecutar de nuevo el motor. La corrección del adaptador está separada de la observación original y mantiene su trazabilidad.

Solo hay una observación OCR sobre este escaneo limpio. No estimamos una distribución de errores, latencias de producción ni un umbral fiable para documentos nuevos. Para eso necesitaríamos un conjunto diverso y una política de evaluación diferente.

## Ejercicio: evalúa una política antes de aplicarla

Anota qué palabras quedan resaltadas con umbral 50 y comprueba su texto contra la referencia. Explica por qué borrar automáticamente esas palabras empeoraría esta observación, aunque el umbral pareciese conservador.

Después calcula CER para «caché» y «cache», y explica por qué nuestro CER no detectaría un cambio únicamente en la cantidad de espacios. Decide qué otra comprobación añadirías si el formato espacial fuese importante para tu documento.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) incluye el [colector original](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/capture.mjs), el [adaptador TSV corregido](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ocr-tsv.mjs), la [derivación sin repetir OCR](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/derive.mjs) y el [cálculo de CER](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/evaluation.mjs).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README, ejecuta desde la raíz:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify
```

## Referencias

- [Tesseract.js: API de workers y salidas](https://github.com/naptha/tesseract.js/blob/master/docs/api.md).
- [Tesseract: calidad de imagen y segmentación](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html).
- [tessdata_fast: modelos LSTM de Tesseract](https://github.com/tesseract-ocr/tessdata_fast).
