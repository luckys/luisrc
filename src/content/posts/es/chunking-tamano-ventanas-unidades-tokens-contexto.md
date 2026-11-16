---
id: "INGEST-SIZE"
title: "Chunking por tamaño: contar unidades, conservar límites y comprobar tokens"
published: "2026-11-02T10:00:00Z"
locale: "es"
translationKey: "document-ingestion-size"
slug: "chunking-tamano-ventanas-unidades-tokens-contexto"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-DEDUP"]
description: "Ventanas de 16, 32 y 48 unidades con offsets e IDs estables, comprobadas con un tokenizer real sin truncation. Una baseline mecánica antes del chunking semántico."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["chunking", "rag", "tokenization", "document-ingestion"]
---

Una ventana de 32 palabras llegó a ocupar 52 tokens del modelo en nuestro corpus. Otra ventana final solo contenía «Página 1». Ambas respetaban el límite de tamaño del algoritmo, pero ese dato no demostraba que fueran buenos fragmentos para buscar respuestas.

El **chunking por tamaño** divide el documento mediante una regla mecánica de longitud. Es una baseline útil porque podemos comprobar con precisión qué cubre, dónde corta y cuánto produce. Para interpretarla necesitamos declarar la unidad de medida y separar capacidad del modelo de utilidad del contenido.

Partimos de la [deduplicación](/posts/deduplicacion-documentos-hashes-texto-normalizado-near-duplicates): indexaremos tres representantes de contenido del corpus, manteniendo sus aliases. Los controles de número y negación quedan fuera de este ensayo de fragmentación.

## La palabra tamaño no especifica una unidad

Podemos limitar caracteres, unidades UTF-16, bytes, palabras o tokens de un tokenizer. Esas cantidades no son equivalentes.

El registro de esta serie ya conserva unidades de origen sin whitespace interno y las une con un espacio. En el PDF proceden de palabras extraídas; en HTML, de separar el texto de los bloques. Las llamaremos **unidades del contrato** para distinguirlas de tokens del modelo.

Esta definición permite resolver rangos hasta su fuente y comparar un algoritmo sencillo sobre documentos heterogéneos. No pretende ser una segmentación lingüística universal de palabras. Un signo pegado a una palabra o un identificador técnico puede seguir formando una unidad.

El tokenizer de un modelo puede representar esa misma unidad mediante varias piezas. Por eso elegimos ventanas por unidades y hacemos después una comprobación real de tokens, en vez de llamar tokens a un resultado de `split`.

## El presupuesto se aplica dentro de una representación

Probamos presupuestos de **16, 32 y 48 unidades**, sin overlap. Cada ventana pertenece a un único documento y versión de representación. No completamos el final de uno con el principio del siguiente.

La última ventana se conserva aunque quede corta. Si la descartásemos, el algoritmo perdería contenido de forma sistemática; si la rellenásemos con unidades repetidas, dejaríamos de medir la partición sin solapamiento declarada.

La función avanza por ordinales de unidad y obtiene el texto mediante los offsets del registro:

```javascript
for(let first=0;first<document.units.length;first+=budget) {
  const last=Math.min(first+budget,document.units.length),start=document.units[first].start,end=document.units[last-1].end;
  const text=document.text.slice(start,end);
  const id=digest(JSON.stringify([document.representationId,policy,first,last,start,end,text]));
  chunks.push({id,documentId:document.documentId,documentVersion:document.documentVersion,
    representationId:document.representationId,policy,budget,first,last,start,end,text});
}
```

`first` está incluido y `last` excluido. `start` y `end` son offsets UTF-16 del texto canónico, no índices de tokens del modelo. `policy` identifica la regla de ventanas y su presupuesto.

El ID incluye representación, política y rango. Repetir la misma derivación produce el mismo ID; cambiar la versión de entrada o el presupuesto puede producir otros. No tratamos ese hash como sustituto de los campos que permiten entender el fragmento.

<img src="/assets/visuals/document-ingestion/INGEST-SIZE.svg" alt="Una representación con unidades y rangos se divide en ventanas sin overlap. La cola incompleta se conserva y cada chunk mantiene identidad y procedencia. Después un tokenizer real comprueba la longitud sin truncar." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Antes de medir calidad comprobamos cobertura

Los tres documentos tienen 178, 101 y 88 unidades: **367 en total**. Para cada presupuesto, el verificador comprueba que sus ventanas cubran todos los ordinales exactamente una vez.

También une los textos con un espacio y exige que reconstruyan el texto canónico del documento. Eso detecta omisiones, duplicaciones y cortes que parezcan razonables en el contador pero seleccionen mal los offsets.

Estas comprobaciones validan la partición que hemos definido. No preservan necesariamente los espacios originales del PDF ni sus saltos de línea, porque el texto canónico ya utilizaba otra normalización.

La función rechaza presupuestos cero, negativos o fraccionarios. Una validación evita que un bucle con paso cero no avance o que una política ambigua se convierta en una salida aparentemente válida.

## Contar tokens requiere el tokenizer y su configuración

Usamos **AutoTokenizer** de **Transformers.js 3.8.1**, con la revisión del tokenizer de MiniLM que utilizamos en la serie vectorial. Descargamos o reutilizamos sus archivos JSON verificados por hash; esta fase no ejecuta el encoder ni genera embeddings nuevos.

La llamada cuenta secuencias completas, con special tokens y sin padding ni truncation:

```javascript
const encoded=tokenizer(ledger.chunks.map(chunk=>chunk.text),{padding:false,truncation:false,return_tensor:false,add_special_tokens:true});
```

Conservamos los IDs de tokens de cada fragmento, además del contador. La [documentación de Transformers.js](https://huggingface.co/docs/transformers.js/v3.8.1/en/api/tokenizers) explica la carga de tokenizers y sus opciones de codificación.

El protocolo de trabajo fija **128 tokens** como máximo aceptado en este ensayo. Es una decisión de esta ejecución, no una afirmación de que todos los modelos o configuraciones de MiniLM tengan ese límite.

Si un fragmento lo excede, la comprobación falla. Truncarlo antes de contar podría hacer desaparecer parte del texto mientras los rangos y las referencias siguen afirmando que el fragmento lo contiene entero.

## Las tres longitudes producen costes y cortes diferentes

La captura del tokenizer conserva estos resultados sobre los tres representantes:

<div role="region" aria-label="Ventanas y tokens reales por presupuesto" tabindex="0" style="max-width:100%;overflow-x:auto">

| Presupuesto de unidades | Chunks | Unidades por chunk | Tokens del modelo por chunk |
| --- | ---: | ---: | ---: |
| 16 | 25 | 2–16 | 4–29 |
| 32 | 13 | 5–32 | 8–52 |
| 48 | 9 | 5–48 | 8–77 |

</div>

Son **47 chunks entre las tres variantes**, no 47 documentos independientes. Todos caben bajo el límite de trabajo, sin recorte. Los rangos de tokens incluyen special tokens y los tamaños pequeños de las colas finales.

<img src="/assets/interactive/document-ingestion/window-budgets.svg" alt="Tres presupuestos producen 25, 13 y 9 ventanas; sus máximos observados son 29, 52 y 77 tokens. Las dos magnitudes se muestran en paneles con escalas independientes." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

Con 16 unidades, RUNBOOK deja al final una ventana de dos unidades, «Página 1». La cobertura es correcta y el fragmento cabe en el modelo, pero aporta poco como evidencia de recuperación. El ejemplo ayuda a distinguir un algoritmo que cumple su contrato de una política que ya resuelve bien el producto.

## Una frontera puede separar información que se necesita junta

El corte por tamaño no sabe si está dentro de una instrucción, entre un título y su párrafo o entre una condición y su consecuencia. Una ventana pequeña puede ser específica y, al mismo tiempo, perder contexto necesario para interpretarla.

Una más grande conserva más texto, pero puede mezclar asuntos distintos y aumentar la cantidad de contenido que después enviamos al modelo. El tamaño también cambia cuántos elementos debe indexar y devolver el buscador.

Esos efectos no se resuelven eligiendo el presupuesto que produce menos chunks. Aquí todavía no hemos medido calidad de recuperación ni coste end-to-end. Las cantidades muestran qué salió de la partición y qué longitud tiene, no cuál sería la mejor opción para cualquier RAG.

La siguiente entrega estudiará fronteras semánticas con embeddings reales. Después examinaremos overlap y compararemos recuperación con preguntas etiquetadas. Mantendremos esta baseline mecánica para poder atribuir los cambios a una estrategia concreta.

## Visor: inspecciona el corte y vuelve a su texto

Abre **Ventanas**, cambia el presupuesto y el representante y selecciona un chunk. La barra representa sus intervalos de unidades; el detalle muestra texto, offsets, versión y contador real de tokens guardado.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Ventanas por unidades con cobertura, procedencia y conteo real de tokens guardado" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para comparar la cola de RUNBOOK con presupuestos diferentes. El navegador no ejecuta el tokenizer: reproduce las secuencias verificadas del experimento.

## Garantías y límites

Comprobamos cobertura sin overlap, rangos, estabilidad de IDs y correspondencia entre cada chunk y su representación. El tokenizer real contó las 47 secuencias sin truncar y el verificador puede reproducir todos sus IDs con los archivos locales.

No hay búsqueda semántica, embeddings de estos chunks ni evaluación de respuestas en esta fase. Los documentos son pequeños y sintéticos. Tampoco conocemos todavía qué cortes conservan mejor la evidencia que exigirán las preguntas de recuperación.

## Ejercicio: compara capacidad con utilidad

Selecciona RUNBOOK con presupuesto 16 y abre su último chunk. Comprueba unidades, texto, tokens y rangos. Explica por qué superar las pruebas de cobertura y longitud no lo convierte en una buena respuesta a una pregunta sobre restauración.

Después busca un corte que quede dentro de una frase y anota qué información queda a cada lado. Propón una pregunta que necesite ambas partes; servirá como caso de evaluación cuando comparemos las estrategias, sin modificar el algoritmo para arreglar ese único ejemplo.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) conserva el [algoritmo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger.mjs), el [conteo real](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/preflight.mjs), los [chunks](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/ledger.json) y los [IDs del tokenizer](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/token-preflight.json).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:ledger
```

Para reproducir además los IDs de tokens, prepara los archivos verificados del tokenizer y ejecuta el modo indicado en el README. No requiere descargar pesos ni ejecutar el encoder.

## Referencias

- [Transformers.js 3.8.1: tokenizers](https://huggingface.co/docs/transformers.js/v3.8.1/en/api/tokenizers).
- [ECMAScript: representación de cadenas](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-string-type).
