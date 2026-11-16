---
id: "INGEST-OVERLAP"
title: "Overlap entre chunks: conservar contexto también repite trabajo"
published: "2026-11-03T09:00:00Z"
locale: "es"
translationKey: "document-ingestion-overlap"
slug: "overlap-chunks-ventanas-contexto-coste"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-SEMANTIC"]
description: "Cómo implementar ventanas con overlap sin perder contenido ni crear colas redundantes. Medimos unidades repetidas, tokens y casos donde el solapamiento mejora o empeora la recuperación."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["chunking", "overlap", "rag", "document-ingestion"]
---

Una frontera de tamaño puede dejar una condición en un chunk y su consecuencia en el siguiente. Repetir parte del texto en ambos parece una solución razonable. En nuestro ensayo ayudó a completar algunas respuestas, pero también desplazó evidencia necesaria en otras.

El **overlap** es la parte compartida entre ventanas consecutivas. Hace que una zona cercana al corte tenga más de una oportunidad de aparecer en los resultados de búsqueda. Esa oportunidad adicional tiene un coste: almacenamos y procesamos contenido repetido, y varios resultados pueden gastar el espacio disponible en casi lo mismo.

Después del [chunking semántico](/posts/chunking-semantico-embeddings-fronteras-presupuesto), volvemos a las ventanas mecánicas de 32 unidades. Mantendremos el tamaño y cambiaremos únicamente el solapamiento para entender su efecto.

## El paso de la ventana determina cuánto se repite

Con presupuesto **B** y overlap **O**, avanzamos **B − O** unidades. El presupuesto limita cada ventana; el paso determina dónde comienza la siguiente.

```text
presupuesto = 32
overlap = 8
paso = 32 − 8 = 24

primera ventana: [0, 32)
segunda ventana: [24, 56)
zona compartida: [24, 32) → 8 unidades
```

Los intervalos incluyen el primer ordinal y excluyen el último. Seguimos contando unidades del registro de origen, no tokens del modelo. Una unidad puede ocupar varios tokens y el tokenizer añade además sus special tokens.

Sin overlap, el paso es 32. Con overlap 4, avanza 28. Con overlap 8, avanza 24. No rellenamos el final de un documento con el principio del siguiente: cada fragmento conserva una representación y una versión concretas.

El valor debe cumplir **0 ≤ O < B**. Con O igual al presupuesto, el paso sería cero y el bucle no avanzaría. Con un valor mayor, retrocedería. Rechazar esa configuración forma parte del contrato del algoritmo.

## La última ventana necesita una condición de parada

No basta con avanzar mientras el inicio sea menor que la longitud. Cuando una ventana ya llega al final, continuar puede crear otra que esté completamente contenida en ella.

Por ejemplo, sobre ocho unidades, presupuesto cuatro y overlap dos, queremos `[0,4)`, `[2,6)` y `[4,8)`. Una ventana adicional `[6,8)` solo repetiría contenido que ya aparece íntegro en la anterior.

Esta es la función del laboratorio:

```javascript
export function overlapWindows(document,budget,overlap) {
 if(!Number.isInteger(budget)||budget<1||!Number.isInteger(overlap)||overlap<0||overlap>=budget)throw Error('Overlap inválido');
 if(!overlap)return wordWindows(document,budget);
 const chunks=[],policy='word-overlap/v1:'+JSON.stringify({budget,overlap});
 for(let first=0;first<document.units.length;first+=budget-overlap){
  const last=Math.min(first+budget,document.units.length);chunks.push(makeChunk(document,first,last,policy,budget));
  if(last===document.units.length)break;
 }
 return chunks;
}
```

`makeChunk` obtiene texto y offsets del registro, y deriva un ID de la representación, la política y el rango. `wordWindows` reutiliza la baseline cuando O es cero, incluidos sus IDs. Ambas funciones están en el [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/chunking.mjs) y en [ledger.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/ledger.mjs).

El `break` conserva la última ventana, aunque sea corta, y evita la cola enteramente redundante. No elimina el solapamiento que hemos decidido introducir; elimina una ventana adicional que ya no ampliaría la cobertura.

<img src="/assets/visuals/document-ingestion/INGEST-OVERLAP.svg" alt="Presupuesto 32, overlap 8 y paso 24. Ventanas adyacentes comparten ordinales, mantienen la procedencia y dejan de generarse cuando una alcanza el final." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Contar apariciones y contar contenido único son operaciones diferentes

Las tres representaciones suman **367 unidades únicas**. Esa cantidad permanece constante en las tres variantes: todas cubren el corpus completo.

Si sumamos las longitudes de todos los chunks, las unidades compartidas cuentan varias veces. Restar las únicas nos permite medir cuánto texto repetimos bajo este contrato:

<div role="region" aria-label="Coste observado de las ventanas con overlap" tabindex="0" style="max-width:100%;overflow-x:auto">

| Overlap | Paso | Chunks | Apariciones de unidades | Repetidas | Tokens del modelo, suma |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 32 | 13 | 367 | 0 | 530 |
| 4 | 28 | 14 | 411 | 44 | 593 |
| 8 | 24 | 16 | 471 | 104 | 682 |

</div>

Con overlap 4 aparecen unas **1,12 veces** las unidades originales; con overlap 8, unas **1,28 veces**. No significa que cada unidad se repita exactamente esa cantidad: es el cociente entre apariciones totales y unidades únicas.

Las secuencias del tokenizer se contaron realmente, sin truncation. En las tres variantes el máximo observado por chunk fue de 52 tokens y todos quedaron bajo el límite de trabajo de 128. La suma crece por el contenido repetido y por cómo quedan distribuidos los fragmentos y sus special tokens.

<img src="/assets/interactive/document-ingestion/overlap-cost.svg" alt="Las tres variantes conservan 367 unidades únicas; las de overlap 4 y 8 añaden respectivamente 44 y 104 apariciones repetidas." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

Son contadores de este corpus. No hemos convertido esas diferencias en milisegundos ni en euros: dependerían del sistema de indexación, del encoder posterior, del almacenamiento y de qué fragmentos llegasen al modelo que redacta la respuesta.

## Repetir una frontera puede reunir la evidencia que faltaba

Supongamos que una instrucción termina con «solo después de comprobar el contenido» y el chunk anterior contiene la operación a la que se refiere. Una ventana desplazada puede incluir la operación y la condición en el mismo resultado.

En Q18 pedimos tanto la identificación estable del documento como la revisión que debe citarse. Con top 3, la baseline cubrió **0,8333** de la evidencia etiquetada y overlap 8 llegó a **1**. En las ocho preguntas test con respuesta, esa variante completó las ocho, frente a siete de tamaño.

Lo que mejora es la evidencia contenida en la unión de los resultados. Todavía no hay un modelo redactando una respuesta. No podemos deducir que la respuesta final vaya a ser correcta únicamente porque sus fuentes estén presentes.

## Más overlap también puede desplazar información útil

La consulta Q04 pide el directorio aislado y la prohibición de escribir en producción. Tamaño cubrió los dos hechos; overlap 8 obtuvo cobertura **0,75** y dejó la respuesta incompleta según las etiquetas.

Otro ejemplo es Q07, sobre el informe de restauración. Tamaño conservó toda la evidencia; overlap 4 cubrió **0,5**. Esos casos pertenecen al conjunto de desarrollo y se mantienen visibles junto a los resultados favorables del test.

El buscador tiene un número limitado de posiciones, **top 3** en esta comparación. Al cambiar las ventanas, cambian los candidatos y las estadísticas del índice. Un fragmento adicional puede adelantar a otro que aportaba un dato distinto.

Por tanto, añadir overlap no es una operación que solo pueda mejorar la recuperación. El texto original sigue cubierto por el índice, pero la búsqueda no devuelve todo el índice para cada pregunta.

## La redundancia del contexto se calcula sobre lo recuperado

El coste anterior sumaba todos los chunks indexados. Para el contexto enviado después a un modelo, necesitamos otra medida: cuánto se repite dentro de los chunks que realmente recuperamos.

```text
redundancia = 1 − unidades únicas recuperadas / apariciones recuperadas
```

Una unidad se identifica por **representationId y ordinal**. Dos chunks que contienen el mismo ordinal de la misma representación repiten esa unidad. Un texto de otra versión tiene una identidad distinta aunque conserve palabras parecidas.

En las ocho preguntas test, la redundancia media del contexto top 3 fue **0** para tamaño, **0,0394** para overlap 4 y **0,0843** para overlap 8. No es el mismo porcentaje que la inflación del índice completo: cada consulta recupera una selección diferente.

Esta definición tampoco detecta hechos equivalentes escritos en documentos distintos. Si RUNBOOK y COLUMNS explican lo mismo con otros ordinales, no cuentan como la misma unidad. La [evaluación siguiente](/posts/evaluar-chunking-bm25-cobertura-evidencia-rag) permite alternativas de fuente para medir evidencia sin exigir ambas.

## Visor: sigue las unidades repetidas hasta su chunk

En **Overlap**, elige un documento y cambia entre 0, 4 y 8 unidades compartidas. Cada casilla representa un ordinal: azul para una aparición y amarillo para dos. El borde blanco marca la ventana seleccionada.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Ventanas con overlap y cobertura por ordinal de cada representación" width="100%" height="1050" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El panel muestra cifras por documento; la tabla del artículo suma los tres representantes. El detalle conserva ID, versión y offsets. No se recalculan embeddings en el navegador.

Después abre **Recuperación**, selecciona Q04 y compara tamaño con overlap 8. Lee los hechos etiquetados y los tres textos devueltos. La diferencia se entiende mejor viendo qué falta que mirando únicamente el promedio.

## Prueba una frontera antes de elegir un porcentaje

Como ejercicio, localiza una condición que quede cerca de un corte en tamaño. Comprueba si overlap 4 u 8 la conserva junto a su instrucción. Después busca una pregunta que necesite un dato lejano y observa si los resultados repetidos ocupan posiciones que podrían aportarlo.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) incluye las tres particiones, las [pruebas de parada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/tests/chunking.test.mjs) y los [conteos reales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/chunking.json). Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala según su README.

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:chunks
```

Para entender por qué cambian los rankings, la [documentación de BM25 de Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity) explica el papel de la frecuencia y la longitud. El laboratorio utiliza su propia implementación didáctica de BM25, conservada desde P106; no ejecuta Elasticsearch. Su opción `discount_overlaps` se refiere a posiciones de tokens dentro de un índice, no al solapamiento entre chunks que medimos aquí.
