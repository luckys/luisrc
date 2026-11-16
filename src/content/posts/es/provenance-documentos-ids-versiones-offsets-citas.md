---
id: "INGEST-PROVENANCE"
title: "Provenance: volver de un fragmento a su documento sin perder la versión"
published: "2026-11-02T08:00:00Z"
locale: "es"
translationKey: "document-ingestion-provenance"
slug: "provenance-documentos-ids-versiones-offsets-citas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-LAYOUT"]
description: "IDs, versiones, rangos UTF-16 y referencias a páginas o bloques para conservar la procedencia del texto normalizado antes de crear chunks para RAG."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["provenance", "rag", "metadata", "document-ingestion"]
---

Un fragmento dice «verificar el checksum» y tiene un enlace al manual. El manual cambia unas semanas después. Si solo guardamos su ruta, ese enlace ya no basta para demostrar qué texto se utilizó ni en qué parte estaba.

La **provenance** conserva la relación entre un dato y las fuentes y transformaciones que lo produjeron. En una ingesta para RAG necesitamos seguir el recorrido desde el texto preparado hasta una versión concreta del archivo, su página o bloque y la región correspondiente.

Después de [reconstruir el orden de lectura](/posts/document-layout-orden-lectura-columnas-pdf), vamos a crear un registro de esas relaciones. Lo llamaremos **ledger**: un conjunto de documentos, unidades de texto y referencias verificables, no una base de datos ni un sistema de auditoría distribuido.

## Documento, versión y representación responden preguntas distintas

El laboratorio conserva tres identificadores separados:

| Campo | Qué identifica |
| --- | --- |
| `documentId` | La fuente lógica, como RUNBOOK o SCAN |
| `documentVersion` | Los bytes originales recibidos, mediante SHA-256 |
| `representationId` | El texto preparado con una selección y normalización concretas |

El **documentId** permite reconocer una fuente aunque llegue otra versión. Si lo sustituyésemos por el hash de sus bytes, cada modificación parecería un documento sin relación con el anterior.

La **documentVersion** cambia cuando cambian los bytes. También puede cambiar por modificaciones que no afectan al texto principal, como un footer distinto en HTML. Por eso no la utilizamos como única medida de igualdad del contenido que indexaremos.

La **representationId** identifica una derivación: fuente, versión, selección aplicada, política de normalización y texto resultante. Cambiar de lectura por filas a lectura por columnas debe producir una representación distinta aunque el PDF original no cambie.

En el código calculamos ese identificador con una estructura ordenada:

```javascript
const representationId=digest(JSON.stringify([source.id,source.documentVersion,source.selection,normalizationPolicy,text]));
```

`digest` aplica SHA-256. El array fija qué valores y orden entran en el cálculo. El hash identifica esos datos; no describe por sí solo su significado ni sustituye los campos legibles que también guardamos.

<img src="/assets/visuals/document-ingestion/INGEST-PROVENANCE.svg" alt="El documento tiene un ID estable; sus bytes determinan una versión. La selección y normalización producen una representación con rangos propios. Cada unidad mantiene una referencia a la página, caja o bloque de origen." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Los offsets pertenecen al texto sobre el que se calcularon

Nuestro texto canónico normaliza cada unidad a **NFC** y une las unidades con un espacio. Guarda un rango **[start, end)** por unidad: incluye start y excluye end, igual que `String.slice`.

Esos offsets pertenecen al texto canónico. No son posiciones en los bytes del PDF, índices del HTML original ni offsets del tokenizer del modelo.

En JavaScript usamos unidades **UTF-16**. Un emoji como 🧭 ocupa dos de esas unidades, aunque al iterarlo como puntos de código aparezca como un elemento. La [especificación de ECMAScript](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-string-type) define las cadenas en términos de esas unidades.

Una prueba del laboratorio utiliza una forma descompuesta de «año»: la n y la tilde combinada ocupan posiciones separadas. Después de NFC, «año» tiene tres unidades UTF-16. En el texto canónico `año 🧭 fin`, los rangos son:

```text
año   [0, 3)
🧭    [4, 6)
fin   [7, 10)
```

El emoji estaba en [5, 7) en la entrada de esa prueba y queda en [4, 6) después de normalizar el texto anterior. Copiar sin más los offsets originales habría desplazado la referencia.

Por eso guardamos ambas cosas: el rango en la representación canónica y el locator de origen. También conservamos el texto original de la unidad, de modo que la normalización pueda revisarse.

## Una referencia de origen depende del formato

Para **PDF**, cada unidad conserva página, ordinal de la palabra extraída, bounding box y sistema de coordenadas en puntos. Si la lectura por columnas reordena las palabras, su ordinal canónico cambia, pero mantenemos el ordinal de la extracción original.

Para **OCR**, la referencia incluye página, ordinal de palabra, caja en píxeles y confidence. No mezclamos esas cajas con puntos PDF: la conversión para dibujarlas debe considerar la rasterización utilizada.

Para **HTML**, guardamos el índice y tipo de bloque y un rango dentro del texto del bloque ya parseado. No afirmamos que ese rango apunte al mismo lugar en el HTML crudo: entidades y etiquetas hacen que ambos textos tengan posiciones diferentes.

Los controles de texto plano conservan posiciones UTF-16 en la cadena decodificada del archivo. Tampoco son offsets de bytes UTF-8. Declarar la unidad y la representación evita que dos rangos aparentemente compatibles terminen apuntando a cosas distintas.

## Resolver una cita significa relacionar rangos y unidades

El helper `resolveRange` valida los límites, obtiene el texto mediante `slice` y busca las unidades que intersectan el rango solicitado. Esta es la parte que selecciona las referencias:

```javascript
const references=document.units.filter(unit=>unit.start<end&&unit.end>start).map(unit=>({
  unitOrdinal:unit.ordinal,start:unit.start,end:unit.end,sourceText:unit.rawText,origin:unit.origin,
}));
```

Las comparaciones corresponden a rangos semiabiertos. Una palabra que termina exactamente en start no forma parte de la cita, y una que empieza exactamente en end tampoco.

Si la cita incluye parte de una palabra, obtenemos su texto exacto en la representación y la referencia de la palabra completa. La caja disponible tiene granularidad de palabra; no inventamos una caja de carácter para una extracción que no la proporcionó.

Una cita de varias palabras puede tener varias cajas separadas. Unirlas en un rectángulo enorme podría incluir contenido de otra columna. Conservamos las referencias individuales para que el consumidor decida cómo presentarlas.

El helper también rechaza rangos vacíos, fuera de límites o que corten un par surrogate. Evita que una selección válida como números produzca media representación de un emoji.

## El mismo texto puede tener procedencias diferentes

RUNBOOK y SCAN producen el mismo texto canónico en esta captura. Sus archivos originales y procesos de extracción son diferentes, por lo que conservan IDs, versiones y referencias distintas.

Eso permite reconocer igualdad del contenido sin perder cómo llegó cada copia. La [entrega sobre deduplicación](/posts/deduplicacion-documentos-hashes-texto-normalizado-near-duplicates) utilizará esa igualdad para agrupar representaciones, manteniendo sus aliases de origen.

En esta fase el registro incluye nueve fuentes: las cinco de la extracción inicial, una copia HTML idéntica por bytes y tres controles de texto para estudiar cambios mínimos. Los controles están marcados como tales y no entrarán en el corpus de recuperación.

No necesitamos resolver esa procedencia buscando la frase de nuevo con `indexOf`. Una misma palabra, como «checksum», aparece varias veces. Guardar su rango y locator durante la transformación distingue esas apariciones sin depender de una búsqueda ambigua posterior.

## Visor: selecciona un rango y comprueba sus referencias

En **Provenance**, elige un documento y las unidades inicial y final de una selección. El panel muestra el texto canónico resaltado, sus offsets, la versión y las referencias que lo sustentan. Para PDF y OCR también puedes ver sus cajas sobre la página.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Provenance de rangos canónicos hasta palabras, cajas y bloques originales" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para inspeccionar hashes y referencias. El detalle conserva los identificadores de versión completos.

## Qué comprobamos y qué sigue fuera de alcance

El verificador revisa las 760 unidades del registro: sus rangos deben devolver el texto esperado y su locator debe corresponder a una palabra extraída, un bloque parseado o una posición de la fuente decodificada. Comprueba también versiones y hashes de los archivos utilizados.

Esto demuestra trazabilidad dentro de estas derivaciones controladas. No prueba que el documento diga la verdad, que una respuesta de un modelo interprete bien la cita ni que una URL externa siga sirviendo esos bytes. Los archivos conservados y su versión son parte de la evidencia.

Tampoco hemos implementado permisos por documento o un historial completo de cambios. El registro fija las referencias de esta observación; las políticas de publicación y acceso necesitarían otro alcance.

## Ejercicio: distingue un cambio de archivo de un cambio de texto

Compara HTML y HTML-MIRROR. Localiza qué versión identifica cada archivo y comprueba que su texto principal coincide. Después compara RUNBOOK y SCAN y explica por qué compartir contenido no hace equivalentes sus locators.

Por último, selecciona la unidad `🧭:` de CACHE300: contiene el emoji, que ocupa dos unidades UTF-16, y los dos puntos, que ocupan una más. Explica qué pasaría si tratases sus offsets como bytes UTF-8 o como índices de puntos de código.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) contiene el [constructor de representaciones](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger.mjs), el [resolutor de rangos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ranges.mjs), los [adaptadores de origen](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger-inputs.mjs) y el [registro guardado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/ledger.json).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README, desde la raíz:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:ledger
```

## Referencias

- [W3C: panorama del modelo PROV](https://www.w3.org/TR/prov-overview/).
- [ECMAScript: tipo String](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-string-type).
- [Node.js: createHash](https://nodejs.org/api/crypto.html#cryptocreatehashalgorithm-options).
