---
id: "VEC-PGVECTOR"
title: "pgvector: guardar embeddings en PostgreSQL y comprobar cómo se buscan"
published: "2026-10-31T14:00:00Z"
locale: "es"
translationKey: "vector-retrieval-pgvector"
slug: "pgvector-postgresql-distancias-hnsw-planes-ejecucion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-FAISS"]
description: "Un laboratorio de pgvector con dimensiones, consultas parametrizadas, cosine distance y planes reales: por qué crear HNSW no garantiza que se utilice ni que LIMIT devuelva diez filas."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["postgresql", "pgvector", "hnsw", "vector-search"]
---

Creamos un índice HNSW y la consulta siguió recorriendo toda la tabla. Cuando forzamos el acceso al índice con `ef_search = 4`, una petición de diez vecinos devolvió cuatro. Ambos comportamientos quedaron registrados en los planes de ejecución del laboratorio.

Para integrar **pgvector** conviene entender tres decisiones distintas: qué representación guardamos, qué distancia consultamos y qué plan ejecuta PostgreSQL. Tener una columna de vectores y un índice creado todavía no demuestra que el buscador haga lo que esperamos.

La [entrega sobre FAISS](/posts/faiss-indices-flat-hnsw-persistencia-ids) trabajaba con un índice nativo dentro del proceso. Aquí guardamos los mismos mil vectores en **PostgreSQL 17.11 con pgvector 0.8.7** y consultamos mediante un cliente Node. Los resultados proceden de una captura local conservada, no de una simulación del navegador.

## Qué cambia al guardar los vectores en PostgreSQL

**pgvector** añade tipos, operadores e índices vectoriales a PostgreSQL. En este laboratorio, cada fila conserva el ID, el texto, la versión de la representación y su embedding. La aplicación obtiene el ID y la distancia de una consulta SQL; deja de traducir posiciones de una matriz FAISS mediante un array externo.

Esto permite mantener texto y vector dentro de una misma transacción de base de datos. Sigue siendo responsabilidad de la aplicación generar una representación coherente: una transacción puede guardar de forma atómica un vector producido por el modelo equivocado.

El laboratorio no ejecuta el encoder dentro de PostgreSQL. Carga los vectores ya generados en la primera entrega y conserva sus hashes. Así, cambiar el motor de búsqueda no cambia también los datos con los que lo comparamos.

Los veinte documentos originales tienen etiquetas de relevancia. Los otros 980 son registros de control del índice sin esas etiquetas. Todos tienen embeddings reales, pero esa diferencia importa al evaluar: aquí comparamos vecinos geométricos, no la utilidad semántica de mil documentos.

## La dimensión detecta algunos errores; la versión identifica la representación

Este es el esquema ejecutado por `bench-postgres.mjs`, mostrado con saltos de línea:

```sql
CREATE TABLE documents (
  id text PRIMARY KEY,
  body text NOT NULL,
  representation_version text NOT NULL,
  embedding vector(384) NOT NULL
)
```

**vector(384)** establece la dimensión esperada. Un vector de otro tamaño no puede almacenarse en esa columna. `NOT NULL` impide omitirlo, pero ninguna de esas restricciones comprueba que proceda de nuestro encoder.

Dos modelos pueden producir 384 componentes y situar sus textos en espacios incompatibles. Por eso guardamos también `representation_version`: modelo, revisión, ejecución q8, mean pooling y normalización float32. No basta con identificar el nombre comercial del modelo.

La columna es trazabilidad, no una validación automática de compatibilidad. En esta tabla temporal cargamos una única versión y la consulta no filtra por ella. Si una aplicación admite varias versiones, necesita decidir cómo separarlas y cómo seleccionar la correspondiente a cada consulta. Mezclarlas por tener la misma dimensión haría que SQL comparase números válidos sin una interpretación compartida.

La carga utiliza una transacción y parámetros para ID, texto, versión y vector. Los vectores finitos y normalizados se serializan como arrays numéricos y se convierten mediante `::vector`; no se concatenan textos del usuario dentro del SQL.

<img src="/assets/visuals/vector-retrieval/VEC-PGVECTOR.svg" alt="Un vector de consulta de la misma versión llega a SQL parametrizado. PostgreSQL escoge un recorrido exacto o un índice HNSW. EXPLAIN permite comprobar el camino y las filas devueltas." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Cosine distance ordena de menor a mayor

La consulta real del laboratorio es:

```sql
SELECT id, embedding <=> $1::vector AS distance
FROM documents
ORDER BY embedding <=> $1::vector
LIMIT $2
```

**`<=>`** devuelve cosine distance. Una distancia menor indica mayor proximidad según esa métrica. Si dos vectores tienen cosine similarity 0,8, su cosine distance es 0,2; no debemos ordenar esta distancia como si fuese una similitud creciente.

`$1` recibe el vector de la consulta y `$2`, el límite de diez filas. La sentencia mantiene la distancia directamente en `ORDER BY` y orden ascendente, la forma que el índice de distancia puede aprovechar. La [documentación de pgvector](https://github.com/pgvector/pgvector#querying) describe sus operadores y las condiciones de acceso al índice.

El cliente utiliza el mismo vector normalizado que en el control nativo. Aun así, no intercambiamos sus distancias: FAISS FlatL2 devolvía squared L2, mientras que aquí leemos cosine distance. Sobre vectores unitarios sus ordenaciones están relacionadas, pero las escalas numéricas son diferentes y la aritmética float32 puede introducir diferencias pequeñas.

Para cada resultado comprobamos la distancia con una implementación independiente. El recall de HNSW se calcula contra la referencia exacta del propio PostgreSQL. Así no atribuimos automáticamente al recorrido aproximado una diferencia que podría venir de dos implementaciones numéricas distintas.

## Antes de HNSW guardamos una referencia exacta

La primera fase ejecuta las veinte consultas antes de crear el índice vectorial. Para Q01, el plan guardado contiene este recorrido, simplificado a sus nodos:

```text
Limit: 10 filas
└─ Sort: top-N heapsort
   └─ Seq Scan sobre documents: 1.000 filas
```

El scan calcula distancias sobre los registros de la tabla; el ordenamiento mantiene los mejores resultados solicitados. No confundimos `Sort` con ordenar necesariamente mil resultados mediante un sort completo: el plan indica **top-N heapsort**.

Esta fase conserva los diez IDs exactos de cada consulta y después mide 600 peticiones. Esos IDs constituyen la referencia para preguntar cuántos vecinos pierde HNSW.

**EXPLAIN ANALYZE** ejecuta la consulta y añade medidas observadas al plan. El laboratorio solicita también **BUFFERS** y formato JSON para inspeccionarlo con código. Los costes estimados del planner y sus tiempos observados son campos distintos; la [documentación de PostgreSQL](https://www.postgresql.org/docs/17/using-explain.html) explica cómo interpretarlos.

## Crear HNSW no obliga al planner a utilizarlo

El índice ejecutado usa esta configuración:

```sql
CREATE INDEX documents_embedding_hnsw ON documents
USING hnsw (embedding vector_cosine_ops)
WITH (m=16, ef_construction=40)
```

**vector_cosine_ops** corresponde a la distancia utilizada por la consulta. `m` y `ef_construction` pertenecen a la construcción del grafo, explicada en la [entrega sobre HNSW](/posts/hnsw-grafo-capas-m-efsearch-recall).

Después de crear el índice guardamos otro plan sin alterar la elección del planner. En esta tabla pequeña, siguió utilizando **Seq Scan y top-N heapsort**. Crear el índice no convirtió automáticamente esa consulta en una búsqueda aproximada.

Para estudiar HNSW, el protocolo desactiva la preferencia por scans secuenciales mediante `enable_seqscan = off` en la conexión de laboratorio. Después exige un **Index Scan** real sobre `documents_embedding_hnsw`, con ejecuciones observadas. No deduce su uso a partir de que el índice exista.

Este ajuste sirve para el experimento. No demuestra que debamos forzar ese plan en una aplicación ni que el planner se haya equivocado. En una tabla de mil filas, el acceso exhaustivo puede ser una elección razonable.

## LIMIT 10 no completa candidatos que HNSW no encontró

Probamos `hnsw.ef_search` con 4, 16 y 64. El protocolo mantiene `hnsw.iterative_scan = off`, por lo que no activa exploración iterativa adicional para completar resultados.

La captura conserva estos valores, promediando el recall de las veinte consultas:

<div role="region" aria-label="Resultados conservados de pgvector" tabindex="0" style="max-width:100%;overflow-x:auto">

| Estrategia | Filas devueltas por consulta | Recall de vecinos @10 |
| --- | ---: | ---: |
| Exacta | 10 | 1,000 |
| HNSW, ef_search 4 | 4 | 0,355 |
| HNSW, ef_search 16 | 10 | 0,750 |
| HNSW, ef_search 64 | 10 | 0,870 |

</div>

Con presupuesto cuatro, el máximo recall posible frente a diez IDs era 0,4. El valor observado fue menor porque algunas de esas cuatro filas tampoco pertenecían al top diez exacto. El denominador sigue siendo diez: dividir entre las filas devueltas ocultaría vecinos perdidos.

`LIMIT` limita la salida; no promete que el acceso aproximado produzca ese número de candidatos. La documentación explica [los resultados incompletos de HNSW y las iterative scans](https://github.com/pgvector/pgvector#why-are-there-less-results-for-a-query-after-adding-an-hnsw-index). Nuestro caso conserva deliberadamente esa configuración baja en lugar de corregirla en silencio.

Tampoco trasladamos el resultado de pgvector a FAISS: son implementaciones y grafos distintos. Compartir el nombre HNSW y algunos parámetros no obliga a recuperar exactamente los mismos IDs.

<img src="/assets/interactive/vector-retrieval/pg-recall.svg" alt="Recall medio de vecinos en pgvector: 0,355 con ef4, 0,75 con ef16 y 0,87 con ef64. La referencia es el top diez exacto de PostgreSQL." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Los filtros necesitan su propia evaluación

Esta consulta no tiene filtros de categoría, versión ni permisos. Añadirlos cambia el conjunto de candidatos aceptables y exige una referencia exacta calculada con las mismas condiciones.

Si una aplicación descarta después resultados que el usuario no puede ver, puede acabar con menos documentos útiles. Eso tampoco permite relajar el control de acceso para completar la pantalla. Deben comprobarse por separado el aislamiento, la cantidad devuelta y el recall dentro del conjunto autorizado.

La captura actual no mide esos escenarios. No inferimos su comportamiento a partir del ensayo sin filtros ni presentamos la columna de versión como un mecanismo de aislamiento ya implementado.

## Visor: inspecciona el plan y los vecinos guardados

Abre **Vecinos pgvector**, selecciona Q01 y alterna entre las tres configuraciones HNSW. El diagrama compara sus IDs con la referencia exacta del mismo motor. Con `hnsw-ef4` verás cuatro resultados, no seis casillas rellenadas con datos inventados.

Los planes incluyen el estado anterior al índice, el posterior sin forzar y el plan HNSW de cada presupuesto. Las tablas muestran cosine distance; el panel FAISS conserva su escala squared L2 por separado.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Planes de PostgreSQL y vecinos exactos y HNSW de pgvector" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para recorrer las tablas y los planes con más espacio.

## Garantías y límites

El laboratorio verificó carga, dimensión, distancia independiente, referencia exacta y uso efectivo del índice aproximado. Conserva las cuatro estrategias, incluidas las respuestas incompletas. El visor reproduce esos datos; no mantiene un PostgreSQL accesible al lector.

La prueba usó un contenedor temporal, un cliente y mil registros sintéticos. No mide concurrencia, filtros, cambios mientras se consulta, mantenimiento del índice ni recuperación ante fallos. Los tiempos del cliente incluyen comunicación local y parsing; no son comparables directamente con la llamada nativa medida en FAISS.

## Ejercicio: demuestra el acceso antes de interpretarlo

Inspecciona `plans.unforcedAfterIndex` en la captura. Localiza el scan y explica por qué crear el índice no prueba su uso. Después compara ese árbol con `plans.hnsw-ef4` y sus filas observadas.

Para una consulta con cuatro resultados y tres IDs compartidos con el top diez exacto, calcula el recall: 3/10 = 0,3. Explica qué error cometerías al informar 3/4 como recall de vecinos @10.

## Código completo y pruebas

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) incluye el [script SQL y cliente](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/bench-postgres.mjs), el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/postgres-protocol.json) y la [captura con planes y peticiones](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/postgres.json).

Puedes clonarlo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz, tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/vector-retrieval verify
```

La verificación recalcula distancias y métricas sin iniciar Docker. El benchmark original requiere el runtime fijado y se niega a sobrescribir la captura existente; el README distingue ambos recorridos.

## Referencias

- [pgvector: consultas, índices y operadores](https://github.com/pgvector/pgvector).
- [pgvector: resultados incompletos con HNSW](https://github.com/pgvector/pgvector#why-are-there-less-results-for-a-query-after-adding-an-hnsw-index).
- [PostgreSQL 17: lectura de EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html).
