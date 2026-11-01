---
id: "VEC-L2"
title: "Distancia L2 y normalización: cuándo cambian los vecinos que recuperas"
published: "2026-10-31T10:00:00Z"
locale: "es"
translationKey: "vector-retrieval-l2"
slug: "distancia-l2-normalizacion-embeddings-metricas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-COSINE"]
description: "Diferencias entre L2, squared L2 y cosine distance, con un ejemplo donde normalizar cambia el ranking y un control numérico sobre embeddings reales."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["embeddings", "l2", "normalization", "vector-search"]
---

Dos buscadores usan los mismos vectores y devuelven distancias distintas. Uno informa 0,4; el otro, 0,2. Antes de atribuir la diferencia a un error, hay que preguntar qué distancia calcula cada uno y si sus vectores estaban normalizados.

L2, squared L2 y cosine distance no son nombres intercambiables para un mismo número. Bajo ciertas condiciones producen el mismo orden de vecinos, pero siguen expresando cantidades diferentes.

La [entrega sobre cosine similarity](/posts/cosine-similarity-producto-escalar-norma-embeddings) separó dirección y longitud. Ahora veremos cuándo la normalización permite relacionar métricas y cuándo cambia el problema que estamos resolviendo.

## L2 mide la separación entre dos puntos

La **distancia L2**, también llamada distancia euclídea, calcula la raíz de la suma de diferencias al cuadrado entre componentes:

```text
L2(a,b) = sqrt(sum((a[i]-b[i])²))
```

En dos dimensiones es la longitud del segmento entre los puntos. En 384 dimensiones la fórmula sigue siendo la misma, aunque no podamos dibujar todos sus ejes.

**Squared L2** omite la raíz cuadrada. Como la raíz es una función creciente sobre números no negativos, minimizar cualquiera de las dos produce el mismo orden en una búsqueda exhaustiva sobre los mismos vectores, salvo efectos de precisión o desempate.

Sin embargo, sus valores y umbrales no coinciden. Una squared L2 de 0,4 corresponde a una L2 aproximada de 0,632456. Comparar ambas directamente con el mismo umbral numérico sería cambiar el criterio de aceptación.

## Normalizar puede cambiar el ranking

Tomemos una consulta `q = [1,0]` y dos candidatos:

```text
a = [2,0]
b = [0.9,0.1]
```

La squared L2 entre q y a vale 1. Entre q y b vale 0,02. Si buscamos la menor distancia sobre estos vectores originales, gana b.

Por dirección, a apunta exactamente hacia donde apunta q. Su cosine similarity es 1. La de b es aproximadamente 0,993884. No hay una contradicción entre los cálculos: uno consideró separación entre puntos y el otro comparó direcciones.

Al convertir ambos candidatos a norma uno, a pasa a `[1,0]` y coincide con q. Su squared L2 se vuelve cero. La de b normalizado es aproximadamente 0,012233. Ahora gana a también por distancia.

Normalizar no fue una optimización que conservó necesariamente el ranking original. Transformó la representación y cambió el criterio efectivo de búsqueda.

<img src="/assets/visuals/vector-retrieval/VEC-L2.svg" alt="Sin normalizar, b está más cerca de la consulta por L2 al cuadrado. Con vectores unitarios, a coincide con la dirección de la consulta y pasa a ser el más cercano." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El ejemplo se puede comprobar sin un modelo

Las funciones de `vectors.mjs` rechazan componentes no finitas, dimensiones diferentes y vectores de norma cero al normalizar. `geometry-examples.mjs` importa esas funciones y ejecuta:

```javascript
const query=[1,0],first=[2,0],second=[.9,.1];
console.log(squaredL2(query,first));
console.log(squaredL2(query,second));
console.log(squaredL2(normalizeVector(query),normalizeVector(first)));
console.log(squaredL2(normalizeVector(query),normalizeVector(second)));
```

Las salidas son 1, aproximadamente 0,02, cero y aproximadamente 0,012233. Los tests comprueban tanto esas cantidades como el cambio de orden.

Son vectores didácticos elegidos para aislar el mecanismo. No los presentamos como embeddings de frases ni como evidencia de que una representación sea mejor para recuperar documentos relevantes.

Para decidir si normalizar es adecuado en otra tarea hay que conocer cómo se entrenó la representación y qué medida recomienda su procedimiento de recuperación. Eliminar información de magnitud puede ser deseable o puede descartar una señal que el modelo utiliza.

## La relación con cosine aparece al imponer norma uno

Desarrollando la suma de diferencias obtenemos:

```text
||u-v||² = ||u||² + ||v||² - 2 * (u · v)
```

Si u y v tienen norma uno, sus cuadrados suman 2 y el producto escalar coincide con cosine. Por tanto:

```text
squaredL2(u,v) = 2 - 2*cosine(u,v)
cosineDistance(u,v) = 1 - cosine(u,v)
squaredL2(u,v) = 2*cosineDistance(u,v)
```

Sobre esos vectores unitarios, maximizar cosine equivale a minimizar cualquiera de esas dos distancias. Es una relación entre cantidades, no una garantía de que dos índices aproximados recorran el mismo grafo o devuelvan los mismos vecinos.

La condición de norma uno es esencial. Si introducimos las representaciones originales de nuestro ejemplo, la fórmula general conserva los términos de sus normas y no podemos sustituirlos por dos unos.

## FAISS y pgvector pueden usar escalas distintas

El laboratorio utiliza **FlatL2** en FAISS para una referencia exhaustiva de vecinos sobre vectores normalizados. FAISS devuelve squared L2, según su [documentación de métricas](https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances).

En PostgreSQL usamos el operador `<=>` de pgvector para cosine distance. El operador `<->` representa distancia L2. La [referencia de pgvector](https://github.com/pgvector/pgvector#distances) distingue ambos operadores.

Aunque las representaciones unitarias permitan relacionar sus órdenes, un resultado de FAISS y uno de pgvector no deberían compararse por igualdad directa del campo `distance`. Hay que comprobar qué cantidad representa cada uno.

Por ejemplo, un requisito `cosine >= 0,8` equivale, en aritmética exacta y con vectores unitarios, a `cosineDistance <= 0,2`, `squaredL2 <= 0,4` y `L2 <= sqrt(0,4)`. Esas conversiones aclaran el contrato; no justifican por sí solas elegir 0,8 como umbral de relevancia.

## Float32 introduce una diferencia pequeña y observable

Los vectores del laboratorio se normalizan y se convierten a float32. Dividir por una norma no hace que la norma del resultado representado sea exactamente uno en todos los casos.

Para los documentos reales D01 y D02, guardamos un producto de vectores normalizados de aproximadamente 0,4252282384. La squared L2 calculada es 1,1495435285; la expresión `2-2*dot` da 1,1495435232. El residuo es aproximadamente `5,32×10⁻⁹`.

Ese control muestra el pequeño efecto del redondeo. No ajustamos las coordenadas para forzar igualdad exacta ni interpretamos la diferencia como una mejora de recuperación.

Al contrastar resultados de kernels o motores distintos utilizamos una tolerancia declarada. Esto no significa aceptar cualquier vecino: comprobamos por separado IDs, distancias y frontera de la búsqueda exacta, admitiendo pequeñas diferencias numéricas y manteniendo visibles los empates cercanos.

## El índice debe corresponder a la medida elegida

Una columna de vectores no define por sí sola la geometría de todas las consultas. También intervienen el operador y, cuando existe índice, su configuración para esa medida.

En pgvector, un índice con `vector_cosine_ops` se construye para el recorrido asociado a cosine distance. No debemos asumir que una consulta escrita con otro operador usará automáticamente ese mismo índice de la forma deseada. Comprobamos el plan de ejecución real.

En FAISS, el tipo de índice y su métrica también forman parte de la configuración. Normalizar los datos no cambia el nombre ni el significado del valor que devuelve una búsqueda FlatL2: continúa siendo squared L2.

Cuando persistimos una representación, conviene conservar modelo y revisión, pooling, dimensión, precisión y normalización. Si cambiamos alguno de ellos, la migración necesita evaluar y, cuando corresponda, reconstruir los vectores e índices. Una misma dimensión no garantiza compatibilidad.

## Recorrido interactivo: geometría y parejas guardadas

En el control 2D usa ángulo cero y longitud de a igual a dos. Las posiciones originales están separadas y los vectores normalizados coinciden. Compara las columnas L2 y L2²; el checkbox solo cambia qué vectores dibujamos.

El visor calcula fórmulas en tu navegador sobre datos conservados. No genera embeddings nuevos ni ejecuta un modelo. Las etiquetas son juicios sintéticos del autor.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría didáctica y embeddings reales conservados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para inspeccionar las componentes con más espacio.

## Garantías y límites

La identidad entre squared L2 y cosine distance se deduce para vectores unitarios; nuestros controles la verifican numéricamente con el redondeo declarado. También muestran un caso donde normalizar cambia el ranking frente a L2 sobre vectores originales.

No hay una métrica universalmente mejor para toda representación o tarea. Tampoco demostramos que dos implementaciones ANN devuelvan el mismo conjunto por usar medidas relacionadas. La calidad semántica y la aproximación del índice necesitan evaluaciones separadas.

## Ejercicio: convierte el umbral sin cambiar su significado

Parte de la condición matemática `cosine >= 0,9` sobre vectores unitarios. Calcula sus equivalentes en cosine distance, squared L2 y L2. Deberías obtener límites 0,1, 0,2 y `sqrt(0,2)`, respectivamente.

Después abre `controls.geometryPair` en `results/quality.json`. Compara `squaredL2`, `twoMinusTwoDot` y el residuo guardado. Explica por qué una diferencia muy pequeña es compatible con el procedimiento float32 y por qué una diferencia del doble podría indicar que estás comparando medidas distintas.

## Código completo y pruebas

El [laboratorio vector-retrieval](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) contiene los [controles numéricos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/tests/geometry.test.mjs), las [funciones](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/vectors.mjs) y los [resultados guardados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/quality.json).

Puedes obtenerlo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde la raíz del monorepo:

```sh
pnpm --filter @luisrc-examples/vector-retrieval test
pnpm --filter @luisrc-examples/vector-retrieval verify
node packages/vector-retrieval/geometry-examples.mjs
```

El verificador contrasta las capturas sin volver a medir ni generar embeddings. Mantén separado ese comando de los que producen un nuevo experimento.

## Referencias

- [FAISS: squared L2 y relación con vectores normalizados](https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances).
- [pgvector: operadores y distancias](https://github.com/pgvector/pgvector#distances).
