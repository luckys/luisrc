---
id: "INGEST-DEDUP"
title: "Deduplicar documentos: igualdad de bytes, igualdad de texto y parecidos peligrosos"
published: "2026-11-02T09:00:00Z"
locale: "es"
translationKey: "document-ingestion-dedup"
slug: "deduplicacion-documentos-hashes-texto-normalizado-near-duplicates"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-PROVENANCE"]
description: "Un laboratorio de deduplicación con hashes, texto canónico, aliases y Jaccard: por qué cambiar 300 por 301 o No por Sí debe conservar documentos separados."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["deduplication", "rag", "hashing", "document-ingestion"]
---

«El TTL es de 300 segundos» y «El TTL es de 301 segundos» comparten casi todas sus palabras. En nuestros controles obtienen la misma similitud Jaccard que dos instrucciones que cambian «No almacenar errores» por «Sí almacenar errores». Ningún caso debería desaparecer del corpus solo por parecerse mucho a otro.

La **deduplicación** necesita definir qué igualdad permite compartir una representación y qué parecido únicamente merece revisión. También debe conservar las fuentes asociadas: ahorrar un vector no debería impedir explicar de dónde salió su contenido.

Partimos del [registro con provenance](/posts/provenance-documentos-ids-versiones-offsets-citas). Cada fuente mantiene su ID, versión de bytes, texto canónico y locators. Ahora compararemos bytes, contenido normalizado y conjuntos de términos sin tratarlos como criterios equivalentes.

## Una copia exacta por bytes es el caso más limitado

Añadimos HTML-BYTECOPY como copia literal de `guide.html`. Sus bytes son iguales a los de HTML y, por tanto, su SHA-256 coincide. Cambiar el nombre del archivo no altera ese contenido.

En cambio, HTML-MIRROR conserva el mismo main y cambia el footer. Su hash de archivo es distinto, aunque el texto que extraemos para indexar coincida.

RUNBOOK y SCAN muestran otra diferencia: un PDF contiene texto digital y el otro una imagen. En esta captura, el OCR del segundo produce el mismo texto canónico que la extracción del primero. Sus archivos originales siguen siendo diferentes.

Un **hash de bytes** permite agrupar candidatos a copia exacta sin interpretar el formato. En la verificación de este laboratorio también comparamos los buffers de los archivos agrupados para confirmar esa igualdad concreta. No utilizamos el hash de archivo como detector de equivalencia semántica.

## La igualdad del texto depende de una política de normalización

El texto canónico de esta serie aplica **NFC**, conserva mayúsculas y une unidades con un espacio. No elimina acentos, números o negaciones ni intenta reescribir frases equivalentes.

Su `contentHash` aplica SHA-256 sobre ese resultado. Dos archivos pueden compartirlo después de que sus adaptadores hayan seleccionado contenido diferente al archivo completo, como main en HTML o el cuerpo ordenado de un PDF.

Por eso guardamos tanto la selección como el contenido resultante. La igualdad que afirmamos es «mismo texto bajo este contrato», no «mismo documento para cualquier propósito».

En las nueve fuentes del registro observamos:

| Criterio | Grupos conservados |
| --- | ---: |
| Fuentes recibidas | 9 |
| Igualdad de bytes, dentro del mismo role | 8 |
| Igualdad de texto canónico, dentro del mismo role | 6 |

Tres de esas fuentes son controles, no documentos de recuperación. Entre las seis fuentes del corpus quedan tres grupos de contenido, cuyos representantes son RUNBOOK, COLUMNS y HTML.

<img src="/assets/interactive/document-ingestion/dedup-groups.svg" alt="Nueve fuentes forman ocho grupos por igualdad de bytes y seis por texto canónico. Los controles también están incluidos en esos totales; el corpus de recuperación queda en tres representantes." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Agrupar contenido no obliga a perder sus fuentes

Cada grupo conserva un representante y una lista de **aliases**. Un alias contiene el ID del documento, su versión de bytes, la versión de representación y su archivo.

El constructor utiliza una clave que incluye role y hash:

```javascript
const key=doc.role+':'+doc[field];
if(!groups.has(key)) groups.set(key,{hash:doc[field],role:doc.role,representativeId:doc.documentId,aliases:[]});
groups.get(key).aliases.push({documentId:doc.documentId,documentVersion:doc.documentVersion,representationId:doc.representationId,file:doc.file});
```

`field` solo admite `documentVersion` o `contentHash`. El primer criterio agrupa bytes; el segundo, texto canónico. `role` separa corpus y controles dentro de este ejemplo: no es una implementación de permisos por usuario.

El grupo de HTML conserva HTML, HTML-MIRROR y HTML-BYTECOPY. El de RUNBOOK conserva también SCAN. Los originales siguen disponibles y sus referencias no se sustituyen por las del representante.

Para una futura búsqueda podremos compartir el contenido indexado y recuperar después las fuentes asociadas. Si esas fuentes tuviesen permisos diferentes, haría falta evaluar el acceso antes de mostrarlas; el hecho de compartir texto no decide quién puede leer cada copia.

<img src="/assets/visuals/document-ingestion/INGEST-DEDUP.svg" alt="Las fuentes conservan identidad y versión. La igualdad declarada produce grupos con representantes y aliases. Los candidatos solo parecidos se envían a revisión y mantienen grupos separados." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## La elección del representante también es una decisión reproducible

Nuestro protocolo elige el primer documento del registro dentro de cada grupo. RUNBOOK aparece antes que SCAN y HTML antes que sus copias. Esa regla fija el resultado sin seleccionar después la variante que produzca mejores métricas.

No demuestra que el primer archivo sea siempre la mejor fuente. Si cambiásemos el orden del registro, podría cambiar el representante y los IDs de sus chunks, aunque el grupo siguiera conteniendo el mismo texto.

En una aplicación podríamos preferir una fuente por fecha, formato o autoridad declarada. Esa preferencia tendría que formar parte de la política y conservar los aliases. No debería quedar escondida en el orden accidental de llegada de una tarea concurrente.

En este laboratorio el orden está escrito y versionado en `sources.v1.json`. También guardamos las decisiones derivadas para comprobarlas sin volver a ejecutar OCR o parsing de PDF.

## Near duplicates requieren una medida y una decisión separadas

Para explorar **near duplicates**, calculamos **Jaccard** entre conjuntos de términos:

```text
Jaccard(A, B) = |A ∩ B| / |A ∪ B|
```

Extraemos secuencias de letras y números Unicode, aplicamos NFC y minúsculas en español y construimos un Set. En esta medida no contamos repeticiones ni conservamos el orden de las palabras. Los signos de puntuación y el emoji del control no forman parte de esos conjuntos.

Este es el cálculo de intersección y unión del módulo:

```javascript
const left=tokens(a),right=tokens(b),union=new Set([...left,...right]);
if(!union.size) return null;
return [...left].filter(token=>right.has(token)).length/union.size;
```

Si ambos textos carecen de términos bajo ese analizador, el resultado queda sin definir para nuestra función. No les concedemos automáticamente una similitud perfecta que pudiera activar una decisión de borrado.

El umbral 0,8 del protocolo solo marca candidatos a revisión. No fusiona grupos ni se presenta como un umbral calibrado para documentos nuevos.

## Un cambio pequeño puede modificar la instrucción principal

Nuestros controles CACHE300 y CACHE301 tienen doce términos distintos por texto. Comparten once y su unión tiene trece: **11/13 = 0,846153846…**.

CACHE300 y CACHE-OPPOSITE obtienen el mismo score. La diferencia en este caso es «No» frente a «Sí», que cambia la instrucción sobre almacenar errores. La cantidad de términos compartidos no expresa la importancia de ese cambio.

Los tres controles conservan grupos de contenido separados. La salida guarda dos candidatos con la decisión `review_only_not_merged`; no añade una regla que borre el texto más reciente, más corto o menos conveniente para la explicación.

Este ejemplo no es un benchmark de detección de duplicados. Construimos los casos para mostrar una limitación de una medida concreta. Haría falta una evaluación más amplia para elegir un detector de near duplicates y estudiar sus falsos positivos y negativos.

## Visor: inspecciona el grupo y compara las diferencias

En **Deduplicación**, alterna entre hashes de bytes y texto normalizado. Revisa qué aliases reúne cada grupo y qué representante utiliza. Después selecciona los candidatos Jaccard y compara los dos textos originales.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Grupos por bytes o texto y controles de near duplicates conservados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para leer las versiones y comprobar que cambiar 300 por 301 no produce una fusión automática.

## Garantías y límites

El verificador reconstruye los grupos, compara bytes o texto dentro de cada uno y comprueba sus aliases. Los tres controles permanecen separados y fuera del conjunto de documentos que fragmentaremos para recuperación.

No detectamos todas las paráfrasis ni implementamos MinHash, búsqueda semántica de duplicados o una cola de revisión humana. La medida de conjuntos explica un mecanismo y su fallo controlado; no sustituye la política que una aplicación necesite.

## Ejercicio: declara qué estás autorizando a compartir

Compara HTML con HTML-MIRROR y responde qué cambia en los bytes y qué coincide en el texto extraído. Después localiza todos los aliases del grupo y explica qué perderías si guardases únicamente el representante.

Revisa los dos candidatos Jaccard. Explica por qué su score idéntico no hace intercambiables las instrucciones. Por último, escribe qué evidencias solicitarías antes de aprobar una fusión y qué casos negativos añadirías para evaluar esa decisión.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) incluye las [funciones de agrupación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger.mjs), el [registro de fuentes](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/sources.v1.json), el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger-protocol.json) y los [grupos conservados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/ledger.json).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:ledger
```

## Referencias

- [Node.js: hashes y digest](https://nodejs.org/api/crypto.html#cryptocreatehashalgorithm-options).
- [Introduction to Information Retrieval: intersecciones, uniones y Jaccard](https://nlp.stanford.edu/IR-book/html/htmledition/k-gram-indexes-for-spelling-correction-1.html).
