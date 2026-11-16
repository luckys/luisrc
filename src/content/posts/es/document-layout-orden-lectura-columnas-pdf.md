---
id: "INGEST-LAYOUT"
title: "Document layout: por qué ordenar palabras por posición puede mezclar dos textos"
published: "2026-11-01T10:00:00Z"
locale: "es"
translationKey: "document-ingestion-layout"
slug: "document-layout-orden-lectura-columnas-pdf"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OCR"]
description: "Un PDF real de dos columnas muestra la diferencia entre reconocer palabras y reconstruir su lectura. Coordenadas, regiones, orden y límites de una heurística controlada."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["document-layout", "pdf", "rag", "parsing"]
---

«Restaurar requiere dos pasos: La clave incluye el idioma». Ningún carácter de esa secuencia está mal reconocido. El problema es que hemos unido una línea del procedimiento de recuperación con otra del procedimiento de caché situado a su derecha.

El **document layout** describe la organización espacial del contenido: columnas, encabezados, párrafos, tablas y otras regiones. Reconstruir un texto para buscar en él exige decidir cómo se relacionan esas regiones y en qué orden deben leerse.

La [entrega de OCR](/posts/ocr-documentos-escaneados-confidence-cer) separó reconocimiento y precisión textual. Ahora utilizamos un PDF digital de dos columnas para aislar otro problema: todas sus palabras están disponibles, pero no todos sus órdenes conservan el significado de los procedimientos.

## El orden de dibujo y el orden de lectura pueden diferir

Nuestro generador dibuja una línea a la izquierda y otra a la derecha, alternando por filas. Así produce dos columnas visualmente separadas con un orden de construcción intercalado.

La columna izquierda describe copias de seguridad y restauración. La derecha contiene configuración de caché. El lector recorre primero un procedimiento y después el otro; no salta a la columna derecha al terminar cada línea izquierda.

Conservamos la salida original de Poppler y las cajas de sus 110 palabras, incluidos título y footer. En este fixture, el orden de palabras emitido por `-bbox-layout` también intercala contenido de las dos columnas. No suponemos que el orden del XHTML extraído sea ya el que necesitamos indexar.

Esto describe el archivo y la versión capturados. No demuestra que todos los extractores ni todos los PDF de dos columnas se comporten igual. Precisamente por eso guardamos la salida concreta antes de corregir su orden.

<img src="/assets/interactive/document-ingestion/columns-preview.png" alt="Página original del laboratorio con el procedimiento de copias a la izquierda y configuración de caché a la derecha; deben leerse como dos bloques independientes." width="1224" height="1584" loading="lazy" style="width:100%;height:auto" />

## Ordenar por y y después por x puede reproducir el problema

Una primera heurística agrupa palabras de alturas parecidas y ordena cada fila de izquierda a derecha. Parece razonable cuando toda la página es un bloque de texto.

En nuestras columnas, esa regla lee la línea izquierda y continúa por la derecha antes de bajar. La geometría es correcta, pero el criterio de recorrido no representa dos regiones independientes.

El resultado comienza así:

```text
Copias de seguridad Configuración de caché
La retención es de treinta días. El TTL inicial es de 300 segundos.
Restaurar requiere dos pasos: La clave incluye el idioma.
```

El tercer fragmento muestra por qué importa para RAG. Si un chunk incluye esa secuencia, un buscador puede recuperar juntas reglas que pertenecían a procedimientos distintos. Un embedding no recibe la página dibujada; recibe el texto que hayamos construido.

Tampoco basta con eliminar todos los saltos de línea. Eso puede ocultar visualmente el problema mientras conserva las relaciones equivocadas entre frases.

<img src="/assets/visuals/document-ingestion/INGEST-LAYOUT.svg" alt="Dos recorridos sobre una página de columnas: por filas mezcla procedimientos; por regiones lee primero toda la columna izquierda y después la derecha. La partición del ejemplo es conocida, no inferida por un modelo." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## La corrección del laboratorio utiliza una plantilla conocida

Para estudiar el mecanismo fijamos una regla explícita: el cuerpo queda entre y = 70 e y = 700 puntos, y el corte entre columnas está en x = 306. Primero seleccionamos el cuerpo; después leemos la columna izquierda y luego la derecha.

Este es el fragmento de `orderBodyWords` que aplica la separación:

```javascript
const left=body.filter(word=>word.bbox[0]<config.columnSplitPoints);
const right=body.filter(word=>word.bbox[0]>=config.columnSplitPoints);
return [...rows(left,config.rowTolerancePoints),...rows(right,config.rowTolerancePoints)];
```

`body` conserva las palabras dentro de la región declarada. El helper `rows` agrupa alturas con una tolerancia de dos puntos y ordena por x dentro de cada fila. No usa igualdad exacta de y: distintas fuentes o tamaños pueden producir cajas ligeramente desplazadas para una misma línea visual.

Agrupar por una altura de referencia evita además introducir un comparador ambiguo que diga que A está «en la misma fila» que B y B que C, aunque A y C se alejen más que la tolerancia. La regla de agrupación también debe ser reproducible.

Esta solución utiliza conocimiento de la plantilla. No hemos implementado un detector general de columnas ni un modelo que entienda documentos. Si el contenido atraviesa el centro, cambia la maquetación o aparece una tabla, el corte fijo puede separar palabras que pertenecen al mismo bloque.

## Encabezados y footers requieren una política de selección

Nuestro filtro de cuerpo excluye el título y el footer de este ensayo de orden. Conservamos esas palabras en la extracción original: solo cambia la selección que utilizamos para comparar los procedimientos.

Excluirlos aquí evita mezclar un encabezado que atraviesa ambas columnas con el recorrido del cuerpo. No significa que debamos borrar todos los encabezados en un pipeline de ingesta. Un título puede aportar el contexto que necesita un párrafo para interpretarse.

Del mismo modo, un footer repetido puede ser ruido para la búsqueda, pero contener un número de página o una fecha útil para la procedencia. La decisión de indexarlo y la decisión de conservarlo como metadata son diferentes.

La trazabilidad permite revisar esa política sin volver a adivinar qué se eliminó. Guardar solo el texto ya filtrado haría más difícil corregirla después.

## Medimos el orden contra una referencia, no la comprensión del documento

La referencia contiene primero todas las líneas de la columna izquierda y después las de la derecha. Está escrita en el fixture antes de evaluar las estrategias.

Comparamos las cadenas del cuerpo mediante la misma distancia de caracteres de la entrega de OCR, con NFC y whitespace plegado. En 634 caracteres de referencia observamos:

<div role="region" aria-label="Comparación de orden de lectura" tabindex="0" style="max-width:100%;overflow-x:auto">

| Recorrido | Ediciones | Distancia normalizada |
| --- | ---: | ---: |
| Orden emitido en el XML | 435 | 0,6861 |
| Agrupación por filas y x | 435 | 0,6861 |
| Columnas de la plantilla conocida | 0 | 0 |

</div>

No llamamos a 0,6861 «tasa de error del OCR»: aquí trabajamos con texto digital y estamos cambiando su secuencia. La misma función de distancia responde una pregunta diferente según qué cadenas comparemos.

El cero de la regla por columnas demuestra coincidencia con esta referencia controlada. No demuestra que se haya entendido el significado de cada paso, que se hayan detectado todas las regiones o que la regla generalice a otra página.

<img src="/assets/interactive/document-ingestion/layout-order.svg" alt="Distancia normalizada respecto al orden esperado: el XML y el recorrido por filas tienen 435 ediciones sobre 634 caracteres; la regla de columnas conocidas coincide con la referencia." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Las tablas necesitan relaciones que una cadena puede ocultar

En una tabla, leer todas las celdas por columnas puede ser tan incorrecto como leer dos procedimientos por filas. Una fila puede relacionar una opción, su valor y su descripción. Separar esas celdas destruye la asociación que hace útil la tabla.

El layout plantea por tanto una pregunta de estructura, además de geometría: qué regiones y elementos deben mantenerse juntos. Coordenadas ayudan a reconstruirla, pero no contienen por sí solas una decisión universal para toda página.

Este laboratorio no incluye detección de tablas, celdas fusionadas o notas al pie. Para incorporarlas necesitaríamos fixtures y referencias específicas. No presentamos el ejemplo de dos columnas como una solución para todas esas relaciones.

## Visor: observa el recorrido y revisa el texto resultante

En **Orden de lectura**, alterna entre XML, filas y columnas conocidas. La gráfica superpone el recorrido sobre las cajas del cuerpo y la lista muestra la secuencia exacta de palabras. Selecciona una para volver a su región original.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Órdenes de lectura conservados sobre un PDF real de dos columnas" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/document-ingestion/explorer.html) para leer los dos procedimientos y comparar sus recorridos sin cambiar el documento original.

## Garantías y límites

Las tres secuencias se derivan de las mismas palabras y cajas guardadas. El verificador comprueba que coincidan con la captura y recalcula sus distancias. La regla de columnas declara su corte, región y tolerancia; no utiliza preguntas de recuperación para seleccionar un resultado favorable.

Todavía no hemos comparado índices construidos con distintos chunks. Primero estamos asegurando que el contenido del que partirán mantenga una estructura revisable. El efecto sobre recuperación se medirá en la última parte de la serie, con un protocolo propio.

## Ejercicio: identifica dónde falla tu regla

Localiza «Restaurar requiere dos pasos» y sigue la secuencia por filas. Anota qué frase ajena se introduce antes del primer paso. Después comprueba el recorrido por columnas.

Imagina que añadimos un encabezado de ancho completo dentro del cuerpo. Explica por qué clasificar cada palabra únicamente por su x puede partirlo en dos. Escribe qué evidencia necesitarías conservar para corregir ese caso y qué nuevo fixture añadirías antes de cambiar la heurística.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) contiene el [ordenamiento](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/parsing.mjs), la [plantilla y protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/protocol.json) y el [PDF de columnas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/fixtures/columns.pdf).

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz, tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify
```

La auditoría utiliza las cajas conservadas; no vuelve a ejecutar Poppler ni cambia el PDF para mejorar el resultado.

## Referencias

- [Poppler: opciones de layout, raw y bounding boxes](https://manpages.debian.org/trixie/poppler-utils/pdftotext.1.en.html).
- [PDF-LIB: creación y disposición de contenido PDF](https://pdf-lib.js.org/).
