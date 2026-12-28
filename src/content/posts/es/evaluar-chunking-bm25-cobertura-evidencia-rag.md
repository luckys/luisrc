---
id: "INGEST-EVALUATION"
title: "Evaluar chunking: comprobar qué evidencia llega al top k"
published: "2026-11-03T10:00:00Z"
locale: "es"
translationKey: "document-ingestion-evaluation"
slug: "evaluar-chunking-bm25-cobertura-evidencia-rag"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OVERLAP"]
description: "Comparación real de cuatro particiones con BM25 fijo: gold por rangos, alternativas de fuente, cobertura, completitud y redundancia. Incluye regresiones y preguntas sin respuesta."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["retrieval", "evaluation", "chunking", "rag"]
---

Las cuatro particiones cubren el corpus completo y caben bajo el límite del tokenizer. Sin embargo, para una misma pregunta no recuperan los mismos datos. La prueba de cobertura del índice no demuestra que el buscador vaya a devolver la evidencia necesaria.

Evaluar **chunking** requiere conectar una pregunta con los fragmentos que permiten responderla. Contar chunks o inspeccionar un par de resultados agradables no basta para comparar políticas. Necesitamos fijar las preguntas, declarar qué información exigen y conservar también los fallos.

Cerramos la serie de ingesta comparando tamaño, fronteras semánticas y dos variantes de [overlap](/posts/overlap-chunks-ventanas-contexto-coste). Usaremos el mismo **BM25** en las cuatro y mediremos evidencia presente en los resultados. No hay generación de respuestas ni comparación entre buscadores léxicos y vectoriales en este ensayo.

## El gold se ancla a la fuente antes de ver los rankings

El **gold** expresa qué esperamos encontrar para cada pregunta. En lugar de etiquetar IDs de chunks, etiquetamos rangos de las representaciones originales: cambiar la partición cambia los IDs, pero no debería cambiar qué información responde a la consulta.

Por ejemplo, Q04 pregunta dónde restaurar y qué entorno no debemos modificar. Son dos hechos requeridos. La evaluación considera la respuesta completa cuando los resultados contienen evidencia suficiente para ambos.

Un mismo hecho puede aparecer en más de una fuente. Para la retención de copias, RUNBOOK y COLUMNS ofrecen alternativas aceptables. No exigimos recuperar las dos: cualquiera de los rangos etiquetados puede justificar ese hecho.

La relación es **todos los hechos, alguna alternativa por hecho**. Esta distinción evita penalizar una recuperación correcta solo porque eligió otra fuente válida. También exige cuidado editorial: las alternativas deben sostener realmente el mismo dato, sin omitir condiciones importantes.

Antes de ejecutar la inferencia nueva y los rankings guardamos **20 preguntas** con sus etiquetas: 10 de desarrollo, 8 test con respuesta y 2 negativas test. El corpus sintético ya era conocido al escribirlas. Separar los grupos permite leer resultados por conjunto, pero no convierte este ensayo en un test ciego ni garantiza independencia estadística.

## Cada rango tiene que seguir apuntando a la misma versión

El preparador busca cada cita exacta en el texto canónico y exige que aparezca una sola vez. Después resuelve el rango hasta las unidades del registro. Una cita ausente o ambigua hace fallar la preparación.

Conservamos documento, **representationId**, offsets y ordinales requeridos. Si cambia la representación, las etiquetas antiguas necesitan revisión: no aceptamos que un chunk de otra versión justifique el dato solo porque tenga los mismos números de ordinal.

Al reunir contexto, el evaluador construye este conjunto de unidades versionadas:

```javascript
for(const chunk of top){
  if(!chunk.representationId||!Number.isInteger(chunk.first)||!Number.isInteger(chunk.last)||chunk.last<=chunk.first)throw Error('Chunk sin rango versionado');
  for(let ordinal=chunk.first;ordinal<chunk.last;ordinal++){context.add(chunk.representationId+':'+ordinal);contextUnits++;}
}
```

Es un fragmento de `evidenceMetrics`; la [función completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/chunking.mjs) incluye validación de k y cálculo por alternativa. El conjunto evita contar dos veces una unidad repetida por overlap; `contextUnits` conserva, por separado, todas sus apariciones.

<img src="/assets/visuals/document-ingestion/INGEST-EVALUATION.svg" alt="Preguntas con rangos gold fijados antes de buscar. Cuatro particiones alimentan cuatro índices BM25 con la misma configuración. El top 3 se compara con hechos y alternativas versionadas." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Cobertura parcial y respuesta completa cuentan cosas distintas

Para cada alternativa calculamos qué fracción de sus unidades requeridas aparece en la unión de los resultados. La cobertura de un hecho es la mayor cobertura entre sus alternativas; la de una pregunta es la media entre sus hechos.

```text
cobertura(alternativa) = unidades requeridas presentes / unidades requeridas
cobertura(hecho) = máximo de las coberturas de sus alternativas
cobertura(pregunta) = media de las coberturas de sus hechos
```

Si una pregunta exige dos hechos y recuperamos íntegro uno y la mitad del otro, su cobertura es `(1 + 0,5) / 2 = 0,75`. Cada hecho pesa igual, aunque sus citas tengan longitudes diferentes.

La **completitud** es más estricta: todos los hechos deben tener al menos una alternativa cubierta por entero. No unimos mitades de dos alternativas distintas para declarar completo un hecho. Y dos chunks pueden completar juntos una misma alternativa si entre ambos contienen todas sus unidades.

La métrica es deliberadamente verificable, pero tiene límites. Mide cobertura de los rangos seleccionados, no comprensión del significado. Puede penalizar una paráfrasis válida que no hayamos etiquetado o exigir palabras que un humano no necesite. Por eso conservamos las citas y revisamos casos, además de promedios.

### Una unión completa puede depender de varios fragmentos

Supongamos que un hecho requiere las unidades `[0, 4)` de la representación `v1`. El primer resultado contiene `[0, 2)` y el segundo `[2, 4)`. Cada uno cubre la mitad; juntos cubren el hecho completo. La métrica de esta serie devuelve cobertura **1** y completitud **true** para la unión, aunque ningún chunk por separado contenga todo el rango.

Eso es útil si la aplicación entrega ambos fragmentos y los interpreta juntos. No demuestra que un único fragmento baste ni que un generador vaya a combinar correctamente información repartida. Si una interfaz muestra solo el primer resultado, o elimina uno de ellos para ajustarse al presupuesto de contexto, esa completitud ya no describe la evidencia que recibe el consumidor.

El [diagnóstico complementario](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/evidence-granularity.mjs) compara la unión con cada chunk individual. Para el ejemplo devuelve cobertura 0,5 por chunk, cobertura 1 para la unión y ningún chunk completo. Su prueba también comprueba que no se mezclen unidades de versiones diferentes. Es un caso didáctico adicional; no altera las métricas de los 80 rankings archivados.

## Mantenemos BM25 fijo y reconstruimos cada índice

Usamos el analizador `fold` del laboratorio P106 y **BM25 con k1 = 1,2 y b = 0,75**. Indexamos únicamente el cuerpo del chunk: sin títulos añadidos, query expansion ni reranking. El corte de evaluación es **top 3**.

La [documentación de BM25 de Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity) explica la saturación de frecuencia controlada por k1 y la normalización por longitud controlada por b. Aquí ejecutamos una implementación didáctica propia, no el motor de Elasticsearch.

La fórmula y los parámetros son los mismos, pero cada partición necesita su propio índice. Tamaño produce 13 elementos, semántico 44, overlap 4 produce 14 y overlap 8 produce 16. Cambian el número de elementos, sus longitudes y cuántos contienen cada término.

Esas estadísticas modifican los scores y el orden. Son parte del efecto de fragmentar de otra manera; no tendría sentido congelar los datos estadísticos de una partición para fingir que las demás contienen los mismos documentos. Tampoco debemos interpretar scores absolutos de índices distintos como si fueran probabilidades comparables.

## Las ocho preguntas test muestran diferencias que el contador no veía

Estos resultados usan solo las ocho preguntas test con respuesta. La cobertura es una media por pregunta; la completitud es la proporción de preguntas que reúnen todos sus hechos. La redundancia cuenta unidades repetidas de una misma representación dentro del top 3.

<div role="region" aria-label="Resultados de recuperación en ocho preguntas test con respuesta" tabindex="0" style="max-width:100%;overflow-x:auto">

| Estrategia | Cobertura media | Preguntas completas | Redundancia media |
| --- | ---: | ---: | ---: |
| Tamaño 32 | 0,9792 | 7/8 | 0 |
| Semántico 32 | 0,8125 | 6/8 | 0 |
| Overlap 4 | 0,9653 | 7/8 | 0,0394 |
| Overlap 8 | 1 | 8/8 | 0,0843 |

</div>

<img src="/assets/interactive/document-ingestion/retrieval-evidence.svg" alt="Cobertura y completitud top 3: tamaño 97,9% y 87,5%; semántico 81,25% y 75%; overlap 4 96,5% y 87,5%; overlap 8 100% en ambas, sobre ocho preguntas conocidas con respuesta." width="360" height="480" loading="lazy" style="width:100%;height:auto" />

Overlap 8 llega a toda la evidencia etiquetada de este grupo, a cambio de más unidades indexadas y más contexto repetido. Con ocho preguntas, una respuesta completa adicional mueve la tasa 12,5 puntos porcentuales. No tenemos base para extrapolar ese 100% a documentos nuevos.

En desarrollo, las cuatro estrategias completan 9 de 10 preguntas. Sus coberturas medias son 0,9875, 0,95, 0,95 y 0,975, respectivamente. No hemos elegido un nuevo umbral ni otra configuración después de ver los resultados test.

## Los casos individuales explican por qué cambia el promedio

En **Q17**, sobre reconstruir el índice y cambiarlo solo después de comprobarlo, la política semántica obtiene cobertura cero; tamaño y ambos overlaps obtienen uno. Tener fragmentos pequeños y delimitados por frases no garantiza que el ranking seleccione las frases necesarias.

En **Q18**, sobre identificación y revisión del documento, semántico y overlap 8 sí completan la evidencia. Tamaño alcanza 0,8333 y overlap 4, 0,7222. La estrategia semántica también tiene un caso favorable que debemos conservar.

En **Q04**, de desarrollo, tamaño completa los dos hechos y overlap 8 baja a 0,75. En **Q07**, tamaño y semántico completan la evidencia mientras overlap 4 queda en 0,5. Mirar solo la fila test de overlap 8 ocultaría una regresión conocida.

Los [80 rankings completos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/retrieval.json) permiten comprobar estos casos, sus scores y los términos que contribuyeron a ellos. Un promedio local sirve para comparar este ensayo, no para declarar un ganador universal.

## Las preguntas negativas no tienen cobertura perfecta

Q19 pregunta por el índice glucémico del pan, información ausente del corpus. Las cuatro estrategias devuelven tres chunks por coincidencias léxicas, aunque ninguno contenga la respuesta etiquetada. Q20, «telescopio lunar calibración», no devuelve resultados en ninguna variante.

Para ambas, cobertura y completitud son **null**, porque no hay hechos gold que cubrir. No asignamos uno por cumplir un conjunto vacío ni las mezclamos con el promedio de preguntas con respuesta.

También conservamos cuántos resultados devolvió el buscador. Una redundancia cero con contexto vacío no significa éxito: significa que no hubo unidades que repetir. Dos preguntas negativas no bastan para calibrar una política de abstención; harían falta más casos y una evaluación específica.

## Visor: comprueba qué texto justifica cada hecho

En **Recuperación**, selecciona Q17 o Q18 y compara las cuatro estrategias. Abre los hechos requeridos y sus alternativas. El detalle de cada resultado conserva identidad y rango; el resumen muestra cobertura, completitud y redundancia.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Comparación de rankings BM25 guardados con gold versionado y cobertura por hecho" width="100%" height="1100" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El deslizador k inspecciona más o menos posiciones del ranking ya guardado. La tabla del artículo permanece en k = 3. No se ejecuta otra búsqueda, no se invoca un modelo y cambiar ese control no genera nuevas pruebas de rendimiento.

## Reproducir las comprobaciones y plantear el siguiente ensayo

El verificador comprueba las fuentes por hash, las 41 distancias, los rangos de cuatro particiones y las métricas. Reconstruye los cuatro índices BM25 y reproduce los 80 rankings sin repetir el encoder. El modo opcional del README reproduce también los IDs del tokenizer local.

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`, instala con pnpm y ejecuta:

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:chunks
```

Como ejercicio, añade una pregunta sobre una condición que ninguna etiqueta actual cubra. Define los hechos y rangos antes de buscar, en una nueva versión del protocolo. Conserva su resultado aunque contradiga la tendencia anterior.

La ficha de ingesta queda desarrollada con parsing, OCR, layout, provenance, deduplicación, fragmentación e indexación comparada. El siguiente problema del roadmap es distinto: comparar **retrieval léxico, denso e híbrido**. El [protocolo y las capturas de este laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) permiten mantener fija la preparación del corpus cuando llegue esa comparación.
