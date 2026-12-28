---
id: "VEC-MEASUREMENT"
title: "Recall y latencia: medir búsqueda vectorial sin comparar relojes distintos"
published: "2026-10-31T16:00:00Z"
locale: "es"
translationKey: "vector-retrieval-measurement"
slug: "medir-recall-latencia-busqueda-vectorial-percentiles"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-RELEVANCE"]
description: "Cómo interpretar recall de vecinos, p50 y p95 con capturas reales de FAISS y pgvector, separando ámbito del reloj, warmup, orden del experimento y relevancia semántica."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["benchmark", "latency", "recall", "vector-search"]
---

Una llamada nativa a HNSW registró un p95 de 0,091 ms. Una consulta de pgvector registró 1,821 ms. Poner ambos valores en una gráfica y concluir que el primer motor es veinte veces más rápido sería comparar dos recorridos diferentes.

El primer reloj rodeaba una llamada síncrona dentro del proceso. El segundo esperaba una consulta SQL completa por una conexión local. Antes de interpretar milisegundos necesitamos identificar qué ocurre entre el inicio y el final de cada medida.

La [entrega sobre relevancia](/posts/evaluar-busqueda-semantica-bm25-relevancia-metricas) evaluó si los documentos ayudaban a responder. Esta última entrega estudia el coste y las pérdidas del índice con las capturas de **FAISS** y **pgvector**, sin convertir sus resultados locales en una estimación de producción.

## Recall de vecinos y recall semántico tienen referencias diferentes

Para un top diez aproximado, el **neighbor recall @10** compara sus IDs con los diez devueltos por una búsqueda exacta sobre el mismo conjunto de vectores:

```text
neighbor recall@10 = |IDs aproximados ∩ IDs exactos| / 10
```

Si compartimos ocho IDs, el recall vale 0,8. No importa para esta métrica cuál aparece primero ni si esos documentos resuelven la pregunta. Mide conservación del conjunto geométrico elegido por la referencia.

En cambio, el **semantic recall @3** de la entrega anterior dividía los aciertos entre los documentos etiquetados como relevantes. Su universo eran veinte documentos evaluados, no mil registros. Cambian el denominador, el conjunto de candidatos y la pregunta que queremos responder.

Q06 ilustra la diferencia. El grafo FAISS M4 pierde D07 y D06 frente al top diez exacto, tanto con `efSearch = 16` como con 64. Sin embargo, el documento etiquetado como respuesta a esa consulta era D10. Recuperar mejor los vecinos exactos no demuestra por sí solo que el buscador haya resuelto el problema semántico.

El recall de vecinos necesita, además, una política de empates. La captura conserva las distancias de frontera entre las posiciones diez y once y el verificador comprueba tolerancias numéricas. No declaramos error de búsqueda únicamente porque dos motores ordenen de forma distinta distancias indistinguibles bajo su precisión.

### Un empate en la frontera cambia la interpretación del recall por ID

Supongamos que pedimos dos vecinos y las distancias exactas son A=0,1, B=0,2 y C=0,2. Una referencia determinista puede devolver `[A, B]`, mientras otra búsqueda devuelve `[A, C]`. El recall de IDs frente a esa referencia concreta es **1/2**, aunque ambos resultados contienen un vecino a 0,1 y otro empatado a 0,2.

El [diagnóstico de frontera](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/tie-boundary.mjs) muestra ambas lecturas: exige recuperar los puntos estrictamente más cercanos y permite intercambiar candidatos empatados para los puestos restantes. Así `[A, C]` satisface los dos puestos geométricos, pero `[B, C]` solo satisface uno porque omite A. Si se admiten distancias *casi* iguales, la tolerancia debe declararse antes: una tolerancia demasiado grande puede ocultar diferencias reales.

Es un control didáctico que requiere conocer las distancias de todo el conjunto y no reemplaza el recall por IDs de las tablas de esta captura. Tampoco convierte a los vecinos en documentos relevantes: resuelve únicamente cómo interpretar empates geométricos.

<img src="/assets/visuals/vector-retrieval/VEC-MEASUREMENT.svg" alt="Dos recorridos de medida: FAISS rodea la llamada nativa; pgvector incluye cliente, comunicación local, servidor y lectura del resultado. El encoder queda fuera de ambos. Recall usa la referencia exacta del mismo motor." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El protocolo fija el experimento antes de mirar sus resultados

La prueba usa mil documentos realmente codificados y veinte consultas ya convertidas en vectores. Hay tres rondas de **warmup** y treinta rondas medidas por estrategia: veinte consultas por treinta rondas producen **600 peticiones**.

FAISS conserva siete estrategias: FlatL2 y seis combinaciones HNSW de M4/M16 con efSearch 4/16/64. Son 4.200 medidas. pgvector conserva cuatro estrategias, exacta y tres HNSW, con 2.400 medidas. Las respuestas iniciales y sus vecinos se guardan aparte de esas rondas.

El warmup permite ejercitar el recorrido antes de las muestras registradas. No demuestra que el proceso haya alcanzado un estado estable ni elimina efectos de caché, asignación, planificación del sistema o carga externa. El protocolo conserva sus decisiones para que no se confunda ese ensayo con una medición controlada de todos esos factores.

Las consultas se repiten en orden Q01 a Q20. En FAISS las rondas recorren las estrategias en un orden fijo. En PostgreSQL medimos primero el recorrido exacto, creamos el índice y después medimos HNSW. El orden de fases no está aleatorizado, así que puede influir en el estado de caché.

Tampoco repetimos el ensayo hasta obtener una cifra atractiva: se guardan todas las peticiones de la captura original. Reproducir el verificador confirma cálculos e integridad; no obliga a que otra máquina obtenga los mismos tiempos.

## El reloj de FAISS mide una llamada nativa

En `bench-native.mjs`, el intervalo incluye la ejecución síncrona de `index.search` y la creación de sus resultados nativos. Los embeddings y el índice ya están preparados. Los cambios de `efSearch` ocurren fuera del intervalo y se comprueban mediante el getter nativo.

El mapping posterior de etiquetas a IDs no forma parte de esa medida. Tampoco hay una petición HTTP, conexión SQL, generación del embedding ni recuperación del texto para el usuario.

Con M16, estos fueron los valores agregados, redondeados a seis decimales:

<div role="region" aria-label="Captura de latencia nativa FAISS" tabindex="0" style="max-width:100%;overflow-x:auto">

| Estrategia | Recall medio @10 | p50, ms | p95, ms |
| --- | ---: | ---: | ---: |
| FlatL2 | 1,000 | 0,096659 | 0,122489 |
| HNSW M16, ef4 | 0,510 | 0,040008 | 0,050452 |
| HNSW M16, ef16 | 0,735 | 0,046535 | 0,058181 |
| HNSW M16, ef64 | 0,900 | 0,071235 | 0,091459 |

</div>

En esta captura, explorar más mejoró el recall medio y aumentó el tiempo medido. No todos los casos mejoraron: Q06 mantuvo ocho de diez vecinos con M4 al pasar de ef16 a ef64. Una media creciente puede ocultar consultas que no cambian.

Estos datos ayudan a estudiar el compromiso observado. No establecen el mejor parámetro para cualquier tamaño de índice ni prometen una latencia concreta bajo carga.

<img src="/assets/interactive/vector-retrieval/native-latency.svg" alt="p50 y p95 de 600 llamadas FAISS por estrategia. Se muestran FlatL2 y HNSW M16; el reloj excluye encoder y comunicación entre procesos." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## El reloj de pgvector incluye la ida y vuelta al servidor

El cliente utiliza `performance.now()` antes de esperar `client.query` y lee el reloj al recibir el resultado. El intervalo incluye la serialización del parámetro vectorial, comunicación por loopback, trabajo del servidor, protocolo y parsing del cliente. Los comandos `SET` quedan fuera.

Para HNSW ef64, la captura obtiene recall medio 0,870, p50 1,423225 ms y p95 1,821379 ms. El recorrido exacto obtiene p95 1,901368 ms. Son medidas del cliente local con un único solicitante, no tiempos aislados del algoritmo ni latencias completas de la aplicación.

**EXPLAIN ANALYZE** registra otros tiempos desde el servidor e introduce su propia instrumentación. No mezclamos su `Execution Time` con las 600 medidas del cliente ni sustituimos una serie por el plan más rápido.

El conjunto es pequeño y el trabajo de consulta es corto. La comunicación y el resto del recorrido pueden representar una parte apreciable del intervalo. El protocolo no mide cuánto aporta cada componente por separado, de modo que tampoco deducimos un coste exacto de IPC restando un número de FAISS.

<img src="/assets/interactive/vector-retrieval/postgres-latency.svg" alt="p50 y p95 de 600 peticiones pgvector por estrategia. El reloj del cliente incluye loopback y parsing; esta figura tiene su propia escala y ámbito." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Un p95 necesita muestras, método y ámbito

Ordenamos los 600 tiempos de una estrategia y usamos **nearest rank**. Para p95 seleccionamos la posición `ceil(0,95 × 600)`, es decir, la observación 570 en una lista numerada desde uno.

El helper del visor aplica la misma regla que los resúmenes del benchmark. Una vez que `values` contiene los tiempos ordenados, selecciona el valor así:

```javascript
const at = p => values[Math.ceil(p*values.length)-1];
```

`at(0.95)` obtiene el p95 y `at(0.5)`, el p50. Restar uno ajusta la posición a los índices de JavaScript, que empiezan en cero. El helper ordena previamente una copia de los tiempos; conserva el orden de las peticiones originales. Otros estimadores interpolan percentiles; declarar el método evita discrepancias que solo se deben al cálculo.

El p95 no es el máximo y no significa que el 95 % de las futuras peticiones de producción tarde menos. Resume estas muestras, con estas repeticiones y este orden. Repetir veinte consultas treinta veces tampoco crea 600 preguntas semánticamente independientes.

Si seleccionas una sola consulta en el visor, quedan treinta muestras de esa estrategia. El p95 pasa a la observación 29. Debe cambiar el denominador mostrado y el resultado; el resumen agregado de 600 peticiones no pertenece a cada consulta individual.

## Construcción, almacenamiento y consulta tienen costes separados

La captura FAISS denomina `insertionMs` al tiempo de `add`: no incluye generar embeddings, descargar el bundle ni preparar toda la aplicación. Su tamaño serializado mide bytes del archivo de índice, no memoria residente del proceso.

La construcción del índice pgvector registró 144,364094 ms alrededor de la llamada DDL y `pg_relation_size` devolvió 2.056.192 bytes. Ese tiempo incluye la ida y vuelta del cliente; esos bytes corresponden a una relación de PostgreSQL. Ninguna magnitud es equivalente automáticamente a los bytes de un archivo FAISS o al tiempo aislado de su `add`.

Elegir un índice también puede exigir medir memoria, actualizaciones, borrados y reconstrucción. El ensayo actual no recoge todas esas dimensiones, por lo que no las rellenamos con estimaciones basadas en el tamaño del vector.

## Visor: recorre la distribución sin volver a ejecutar el benchmark

Abre **Mediciones**, escoge el ámbito y una estrategia y compara todas las consultas con una sola. La curva ordena sus tiempos guardados; no representa una línea temporal ni consultas nuevas. Los puntos p50 y p95 se calculan con nearest rank y el panel muestra el número de muestras.

El selector mantiene separados **FAISS nativo** y **cliente pgvector**. Puedes inspeccionar ambos, pero sus curvas no se superponen como si midieran el mismo recorrido.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Distribuciones de latencia guardadas con ámbito, muestras y percentiles" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para comparar estrategias y revisar los vecinos en sus paneles correspondientes.

## Garantías y límites

El verificador comprueba distancias, IDs, combinaciones de rondas y consultas, recall y percentiles contra las capturas. Los resultados incompletos, errores semánticos y consultas sin mejora permanecen visibles.

El laboratorio no ejecuta carga concurrente, no mide colas de solicitudes ni latencia desde una interfaz de usuario. Una prueba secuencial espera una respuesta antes de emitir la siguiente; no permite inferir cómo se comportaría una llegada independiente de peticiones bajo saturación. Para esa pregunta haría falta otro protocolo y conservar también tiempos de espera, carga ofrecida y errores.

## Ejercicio: diseña la siguiente medición con una pregunta concreta

Elige un presupuesto máximo de latencia para el recorrido nativo y un recall mínimo. Comprueba qué estrategias cumplen ambos en esta captura y revisa después qué consultas incumplen tu expectativa de vecinos. No conviertas un promedio aceptable en garantía por consulta.

Después escribe qué incluirías en un ensayo end-to-end: entrada de texto, encoder, búsqueda, lectura del contenido y respuesta de la API. Define dónde pondrías cada reloj y qué carga enviarías. Esa especificación es el paso que falta antes de atribuir a este benchmark la latencia que verá un usuario.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) incluye [benchmark nativo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/bench-native.mjs), [benchmark PostgreSQL](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/bench-postgres.mjs), protocolos y todas las peticiones conservadas.

Puedes clonarlo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/vector-retrieval verify
```

Audita los datos existentes sin repetir mediciones ni reemplazar capturas. Para otro experimento, versiona por separado el protocolo y su salida, como explica el README.

## Referencias

- [FAISS: índices y compromiso entre búsqueda y precisión](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes).
- [PostgreSQL: EXPLAIN y sus límites de medida](https://www.postgresql.org/docs/17/using-explain.html).
- [Google Benchmark: warmup, repeticiones y resultados](https://github.com/google/benchmark/blob/main/docs/user_guide.md).
