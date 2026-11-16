---
id: "P112"
title: "Extraer texto de PDF y HTML: qué conservar antes de crear chunks"
published: "2026-11-01T08:00:00Z"
locale: "es"
translationKey: "document-ingestion-parsing"
slug: "ingesta-documental-extraer-texto-pdf-html-rag"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P106", "P111"]
description: "Primera entrega de ingesta documental para RAG: distinguir texto e imagen, extraer PDF y HTML y conservar páginas, bloques y coordenadas antes de fragmentar."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["rag", "document-ingestion", "pdf", "parsing"]
---

El PDF escaneado se veía igual que el documento digital del que procedía. Sin embargo, el extractor devolvió 178 palabras para el digital y ninguna para el escaneo. Si hubiésemos enviado ambas salidas directamente al proceso de chunking, uno de los documentos habría desaparecido del índice sin un error de lectura del archivo.

La **ingesta documental** necesita comprobar qué información ha recuperado y qué ha perdido antes de generar embeddings. El primer paso es el **parsing**: interpretar el formato y producir una representación que las etapas siguientes puedan utilizar y verificar.

Esta serie continúa después de [embeddings y recuperación vectorial](/posts/embeddings-texto-encoder-pooling-busqueda-semantica). Allí partíamos de textos preparados. Ahora trabajaremos con documentos, imágenes y estructura, hasta comparar dos estrategias de fragmentación sobre el mismo conjunto de preguntas.

## El resultado del parsing es una interpretación del archivo

Leer los bytes de un PDF no equivale a obtener una secuencia de párrafos. El archivo puede contener texto dibujado en posiciones, imágenes de páginas, una capa de texto asociada a un escaneo o una combinación de esos elementos.

Un **parser** interpreta esa estructura. Su salida puede conservar palabras con coordenadas, bloques o texto lineal. Cada representación permite hacer cosas distintas: una cadena basta para algunas búsquedas, pero no indica por sí sola dónde estaba cada palabra en la página ni si pertenecía a una tabla.

En **HTML**, el formato ofrece elementos como encabezados, párrafos, listas y regiones de navegación. Eso ayuda a separar contenido y estructura, aunque una página también puede incluir menús, banners o texto generado dinámicamente que no queremos tratar como parte del artículo.

Por eso definimos primero qué necesita nuestro pipeline. En este laboratorio conservamos el archivo original, su identificación, la salida del extractor y una representación que retiene páginas o bloques. Todavía no comprimimos todo en una cadena que después resulte imposible relacionar con la fuente.

## Un laboratorio pequeño permite comprobar cada transformación

Generamos documentos sintéticos originales sobre un servicio ficticio, **AtlasQueue**. No contienen datos de una empresa real ni pretenden representar todos los formatos que encontraremos en producción.

Los fixtures incluyen un PDF digital, otro con dos columnas, un PDF que contiene únicamente una imagen de página y dos HTML con el mismo contenido principal y distinto footer. La referencia textual se escribe antes de ejecutar OCR.

La captura utiliza **Poppler 24.08.0** para extraer PDF. Sus resultados iniciales son:

<div role="region" aria-label="Resultados de extracción por documento" tabindex="0" style="max-width:100%;overflow-x:auto">

| Documento | Salida de esta extracción |
| --- | --- |
| PDF digital, RUNBOOK | 178 palabras con cajas |
| PDF de dos columnas, COLUMNS | 110 palabras con cajas |
| PDF de imagen, SCAN | 0 palabras de la capa de texto |
| HTML y su copia con otro footer | 5 bloques principales por archivo |

</div>

Las unidades no son intercambiables. Ciento diez palabras no son ciento diez bloques ni tokens del tokenizer de un modelo. Mantener sus nombres y contadores evita presupuestar contexto con una magnitud distinta de la que realmente hemos medido.

<img src="/assets/interactive/document-ingestion/extraction-counts.svg" alt="Palabras de la capa de texto extraídas por el mismo parser: 178 en el PDF digital, 110 en el de columnas y cero en el PDF de imagen." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

<img src="/assets/visuals/document-ingestion/P112.svg" alt="El archivo original pasa a un extractor adecuado para su formato. Se conservan salida, página y geometría; después se comprueba si falta texto o estructura antes de fragmentar." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## En PDF conservamos página, palabra y bounding box

Ejecutamos `pdftotext` con **`-bbox-layout`**, que produce XHTML con cajas de bloques, líneas y palabras. También guardamos una salida `-raw` para inspeccionar el orden del contenido. El [manual de pdftotext](https://manpages.debian.org/trixie/poppler-utils/pdftotext.1.en.html) describe estas opciones y advierte de las limitaciones de raw.

Nuestro adaptador toma las páginas y palabras del árbol resultante:

```javascript
export function parsePdfWords(xml) {
  const tree=fromHtml(xml);
  return nodes(tree,'page').map((page,index)=>({
    number:index+1,width:Number(page.properties.width),height:Number(page.properties.height),
    words:nodes(page,'word').map((word,ordinal)=>({ordinal,text:textOf(word),
      bbox:['xmin','ymin','xmax','ymax'].map(key=>Number(word.properties[key]))})),
  }));
}
```

`fromHtml` es el alias importado de `fromHtmlIsomorphic`; `nodes` recorre elementos por nombre y `textOf` obtiene su texto. El módulo completo está en el laboratorio y sus pruebas comprueban caracteres acentuados, cajas y orden de salida.

Cada **bounding box** contiene `xmin`, `ymin`, `xmax` y `ymax`. En esta captura usamos puntos PDF, con origen arriba a la izquierda. La página mide 612 × 792 puntos. Esas coordenadas pertenecen a ese sistema, no a los píxeles de una captura del navegador.

El ordinal conserva el orden emitido por el extractor. No lo denominamos «orden correcto»: en la [entrega sobre layout](/posts/document-layout-orden-lectura-columnas-pdf) comprobaremos precisamente cómo puede mezclar dos procedimientos independientes.

## Cero palabras requiere una decisión explícita

En SCAN conocemos cómo construimos el archivo: contiene la imagen de una página y carece de texto digital. La ausencia de palabras es esperable y necesitamos **OCR** para obtener texto de esa imagen.

En un archivo desconocido, cero palabras no demuestra automáticamente que se trate de un escaneo. Podría ser una página vacía, una ilustración, un problema de extracción o un documento con restricciones. La decisión debe considerar la página y el resultado de la herramienta, no solo un contador.

También conviene distinguir una extracción vacía de un proceso fallido. El comando puede terminar correctamente sin encontrar texto; lanzar una excepción solo cuando falla el proceso no detectaría el problema de nuestro ejemplo.

En la [siguiente entrega](/posts/ocr-documentos-escaneados-confidence-cer) rasterizamos SCAN y ejecutamos OCR real. Conservaremos tanto la extracción vacía como el texto reconocido, porque describen etapas distintas del mismo documento.

## En HTML elegimos el contenido que queremos indexar

El adaptador HTML busca `main`; si no existe, utiliza `body`. Dentro de esa región conserva encabezados, párrafos, elementos de lista y bloques de código, e ignora navegación, header, footer, scripts y estilos.

La elección de **main** aprovecha una señal del documento: el [estándar HTML](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element) lo define como su contenido dominante. No garantiza que cualquier sitio lo utilice bien ni resuelve por sí sola la extracción de páginas complejas.

En nuestro fixture obtenemos un encabezado y cuatro párrafos. El menú «Iniciar sesión» y el footer no forman parte de esos cinco bloques. Las dos variantes de HTML generan los mismos bloques aunque sus archivos originales sean diferentes.

Esa igualdad será útil al hablar de **deduplication**, pero todavía conservamos ambos archivos y su procedencia. Eliminar uno antes de registrar la relación dificultaría explicar de qué URL o versión llegó una copia.

El parser no ejecuta JavaScript. Nuestro HTML incluye un script que lanzaría un error si lo ejecutásemos y la prueba confirma que la extracción funciona sin hacerlo. El contenido que solo aparece después de renderizar una aplicación necesitaría otra estrategia, con un alcance y unas dependencias diferentes.

## Normalizar texto también puede borrar información

Unir espacios o saltos de línea facilita algunas comparaciones. Aplicar esas transformaciones sin conservar el original puede borrar separación entre párrafos, columnas o celdas, justo la información que necesitamos para decidir los límites de los chunks.

El laboratorio guarda las salidas originales y deriva después las representaciones de trabajo. Las comparaciones textuales declaran su normalización: **NFC** para Unicode y plegado de whitespace. No corregimos palabras del OCR para hacerlas coincidir con la referencia.

Tampoco afirmamos que una caja de palabra sea una cita completa. Para eso necesitaremos relacionar contenido, versión del documento, página y rango de extracción. Lo desarrollaremos antes de construir el índice de esta serie.

## Visor: vuelve del texto a la página

Selecciona **PDF y cajas** para inspeccionar palabras del PDF de columnas. El visor permite señalar una caja y ver su texto y coordenadas. En **HTML** puedes comparar los cinco bloques y comprobar qué contenido se excluyó.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Extracción documental guardada: páginas, palabras, cajas y bloques HTML" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para leer la página con más espacio. Reproduce datos guardados; no sube documentos ni ejecuta un extractor remoto.

## Garantías y límites

Comprobamos que palabras y cajas correspondan a las salidas conservadas, que estén dentro de las dimensiones de página y que el HTML seleccionado coincida con los bloques esperados. Los hashes permiten detectar cambios en los archivos que sustentan la captura.

Estos fixtures no cubren PDFs con fuentes dañadas, documentos manuscritos, contenido cifrado, formularios o páginas web arbitrarias. Tampoco hemos medido todavía la recuperación después del chunking. La primera garantía que buscamos es poder revisar lo extraído antes de evaluar un buscador sobre ello.

## Ejercicio: decide qué harías antes de indexar

Compara RUNBOOK y SCAN. Explica por qué una lectura de archivo satisfactoria no basta para asegurar que ambos aportarán texto al índice. Después localiza una palabra en COLUMNS y anota su página, caja y unidad de medida.

Por último, compara los HTML. Identifica qué diferencias desaparecen al extraer main y cuáles conservarías como metadata del archivo original. Distingue igualdad del texto principal de igualdad de los documentos recibidos.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) contiene el [parser](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/parsing.mjs), el [generador de fixtures](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/make-fixtures.mjs) y la [captura original](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/extraction.json).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README, desde la raíz:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify
```

La verificación lee la evidencia guardada sin ejecutar OCR. El README separa esta auditoría de los comandos que generaron el experimento original.

## Referencias

- [Poppler: manual de pdftotext](https://manpages.debian.org/trixie/poppler-utils/pdftotext.1.en.html).
- [HTML Standard: main](https://html.spec.whatwg.org/multipage/grouping-content.html#the-main-element).
- [PDF-LIB: creación de los documentos del laboratorio](https://pdf-lib.js.org/).
