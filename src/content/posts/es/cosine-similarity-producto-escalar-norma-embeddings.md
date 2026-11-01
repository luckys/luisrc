---
id: "VEC-COSINE"
title: "Cosine similarity: comparar direcciones sin convertir el score en una probabilidad"
published: "2026-10-31T09:00:00Z"
locale: "es"
translationKey: "vector-retrieval-cosine"
slug: "cosine-similarity-producto-escalar-norma-embeddings"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P111"]
description: "Producto escalar, norma y cosine similarity con ejemplos numéricos, código probado y un caso real donde el vecino más cercano no responde a la consulta."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["embeddings", "cosine-similarity", "retrieval", "vectors"]
---

El primer resultado de una búsqueda tiene un score de 0,204. ¿Significa que existe un 20,4 % de probabilidad de que responda a la consulta? Si el score es cosine similarity, no podemos interpretarlo así. Es una comparación geométrica entre dos representaciones.

Entender ese número evita dos errores frecuentes: ordenar por producto escalar cuando queríamos comparar direcciones y presentar una similitud como si fuera confianza calibrada. Ninguno se resuelve por tener un modelo que produzca embeddings.

En la [primera entrega](/posts/embeddings-texto-encoder-pooling-busqueda-semantica) generamos vectores reales de 384 dimensiones. Empezaremos con dos vectores de dos dimensiones para poder hacer las cuentas a mano. Son controles matemáticos, no una proyección de los datos del modelo.

## El producto escalar combina valores y longitudes

El **producto escalar**, o **dot product**, multiplica componentes de la misma posición y suma los resultados. Para dos vectores de dimensión d:

```text
a · b = a[0] * b[0] + ... + a[d-1] * b[d-1]
```

Tomemos `a = [3,4]` y `b = [0,2]`. El producto es `3×0 + 4×2 = 8`. Si duplicamos a y usamos `[6,8]`, el producto pasa a 16 aunque su dirección no haya cambiado.

Ese comportamiento puede ser adecuado para una representación diseñada para aprovechar también la magnitud. El problema aparece cuando usamos el producto escalar suponiendo que solo mide dirección.

Un matiz: multiplicar únicamente la consulta por una constante positiva cambia todos sus productos por el mismo factor, así que conserva el orden entre documentos. Las normas diferentes de los documentos sí pueden alterar ese ranking. No basta con observar que el producto cambia para afirmar que cualquier escalado cambia el orden.

## La norma mide longitud en este espacio

La **norma L2** de un vector es la raíz de la suma de los cuadrados de sus componentes:

```text
||a|| = sqrt(a[0]² + ... + a[d-1]²)
```

Para `[3,4]`, la norma es `sqrt(9+16) = 5`. Para `[0,2]`, vale 2. La longitud se refiere a la representación numérica, no al número de palabras del documento.

En los 1.020 textos codificados por el laboratorio, las normas originales van aproximadamente de 1,794 a 5,364. El pooling no produjo automáticamente vectores unitarios. Antes de elegir cómo buscar, tenemos que decidir qué papel queremos dar a esa longitud.

<img src="/assets/visuals/vector-retrieval/VEC-COSINE.svg" alt="Dos vectores didácticos, a igual a tres cuatro y b igual a cero dos. Sus normas son cinco y dos, su producto escalar es ocho y su cosine similarity es cero coma ocho." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Cosine similarity divide por ambas normas

**Cosine similarity** se calcula dividiendo el producto escalar por el producto de las normas:

```text
cosine(a,b) = (a · b) / (||a|| * ||b||)
```

Para nuestro ejemplo, obtenemos `8/(5×2) = 0,8`. Si duplicamos a, el numerador pasa a 16 y su norma a 10. El cociente sigue siendo `16/(10×2) = 0,8`.

La división elimina el efecto de un escalado positivo de cualquiera de los dos vectores. No elimina diferencias de dirección ni hace compatibles representaciones de modelos distintos.

En geometría, el resultado está entre −1 y 1: 1 corresponde a la misma dirección, 0 a direcciones ortogonales y −1 a direcciones opuestas. En embeddings, esas relaciones geométricas no son definiciones de equivalencia, independencia o contradicción entre frases.

Dos textos opuestos pueden compartir vocabulario y contexto. Un texto irrelevante puede ser el más cercano entre los que tenemos. Interpretar el score necesita conocer el modelo, el corpus y la tarea.

## Normalizar permite usar dot product para aproximar cosine

Podemos transformar cada vector dividiendo sus componentes por su norma. El resultado tiene norma uno en aritmética exacta. El producto escalar de esos vectores unitarios coincide con cosine similarity.

En `geometry-examples.mjs`, las funciones `dot` y `normalizeVector` se importan de `vectors.mjs`. Este fragmento ejecuta las cuentas anteriores:

```javascript
const a=[3,4],b=[0,2];
console.log(dot(a,b));
console.log(dot(a.map(value=>2*value),b));
console.log(dot(normalizeVector(a),normalizeVector(b)));
```

Las dos primeras salidas son 8 y 16. La tercera es aproximadamente 0,8. La normalización del laboratorio guarda componentes float32, por lo que imprime `0.800000011920929`. Es un pequeño error de representación, no un cambio de significado que debamos interpretar como más relevancia.

Normalizamos tanto documentos como consultas antes de buscar. La documentación de [métricas de FAISS](https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances) describe esta relación entre vectores unitarios y búsqueda por producto escalar.

Si normalizáramos solo las consultas, las diferencias de norma de los documentos seguirían afectando al producto. Y si mezcláramos documentos normalizados con otros sin normalizar en el mismo índice, habríamos cambiado el criterio de comparación entre filas.

## El vector cero no tiene dirección

La fórmula divide por normas, así que no está definida cuando alguno de los vectores es cero. Nuestro laboratorio rechaza ese caso en lugar de asignarle una similitud inventada.

También rechazamos componentes no finitas y dimensiones incompatibles. Comparar la posición 200 de un vector con otro que solo tiene 128 componentes no es una aproximación de cosine: es un error de contrato.

Los valores de un embedding deben corresponder al mismo espacio y procedimiento. Dos listas de 384 números producidas por encoders diferentes no se vuelven comparables porque encajen en el mismo tipo de array.

Estas comprobaciones protegen el cálculo. No demuestran que el espacio aprendido ordene bien los documentos relevantes para la tarea que nos interesa.

## El vecino más cercano puede seguir siendo irrelevante

La consulta Q20 del laboratorio es `índice glucémico`. Según los juicios del conjunto sintético, ninguno de sus veinte documentos de ingeniería es relevante. La búsqueda vectorial devuelve D01, D02 y D14, con scores aproximados de 0,204, 0,164 y 0,143.

D01 habla de índices B-tree. Es el vector más cercano de ese corpus según nuestro procedimiento. Eso no lo convierte en una respuesta adecuada sobre el tema de la consulta.

El algoritmo top-k siempre puede devolver candidatos si el índice tiene suficientes vectores y no hemos definido abstención. Ordenar una colección no demuestra que contenga una respuesta.

Podríamos estudiar un umbral para no mostrar resultados por debajo de cierta similitud. Su elección necesita evaluación con positivos y negativos representativos, y sus errores deben medirse. Este laboratorio no calibra un umbral usando su único negativo.

## Un score de 0,8 no significa un 80 % de confianza

Cosine no fue definido como probabilidad de relevancia. Convertirlo a porcentaje o aplicar `(score+1)/2` cambia la presentación del número, pero no lo calibra frente a etiquetas.

Para hablar de una probabilidad estimada necesitaríamos definir el evento, por ejemplo «este documento responde a esta consulta», y comprobar cómo se relacionan las estimaciones con resultados observados. Una transformación que cabe entre cero y uno no basta.

Tampoco tiene sentido transportar un umbral sin más entre modelos o dominios. Si cambia la representación, cambia la distribución de similitudes. Incluso con el mismo encoder, un corpus con muchos documentos casi duplicados puede producir una situación distinta de otro con temas muy separados.

En los artículos de evaluación volveremos a separar el score de cada pareja, su posición en el ranking y el juicio de relevancia del documento. Son tres datos que conviene conservar.

## Recorrido interactivo: geometría y parejas guardadas

Mantén el ángulo y cambia la longitud de a. Observa el dot product original y cosine por separado. Después selecciona Q20 y D01 en **Parejas reales**: el score y la etiqueta de relevancia siguen siendo datos distintos.

El visor calcula fórmulas en tu navegador sobre datos conservados. No genera embeddings nuevos ni ejecuta un modelo. Las etiquetas son juicios sintéticos del autor.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría didáctica y embeddings reales conservados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para inspeccionar las componentes con más espacio.

## Garantías y límites

Cosine compara direcciones de vectores no nulos dentro de un mismo espacio. Normalizar y usar producto escalar reproduce esa relación salvo el redondeo numérico del procedimiento elegido.

No prueba equivalencia semántica, verdad ni probabilidad de relevancia. Los resultados del laboratorio describen un encoder cuantizado, veinte documentos etiquetados por el autor y consultas conocidas. No permiten fijar un umbral general ni recomendar un modelo para cualquier dominio.

## Ejercicio: cambia longitud sin cambiar dirección

Ejecuta `geometry-examples.mjs` y sustituye `[3,4]` por `[6,8]` en una copia local. Comprueba que el producto original cambia y cosine permanece igual.

Después compara Q20 con D01 en la captura de calidad. Explica por qué puedes afirmar «es el primero de este ranking» y no «tiene un 20,4 % de probabilidad de ser relevante». El resultado esperado de esa consulta sigue siendo ningún documento relevante.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) contiene los [ejemplos numéricos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/geometry-examples.mjs), las [funciones de geometría](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/vectors.mjs) y la [comparación etiquetada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/quality.json).

Si necesitas el monorepo, clónalo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz:

```sh
pnpm --filter @luisrc-examples/vector-retrieval test
pnpm --filter @luisrc-examples/vector-retrieval verify
node packages/vector-retrieval/geometry-examples.mjs
```

Estos comandos no repiten inferencia. La próxima entrega explica [cómo cambian las distancias L2 al normalizar](/posts/distancia-l2-normalizacion-embeddings-metricas).

## Referencias

- [FAISS: inner product, cosine y normalización](https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances).
- [Protocolo del laboratorio: criterio de ranking y consulta negativa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/protocol.json).
