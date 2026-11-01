---
id: "VEC-EXACT"
title: "Búsqueda vectorial exacta: la referencia que necesitas antes de aproximar"
published: "2026-10-31T11:00:00Z"
locale: "es"
translationKey: "vector-retrieval-exact"
slug: "busqueda-vectorial-exacta-top-k-baseline"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-L2"]
description: "Cómo construir una búsqueda exhaustiva, mantener la correspondencia entre vectores e IDs y distinguir vecinos exactos de documentos relevantes."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["vector-search", "exact-search", "top-k", "embeddings"]
---

Un índice aproximado devuelve diez vecinos. Sus distancias parecen pequeñas y la consulta termina rápido. Sin una referencia, no sabemos si encontró los diez más cercanos, si perdió alguno importante o si el encoder ya ordenaba mal los documentos antes de construir el índice.

La **búsqueda vectorial exacta** nos da esa referencia: compara la consulta con todos los vectores del conjunto elegible y selecciona los mejores según una medida definida. Es útil tanto para una primera implementación como para evaluar lo que perdemos al introducir aproximación.

La [entrega anterior](/posts/distancia-l2-normalizacion-embeddings-metricas) distinguió cosine y L2. Aquí mantendremos esa geometría fija y nos centraremos en el recorrido de búsqueda, los identificadores y el significado de «exacto».

## Exacto significa respecto a vectores y una medida concretos

En el laboratorio, una referencia calcula productos de vectores normalizados y los ordena de mayor a menor. Otra utiliza FlatL2 de FAISS sobre las mismas representaciones unitarias y ordena squared L2 de menor a mayor.

Esos criterios están relacionados, como vimos al estudiar la normalización. La exactitud describe el recorrido sobre los vectores disponibles y la aritmética utilizada. No elimina el redondeo float32 ni recupera información que el encoder no representó.

Tampoco certifica relevancia. Un documento puede quedar muy cerca de una consulta y no responder a lo que se pide. Si ocurre, sustituir una búsqueda exhaustiva por otra aproximada no corrige por sí mismo la representación.

La palabra exacto necesita además un conjunto definido. Buscar entre los veinte documentos etiquetados y buscar entre mil registros son operaciones distintas, aunque compartan encoder y consulta. No debemos comparar sus top-k como si el corpus fuera el mismo.

## Un recorrido transparente sirve para comprobar el ranking

En `vectors.mjs` usamos una implementación sencilla para el corpus etiquetado. `normalizeVector` valida el vector y produce componentes unitarias float32; `dot` valida dimensiones y suma productos.

```javascript
export function cosineRanking(documents, vectors, query) {
  if (documents.length !== vectors.length || new Set(documents.map(d => d.id)).size !== documents.length) throw Error('Unique document/vector mapping required');
  const q = normalizeVector(query);
  return documents.map((doc, i) => ({id: doc.id, score: dot(normalizeVector(vectors[i]), q)}))
    .sort((a,b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
```

La función recorre todos los documentos y conserva sus IDs junto con el score. Devuelve el ranking completo; la evaluación toma después sus tres primeras posiciones. No descarta scores negativos ni exige compartir una palabra con la consulta.

Comprobamos que documentos y vectores tengan la misma cardinalidad y que no haya IDs duplicados. Esas condiciones no demuestran que cada texto se haya emparejado con el embedding correcto: necesitamos conservar también la procedencia de esa asociación.

Normalizar documentos dentro de cada llamada facilita seguir el cálculo, pero repite trabajo. En un índice persistente podemos normalizarlos una vez al preparar la representación. Esta función es una referencia didáctica sobre veinte documentos, no el kernel que usamos para medir FAISS.

<img src="/assets/visuals/vector-retrieval/VEC-EXACT.svg" alt="La consulta y todos los vectores elegibles pasan por el cálculo de la medida, mantienen su ID y se ordenan antes de seleccionar top-k. La relevancia se evalúa después." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El coste principal crece con el número de vectores y dimensiones

Para N vectores de dimensión d, calcular un producto con cada uno requiere trabajo proporcional a N×d. Nuestro recorrido añade normalización y una ordenación completa, con coste O(N log N) para esa ordenación y memoria para guardar los resultados.

Si solo necesitamos k posiciones, una selección parcial o un heap puede evitar ordenar toda la colección. Eso reduce el trabajo de selección; no significa que dejemos de comparar todos los vectores en este recorrido exhaustivo.

Un kernel nativo puede agrupar operaciones y aprovechar instrucciones vectoriales. Por tanto, «recorre todos» no equivale a «siempre demasiado lento». Su viabilidad depende del tamaño, la dimensión, el hardware, la frecuencia de consulta y el presupuesto de latencia.

Para nuestros mil vectores de 384 componentes float32, solo sus valores ocupan `1000×384×4 = 1.536.000 bytes`. Esta cuenta no incluye objetos JavaScript, IDs, textos, buffers temporales ni el resto del proceso.

La referencia FlatL2 serializada ocupa 1.536.045 bytes en la captura. Esa cifra describe un archivo concreto, no el consumo total de RAM del buscador. Más adelante compararemos el espacio adicional de HNSW sin confundir ambas medidas.

## Los IDs no pueden depender de una coincidencia de orden accidental

En nuestra referencia JavaScript, la posición i de `documents` se asocia a la posición i de `vectors`. Si alguien ordena únicamente los documentos por título, los productos seguirán calculándose pero los IDs de salida podrían señalar textos equivocados.

Ese fallo es especialmente incómodo: las distancias pueden ser perfectamente válidas para el vector calculado y el resultado mostrado al usuario puede pertenecer a otro documento.

En el control nativo mantenemos un array de documentos en el mismo orden de inserción. FAISS devuelve etiquetas secuenciales, que traducimos a IDs estables de ese array. Verificamos que las etiquetas estén dentro de rango antes de hacer la traducción.

Al persistir un índice, necesitamos conservar esa correspondencia y la versión de la representación. Un archivo de vectores sin el mapping correcto no constituye por sí solo un índice documental utilizable.

## Los empates necesitan una política visible

Nuestra función JavaScript desempata scores exactamente iguales por ID lexicográfico. Los tests usan dos vectores iguales con IDs A y B para comprobar ese orden.

No asumimos que todos los motores apliquen ese mismo desempate. Además, dos distancias muy próximas pueden cambiar de orden por diferencias de precisión aunque sus valores no sean idénticos.

Si medimos un ANN comparando conjuntos top-k, un empate justo en la frontera puede hacer que dos conjuntos igualmente próximos parezcan diferentes. Por eso guardamos las distancias y la separación entre las posiciones diez y once de la referencia FlatL2.

En estas veinte consultas del control nativo no hubo una separación de frontera menor o igual a `10⁻⁶`. Es un dato de esta captura, no una garantía para otras colecciones. El verificador contrasta también la frontera exacta con una tolerancia numérica declarada.

## Dos corpus responden dos preguntas distintas

La evaluación semántica usa veinte documentos con juicios del autor. Calculamos rankings de tres posiciones y medimos si contienen los documentos marcados como relevantes.

El control de índices contiene esos veinte documentos y otros 980 registros de soporte codificados por el mismo encoder. No tenemos juicios semánticos para esos 980 controles. En ese conjunto medimos si HNSW recupera los mismos vecinos que FlatL2, con k igual a diez.

No trasladamos automáticamente las etiquetas del primer corpus al segundo. Un registro de soporte desconocido no puede clasificarse como relevante o irrelevante solo porque su ID no estuviera entre los veinte documentos originales.

Esta separación permite localizar problemas. Si una búsqueda exacta sobre el corpus etiquetado ya pierde documentos relevantes, necesitamos revisar representación, datos o criterio de recuperación. Si un ANN pierde vecinos de la referencia geométrica, hay además una diferencia del índice que podemos medir por separado.

## Top-k no es una decisión de que exista una respuesta

Siempre que haya suficientes candidatos, un recorrido exhaustivo puede seleccionar k elementos incluso para una consulta sin documentos relevantes. No está obligado a abstenerse por haber agotado todo el corpus.

Q20, `índice glucémico`, no tiene respuesta relevante anotada entre los veinte documentos de ingeniería. Su ranking vectorial exacto sigue empezando por documentos sobre otros tipos de índices.

El requisito «devuelve los tres mejores disponibles» es distinto de «devuelve hasta tres respuestas adecuadas». El segundo necesita definir y evaluar otra política, como abstención, verificación o una etapa adicional. Este laboratorio no calibra esa política con un único negativo.

## Recorrido interactivo: referencia y vecinos conservados

Selecciona **Vecinos FAISS**, estrategia `flat`, y revisa los diez IDs de referencia en el control de mil registros. Ambas salidas coinciden por definición de este control. El panel no sustituye la evaluación semántica del corpus de veinte documentos.

El navegador reproduce salidas de la captura y calcula su intersección. No ejecuta FAISS ni reconstruye índices. Los registros de control sin etiquetas no se presentan como documentos irrelevantes.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría y comparación de vecinos vectoriales guardados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para comparar las tablas con más espacio.

## Garantías y límites

El recorrido exhaustivo establece una referencia geométrica sobre un conjunto, representación y medida fijados. El código mantiene IDs, un desempate explícito y controles de dimensiones y valores.

No garantiza relevancia, compatibilidad entre modelos ni corrección de un mapping construido fuera de él. Las medidas del laboratorio corresponden a colecciones sintéticas pequeñas y no predicen el coste de escanear millones de documentos bajo concurrencia.

## Ejercicio: distingue una pérdida del encoder de una del índice

Abre Q06 en `results/quality.json` y revisa qué documento se esperaba. Después abre Q06 en `results/native-index.json` y compara `flat` con `hnsw4-ef64`.

La primera comparación estudia relevancia en veinte documentos. La segunda compara vecinos en mil registros. Explica por qué un ID ausente en ambas no basta para atribuir el mismo problema al encoder o al grafo, ni permite mezclar sus métricas.

## Código completo y pruebas

El [laboratorio vector-retrieval](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) conserva el [recorrido exhaustivo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/vectors.mjs), la [comparación etiquetada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/quality.json) y la [captura de índices](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/native-index.json).

Puedes obtenerlo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz:

```sh
pnpm --filter @luisrc-examples/vector-retrieval test
pnpm --filter @luisrc-examples/vector-retrieval verify
```

El verificador comprueba resultados conservados sin inferencia ni nuevas mediciones. La próxima entrega introduce [HNSW y la exploración aproximada de vecinos](/posts/hnsw-grafo-capas-m-efsearch-recall).

## Referencias

- [FAISS: índices Flat y recorrido exhaustivo](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes).
- [FAISS: criterios para elegir un índice](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index).
