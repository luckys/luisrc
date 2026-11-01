---
id: "VEC-HNSW"
title: "HNSW: buscar en un grafo sin prometer todos los vecinos exactos"
published: "2026-10-31T12:00:00Z"
locale: "es"
translationKey: "vector-retrieval-hnsw"
slug: "hnsw-grafo-capas-m-efsearch-recall"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-EXACT"]
description: "Cómo HNSW organiza vecinos en capas y qué cambian M, efConstruction y efSearch, con resultados reales que mejoran sin llegar siempre a recall uno."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["hnsw", "ann", "vector-search", "recall"]
---

Al aumentar `efSearch` de 16 a 64, una consulta del laboratorio siguió recuperando ocho de los diez vecinos de referencia. Habíamos permitido explorar más el grafo, pero no habíamos convertido HNSW en una búsqueda exacta.

Ese resultado ayuda a entender el contrato de **HNSW**: utiliza una estructura de proximidad para encontrar buenos candidatos sin recorrer necesariamente todos los vectores. Su calidad necesita medirse frente a la [referencia exhaustiva](/posts/busqueda-vectorial-exacta-top-k-baseline), además de comprobar que el tiempo de búsqueda sea aceptable.

Separaremos cómo se construye el grafo, cómo se consulta y qué significan sus parámetros. Los números proceden de un control con mil vectores reales; no representan una estimación de calidad semántica en producción.

## Un grafo de proximidad ofrece rutas entre candidatos

En un grafo de proximidad, los nodos representan elementos indexados y los enlaces permiten visitar otros nodos. Al consultar, calculamos distancias para decidir qué candidatos explorar.

La intuición es evitar una comparación con todos los puntos: un nodo cercano puede conducirnos a otros más próximos. Esa ruta depende de los enlaces disponibles. Llegar a un punto donde ningún vecino conocido mejora la distancia no demuestra que no exista otro mejor en una región que no visitamos.

HNSW añade una jerarquía de grafos sobre subconjuntos anidados. La capa inferior contiene todos los elementos; las superiores contienen menos. La asignación de niveles es probabilística. El [artículo original](https://arxiv.org/abs/1603.09320) describe la búsqueda comenzando arriba y usando el resultado de una capa como punto de entrada de la siguiente.

El dibujo representa ese mecanismo de forma conceptual. No reconstruye el grafo interno creado por FAISS ni muestra una traza capturada de sus visitas.

<img src="/assets/visuals/vector-retrieval/VEC-HNSW.svg" alt="Esquema conceptual de HNSW: pocas conexiones en capas superiores orientan el recorrido, que baja a la capa base y explora candidatos. El dibujo no representa el grafo medido de FAISS." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Bajar de capa no basta: hay que conservar alternativas

Una búsqueda puramente greedy escogería el mejor vecino conocido y avanzaría desde él. En la capa de búsqueda final, conservar varios candidatos permite explorar alternativas en lugar de depender de una sola ruta.

Conceptualmente mantenemos candidatos pendientes de expansión, los mejores encontrados y un registro de visitados. Al expandir un candidato, examinamos sus enlaces, calculamos distancias de vecinos nuevos y actualizamos esas estructuras.

El criterio de parada depende de lo que puede mejorar la selección conservada; no consiste en visitar obligatoriamente todos los nodos. Esa combinación explica tanto la reducción de trabajo como la posibilidad de perder vecinos exactos.

La [implementación de referencia de FAISS](https://github.com/facebookresearch/faiss/blob/main/faiss/impl/HNSW.h) expone estructuras y parámetros para esa exploración. Nuestra aplicación utiliza el índice nativo: no presenta un recorrido greedy simplificado escrito por el autor como si fuera una implementación completa de HNSW.

## M afecta a la estructura que construimos

**M** controla el número de conexiones que se seleccionan al insertar elementos. Los límites efectivos por capa y los detalles de almacenamiento dependen de la implementación; no debemos interpretar M como «cada nodo tiene exactamente M enlaces en todas las capas».

Más conexiones pueden ofrecer otras rutas, pero también consumen espacio y trabajo. La elección de vecinos durante la construcción importa: conectar únicamente puntos de una región muy densa puede dejar rutas poco útiles hacia otras regiones.

En el laboratorio fijamos M en 4 y 16 antes de medir. Ambos índices almacenan los mismos mil vectores normalizados y se construyen con el mismo orden de inserción. No cambiamos el encoder ni las etiquetas al cambiar M.

Sus archivos serializados ocupan 1.585.630 y 1.680.090 bytes, respectivamente. La referencia FlatL2 ocupa 1.536.045 bytes. Son tamaños de esos archivos concretos; no un modelo universal de memoria ni el RSS completo del proceso.

## efConstruction interviene al añadir elementos

**efConstruction** regula la amplitud de búsqueda de candidatos durante la construcción. No es el número de vecinos que devolverá una consulta y tampoco añade conexiones nuevas cada vez que alguien busca.

Nuestro valor es 40 para los dos grafos. Un valor diferente exigiría construir otro índice y medirlo; no evaluamos aquí una matriz de configuraciones de construcción.

La [documentación de parámetros de HNSWlib](https://github.com/nmslib/hnswlib/blob/master/ALGO_PARAMS.md) también distingue el papel de M y el presupuesto de construcción. Sirve como referencia del algoritmo, pero sus restricciones y defaults no deben trasladarse automáticamente a otro binding o motor.

## efSearch cambia la exploración de consultas

**efSearch** controla la amplitud de la búsqueda de candidatos durante una consulta. Aumentarlo suele implicar más trabajo para explorar alternativas. No es una promesa de visitar exactamente ese número de nodos ni de evaluar exactamente ese número de distancias.

Tampoco cambia por sí solo las conexiones ya construidas. Si la estructura o el punto de entrada conducen mal la búsqueda, ampliar el presupuesto puede mejorar poco en ciertos casos.

En el benchmark, antes de cada búsqueda aplicamos el valor y lo consultamos mediante el getter nativo. Este fragmento pertenece al wrapper de búsqueda de `bench-native.mjs`:

```javascript
if(strategy.efSearch!==undefined){index.efSearch=strategy.efSearch;assert.equal(index.getEfSearch(),strategy.efSearch);}
```

La comprobación parece pequeña, pero evita medir un supuesto parámetro que solo se haya guardado como propiedad JavaScript sin llegar a la biblioteca. La entrega de FAISS explica el problema concreto que encontramos en el binding.

## El recall del índice compara conjuntos de vecinos

Nuestra referencia conserva diez IDs de FlatL2 para cada consulta. Para cada salida aproximada contamos cuántos de esos IDs aparecen y dividimos por diez:

```text
neighborRecall@10 = |IDs aproximados ∩ IDs de referencia| / 10
```

No pregunta si los documentos responden al usuario. Pregunta cuánto se parece el resultado del ANN a los vecinos geométricos de referencia sobre el mismo corpus.

El recall medio de las veinte consultas fue:

<div role="region" aria-label="Recall de vecinos por parámetros HNSW" tabindex="0" style="max-width:100%;overflow-x:auto">

| M | efSearch 4 | efSearch 16 | efSearch 64 |
| --- | ---: | ---: | ---: |
| 4 | 0,400 | 0,650 | 0,825 |
| 16 | 0,510 | 0,735 | 0,900 |

</div>

El aumento mejoró los promedios de estas configuraciones. Incluso el mejor promedio de la tabla quedó por debajo de uno. No elegimos otra seed ni reconstruimos hasta obtener una tabla más favorable.

<img src="/assets/interactive/vector-retrieval/native-recall.svg" alt="Recall medio top10 de los seis contrastes FAISS HNSW: M4 alcanza 0,4, 0,65 y 0,825; M16 alcanza 0,51, 0,735 y 0,9 al aumentar efSearch." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Una consulta puede estancarse aunque el promedio mejore

Para Q06, `hnsw4-ef16` y `hnsw4-ef64` recuperan los mismos ocho vecinos de referencia. El vecino D07, que encabeza la salida FlatL2, no aparece en ninguna de las dos salidas aproximadas.

Con M16 y ef64, el recall de Q06 pasa a 0,9, pero sigue sin recuperar D07. Ese caso impide interpretar «más ef» o «más M» como una garantía de igualdad con Flat para cada consulta.

No tenemos una traza de los nodos internos visitados. Por tanto, el resultado demuestra la pérdida observada, pero no identifica por sí solo la conexión concreta que faltó ni permite atribuirla a un único mecanismo interno.

Además, D07 no era la etiqueta relevante de Q06 en la evaluación semántica del corpus de veinte documentos. Recuperarlo o perderlo en este control de mil registros es una cuestión geométrica distinta. Los 980 registros adicionales no tienen gold semántico.

## Orden de inserción y runtime también forman parte del experimento

Fijamos el orden D01–D20 seguido de S0001–S0980. El launcher configura un thread para las bibliotecas nativas y conserva los hashes del bundle utilizado.

La selección probabilística de niveles y los detalles del motor pueden influir en la estructura. El binding no nos ofrece aquí una seed de construcción controlada; registramos ese límite en el protocolo en lugar de atribuirle un determinismo no comprobado.

Volver a construir en otro runtime sería otra ejecución que habría que documentar. El verificador de esta serie audita las capturas y sus distancias; no promete que cualquier máquina reconstruya el mismo grafo o repita los tiempos.

## Recorrido interactivo: referencia y vecinos conservados

En **Vecinos FAISS**, selecciona Q06 y compara `hnsw4-ef16` con `hnsw4-ef64`. Observa el mismo recall de 0,8 y la ausencia de D07. El diagrama compara conjuntos guardados; no representa nodos internos visitados.

El navegador reproduce salidas de la captura y calcula su intersección. No ejecuta FAISS ni reconstruye índices. Los registros de control sin etiquetas no se presentan como documentos irrelevantes.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría y comparación de vecinos vectoriales guardados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para comparar las tablas con más espacio.

## Garantías y límites

HNSW permite buscar mediante un grafo jerárquico y ajustar estructura, construcción y exploración como decisiones separadas. Nuestro laboratorio comprueba parámetros nativos, IDs, distancias y recall frente a una referencia exacta.

No asegura recuperar todos los vecinos ni que esos vecinos sean relevantes. Los mil textos son sintéticos, incluyen controles repetitivos y se consultan sin concurrencia. No deducimos de esta muestra una complejidad garantizada por petición ni un valor óptimo de parámetros para otro corpus.

## Ejercicio: busca una mejora media que no mejore una consulta

Compara las filas Q06 de `hnsw4-ef16` y `hnsw4-ef64` en `results/native-index.json`. Revisa sus IDs, el recall y la referencia FlatL2.

Después mira la tabla agregada. Explica cómo puede aumentar el promedio sin que cambie esa consulta. Anota qué evidencia adicional necesitarías para explicar el recorrido interno, en vez de deducirlo de los IDs finales.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) conserva el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/protocol.json), el [benchmark nativo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/bench-native.mjs) y las [salidas completas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/native-index.json).

Si no lo tienes, usa `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde la raíz:

```sh
pnpm --filter @luisrc-examples/vector-retrieval test
pnpm --filter @luisrc-examples/vector-retrieval verify
```

Estos comandos no reconstruyen el índice ni repiten las mediciones. Continúa con [FAISS y la integración del índice nativo](/posts/faiss-indices-flat-hnsw-persistencia-ids).

## Referencias

- [Malkov y Yashunin: diseño original de HNSW](https://arxiv.org/abs/1603.09320).
- [FAISS: estructuras y parámetros de HNSW](https://github.com/facebookresearch/faiss/blob/main/faiss/impl/HNSW.h).
- [HNSWlib: parámetros del algoritmo](https://github.com/nmslib/hnswlib/blob/master/ALGO_PARAMS.md).
