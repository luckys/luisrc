---
id: "VEC-RELEVANCE"
title: "Evaluar búsqueda semántica: cuándo un embedding recupera algo útil"
published: "2026-10-31T15:00:00Z"
locale: "es"
translationKey: "vector-retrieval-relevance"
slug: "evaluar-busqueda-semantica-bm25-relevancia-metricas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-PGVECTOR"]
description: "Comparación real de BM25 y búsqueda densa con veinte documentos etiquetados: precision, recall, reciprocal rank, consultas sin respuesta y errores que oculta una media."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["embeddings", "bm25", "information-retrieval", "evaluation"]
---

La búsqueda densa encontró los dos documentos etiquetados para «restaurar respaldo», donde BM25 solo recuperaba uno. En «préstamos Rust» perdió el documento relevante de las tres primeras posiciones. Mirar únicamente un ejemplo favorable habría contado una historia distinta de la que muestran los resultados completos.

Un buscador necesita una evaluación que represente las preguntas del lector y las respuestas que considera útiles. La proximidad entre vectores explica cómo ordenamos candidatos; las etiquetas permiten comprobar si ese orden ayuda a resolver la consulta.

En la [entrega sobre pgvector](/posts/pgvector-postgresql-distancias-hnsw-planes-ejecucion) medimos coincidencia con vecinos exactos. Ahora regresamos al corpus original de **veinte documentos etiquetados** y comparamos **BM25** con **dense retrieval** exhaustivo. Así evaluamos la representación sin añadir las pérdidas de un índice aproximado.

## El conjunto de evaluación necesita una pregunta y un criterio de relevancia

El laboratorio conserva veinte consultas con su texto, categoría, partición y lista de IDs relevantes. Los documentos y consultas son sintéticos y están escritos en español; el autor etiquetó las 400 parejas posibles dentro de ese corpus cerrado.

Para «restaurar respaldo», el conjunto relevante contiene **D06 y D07**. Si el buscador devuelve solo D07, ha encontrado información útil, pero le falta parte de la información que la evaluación considera necesaria. Esa distinción se perdería si etiquetásemos únicamente el primer documento que parece razonable.

Las etiquetas tampoco son una verdad universal. Dependen de esos textos y del criterio declarado. Un corpus real podría requerir varios evaluadores, grados de relevancia y un proceso para resolver desacuerdos. Aquí tenemos juicios binarios del autor, no un estudio con usuarios.

Los 980 registros adicionales que usamos para probar índices no tienen estos juicios. Por eso no entran en esta comparación semántica. Marcar automáticamente como irrelevante todo lo que nadie ha evaluado contaminaría el resultado.

<img src="/assets/visuals/vector-retrieval/VEC-RELEVANCE.svg" alt="La misma consulta se ejecuta sobre los mismos veinte documentos con BM25 y búsqueda densa exacta. Sus rankings se comparan con etiquetas del autor, calculando métricas por consulta antes de agregarlas." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## BM25 y dense retrieval deben competir con los mismos documentos

El baseline **BM25** reutiliza el laboratorio léxico anterior: analizador `fold`, parámetros `k1 = 1.2` y `b = 0.75`, sin reajustarlos para este ensayo. El analizador normaliza y trata determinados acentos; no incorpora sinónimos automáticamente.

La búsqueda **dense** utiliza los embeddings guardados del encoder multilingüe q8 y su mean pooling. Normaliza los vectores float32, compara cada consulta con los veinte documentos y ordena por producto escalar unitario. No utiliza HNSW ni omite candidatos por aproximación.

Conservamos todos los resultados de ambas estrategias. BM25 puede devolver menos de tres documentos cuando no hay suficientes coincidencias de términos. Dense produce un orden completo, incluidos scores bajos o negativos. Tener siempre candidatos no significa tener una respuesta válida.

La diferencia de score entre BM25 y cosine no admite una comparación directa: un 8 en BM25 no es «más confianza» que un 0,6 en la búsqueda densa. Evaluamos las posiciones y los IDs relevantes, manteniendo las escalas de cada método por separado.

## Precision @3 y recall @3 responden preguntas diferentes

Fijamos **k = 3** antes de calcular los resultados. Si `h` es el número de documentos relevantes entre las tres primeras posiciones y `R` es el conjunto relevante de esa consulta:

```text
precision@3 = h / 3
recall@3    = h / |R|
```

**Precision @3** indica qué proporción de las tres posiciones solicitadas está cubierta por documentos relevantes. Nuestro protocolo divide siempre entre tres, incluso cuando un método devuelve menos resultados. Debemos declarar esa convención, porque también existen evaluaciones que dividen entre el número efectivamente devuelto.

**Recall @3** indica qué fracción de los documentos relevantes recuperamos en esas posiciones. En Q12, «restaurar respaldo», BM25 devuelve D07: un acierto sobre dos documentos relevantes, por lo que su recall es 0,5. Dense coloca D06 y D07 en las primeras posiciones: dos aciertos sobre dos, recall 1.

Sus precisiones son distintas: BM25 obtiene 1/3 y dense 2/3. Si solo hubiese un documento relevante en el corpus, un resultado correcto en primer lugar tendría recall 1 y precision 1/3. Esa precision baja no implica por sí sola que la primera respuesta sea mala.

El [capítulo de evaluación de Introduction to Information Retrieval](https://nlp.stanford.edu/IR-book/pdf/08eval.pdf) desarrolla la diferencia entre cobertura de relevantes y proporción de resultados útiles.

## Reciprocal rank detecta si la primera respuesta útil se retrasa

Dos rankings pueden tener los mismos aciertos en el top tres y ofrecer experiencias distintas. Si el único documento relevante aparece primero, el lector lo encuentra antes que si aparece tercero.

Usamos **reciprocal rank truncado a tres**, que vale 1 dividido entre la posición del primer relevante. Si no aparece ninguno en ese prefijo, vale cero. El promedio entre consultas es **MRR @3**.

Para Q14, «caducidad cache», BM25 sitúa D11 primero y obtiene RR 1. Dense lo sitúa segundo y obtiene RR 0,5. Ambos recuperan ese relevante en el top tres y tienen el mismo recall, pero no el mismo RR.

Este fragmento de `evaluation.mjs` muestra el cálculo compartido por los dos métodos. `top` es el prefijo de tres resultados y `relevant` es el Set de IDs etiquetados:

```javascript
const hits = top.filter(r => relevant.has(r.id)).length;
const first = top.findIndex(r => relevant.has(r.id));
return {precision:hits/k, recall:hits/relevant.size, rr:first < 0 ? 0 : 1/(first+1), hits};
```

RR solo considera el primer acierto. Para una consulta que necesita combinar varios documentos, recall sigue aportando información que RR no recoge. La elección de métricas depende del uso que hará el lector de esos resultados.

## Una media necesita su partición y su denominador

El conjunto conserva diez consultas **dev** y diez **test**, de las que nueve tienen respuesta etiquetada. Los juicios ya eran conocidos al construir estos ejemplos: no presentamos test como una evaluación ciega ni como prueba de generalización a documentos nuevos.

Calculamos cada métrica por consulta y después su **macro average** entre las consultas respondibles de la misma partición. Cada pregunta pesa lo mismo, independientemente de cuántos documentos relevantes tenga.

En las nueve consultas respondibles de test, los valores redondeados son:

<div role="region" aria-label="Relevancia por método en test" tabindex="0" style="max-width:100%;overflow-x:auto">

| Método | Precision @3 | Recall @3 | MRR @3 |
| --- | ---: | ---: | ---: |
| BM25 | 0,296 | 0,833 | 0,889 |
| Dense | 0,296 | 0,778 | 0,722 |

</div>

La precision media coincide, aunque las pérdidas y posiciones no son las mismas. El resultado no demuestra que BM25 sea mejor para toda búsqueda en español; describe este corpus pequeño, sus etiquetas y esta configuración concreta del encoder.

En dev, BM25 obtiene recall 1 y MRR 1; dense, 0,9 y 0,9. Mantener ambas particiones visibles evita seleccionar únicamente el resumen más favorable a la explicación que queríamos contar.

<img src="/assets/interactive/vector-retrieval/quality-comparison.svg" alt="Comparación de precision, recall y MRR a tres en nueve consultas respondibles de test. La precision media coincide; BM25 tiene mayor recall y MRR en esta captura." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## Los errores concretos explican qué cambiar después

Q12 muestra una mejora: la búsqueda densa recupera los dos documentos de respaldo. Es una observación compatible con que el encoder relacione esas expresiones, pero este caso aislado no demuestra que resuelva todos los sinónimos.

Q17, «prestamos rust», muestra una regresión: BM25 recupera D15 primero y dense no lo sitúa entre los tres primeros. Q06, sobre reintentos e idempotencia, también queda fuera del top tres denso. Aumentar `ef_search` no arreglaría esas posiciones: ya estamos buscando de forma exhaustiva en estos veinte vectores.

Q19 contiene «toknizacion». Ambos métodos fallan dentro del top tres. Debemos conservarlo en el análisis en lugar de asumir que los embeddings corrigen cualquier error tipográfico.

Estos casos orientan experimentos posteriores: revisar la representación, la forma del texto de entrada, el modelo o la combinación de métodos. Cada cambio necesita una evaluación versionada y datos adicionales; no basta con corregir manualmente tres preguntas que ya conocemos.

## Una consulta sin respuesta no debe desaparecer del informe

Q20 pregunta por «índice glucémico» y no tiene documentos relevantes en este corpus de ingeniería. BM25 devuelve D02 y D01 por coincidencias léxicas; dense empieza por D01, D02 y D14.

Nuestro evaluador devuelve `null` para las métricas de esta consulta y la excluye del promedio de respondibles. Conjunto relevante vacío significa que no podemos dividir recall entre su tamaño. Tampoco le concedemos un acierto por defecto ni escondemos las respuestas obtenidas: el visor muestra los rankings y avisa de que no existe respuesta etiquetada.

Un sistema que necesite abstenerse requiere una evaluación específica de consultas sin respuesta. Una sola pregunta negativa no basta para fijar un umbral de cosine ni para estimar la tasa de falsas respuestas. Que un score sea positivo tampoco lo convierte en evidencia de relevancia.

## Visor: compara rankings antes de mirar el promedio

Abre **Relevancia**, selecciona Q12, Q14, Q17 y Q20 y alterna entre BM25 y dense. El panel conserva scores, posiciones, etiquetas y métricas; el gráfico marca cuáles de las tres primeras posiciones son relevantes.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Comparación de BM25 y dense retrieval con etiquetas y métricas por consulta" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para inspeccionar el ranking completo y el texto de cada resultado.

## Garantías y límites

Comparamos el mismo corpus, sin pérdidas ANN, con configuración fija y resultados conservados. El verificador recalcula rankings y métricas. Las etiquetas cubren las veinte consultas frente a los veinte documentos originales, no los registros adicionales del índice.

No medimos satisfacción de usuarios ni calidad universal del modelo. El tamaño, los juicios de un único autor y el conocimiento previo de las etiquetas limitan las conclusiones. Esta evaluación sirve para entender y detectar diferencias, no para declarar un ganador general.

## Ejercicio: explica una mejora y una regresión

Recalcula precision y recall de Q12 para los dos métodos. Después revisa Q14 y explica por qué RR cambia aunque el recall sea igual. Finalmente, localiza el documento relevante de Q17 en el ranking denso completo: distingue no recuperarlo en top tres de no tenerlo indexado.

Para ampliar el ensayo, escribe nuevas preguntas y etiqueta su relevancia antes de comparar una configuración nueva. Conserva Q20 como caso negativo y añade más consultas sin respuesta para poder evaluar una futura política de abstención.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) contiene la [comparación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/compare.mjs), las [consultas etiquetadas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/queries.json) y los [rankings guardados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/results/quality.json). El [evaluador compartido](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/lexical-search/evaluation.mjs) declara los denominadores y el truncamiento.

Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Tras instalar según el README, ejecuta desde su raíz:

```sh
pnpm --filter @luisrc-examples/vector-retrieval verify
```

Este comando audita la captura existente sin generar embeddings nuevos ni reemplazar resultados.

## Referencias

- [Introduction to Information Retrieval: evaluación de sistemas de recuperación](https://nlp.stanford.edu/IR-book/pdf/08eval.pdf).
- [Modelo utilizado: Xenova/paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2).
