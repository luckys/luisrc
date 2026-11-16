---
id: "RAG-NDCG"
title: "nDCG en un RAG: evaluar el orden sin perder los grados de relevancia"
published: "2026-11-07T11:00:00Z"
locale: "es"
translationKey: "rag-normalized-discounted-cumulative-gain"
slug: "rag-ndcg-orden-grados-ideal"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-MRR"]
description: "Cómo calcular ganancia, descuento, DCG e IDCG, qué información conserva nDCG y por qué un valor perfecto al primer puesto puede seguir dejando evidencia fuera."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "ndcg", "ranking", "evaluation"]
---

Dos listas empiezan por un documento relevante. Una coloca primero una fuente que responde todo; la otra empieza por una fuente parcial y deja la completa para después. **Reciprocal Rank** les da el mismo valor: el primer acierto aparece en posición 1.

Para distinguir ese orden necesitamos conservar algo que la relevancia binaria había eliminado: cuánto aporta cada documento según la rúbrica. **nDCG** combina grados de relevancia y posición, y compara la lista con un orden ideal al mismo cutoff.

Antes de calcularla hay que fijar qué significan los grados y cómo los convertimos en ganancia. El nombre de la métrica, por sí solo, no especifica todas esas decisiones.

## nDCG combina tres operaciones distintas

Las siglas vienen de **normalized discounted cumulative gain**. Podemos separar el cálculo en tres pasos:

1. Asignar una **gain**, o ganancia, a cada grado de relevancia.
2. Aplicar un **discount**, o descuento por posición, y acumular las contribuciones para obtener DCG.
3. Dividir entre el DCG de una lista ideal, IDCG, al mismo cutoff.

El resultado indica qué fracción de esa ganancia ideal consigue la lista evaluada. No representa la fracción de respuestas correctas de un generador.

La [referencia técnica de Microsoft Research sobre ranking](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/tr-2008-109.pdf) utiliza una ganancia exponencial y un descuento logarítmico. Nuestro protocolo declara la variante concreta: `2^grado - 1` y `log2(posición + 1)`. Otras definiciones pueden usar ganancias diferentes; no debemos comparar resultados sin comprobarlas.

<img src="/assets/visuals/rag-evaluation/RAG-NDCG.svg" alt="nDCG transforma grados en ganancia, descuenta por posición y divide DCG entre el ideal construido con todos los qrels al mismo cutoff. IDCG cero deja nDCG sin definir." width="360" height="850" loading="lazy" style="width:100%;height:auto" />

## Los grados necesitan una interpretación anterior a la fórmula

En el [gold de la serie](/posts/evaluar-rag-gold-dataset-splits-etiquetas), grado 0 significa que un documento no aporta hechos requeridos; grado 1, que aporta una parte; grado 2, que aporta todos.

La ganancia exponencial convierte esos grados en:

| Grado | Interpretación de esta rúbrica | Ganancia |
| --- | --- | --- |
| 0 | Ningún hecho requerido | 0 |
| 1 | Parte de los hechos requeridos | 1 |
| 2 | Todos los hechos requeridos | 3 |

Asignar 3 a un documento de grado 2 hace que su contribución pese más que la de un documento parcial. No demuestra que resulte exactamente tres veces más útil para un usuario. Es una elección de la función de evaluación.

Por eso las etiquetas requieren revisión. Si elevamos un documento de grado 1 a 2, no sólo cambiamos una descripción: cambiamos la ganancia que recibirá en cualquier posición. Un ranking puede parecer mejor tras ese cambio aunque el buscador no haya cambiado.

Conservamos la rúbrica y los archivos del gold fijados antes de ejecutar las búsquedas. Si aparece un error de anotación, necesitaremos otra versión y una explicación de su efecto.

## El descuento hace que el puesto importe

Para un documento en la posición i, empezando en 1, calculamos:

```text
contribución(i) = (2^grado(i) - 1) / log2(i + 1)
DCG@k = suma de las contribuciones hasta k
```

En la primera posición, `log2(2)` vale 1: se conserva toda la ganancia. En la segunda, dividimos entre aproximadamente 1,585. En la tercera, entre 2.

Mover una fuente con ganancia alta a un puesto posterior reduce su contribución. Un documento de grado 0 aporta cero con independencia de su posición, aunque colocarlo delante puede desplazar a otro documento relevante.

El código probado del [evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ranking-metrics.v1.mjs) guarda ganancia, descuento y contribución por posición:

```javascript
const gain = 2 ** grade - 1;
const discount = Math.log2(rank + 1);
```

Guardar esas cantidades permite revisar un resultado sin confiar únicamente en el total. Si aparece una puntuación inesperada, podemos comprobar si procede de la etiqueta, la posición o la fórmula.

## Un control muestra lo que RR deja de observar

Utilizamos dos controles escritos con cuatro IDs ficticios. A tiene grado 2, B tiene grado 1 y C y D tienen grado 0. No son nuevas búsquedas ni salidas de un modelo.

C05 devuelve `[A, B, C]`. Su DCG@3 es:

```text
3 / log2(2) + 1 / log2(3) + 0 / log2(4)
= 3 + 0,63093
≈ 3,63093
```

C06 devuelve `[B, A, C]`. Su DCG@3 es:

```text
1 / log2(2) + 3 / log2(3) + 0 / log2(4)
= 1 + 1,89279
≈ 2,89279
```

Ambos tienen Precision@3 = 2/3, Recall@3 = 1 y RR@3 = 1 con relevancia binaria. DCG distingue que el documento completo aparece antes en C05.

El ejemplo aísla una propiedad matemática. No demuestra que hayamos entrenado un reranker capaz de cambiar el orden de C06 al de C05. Esa mejora requeriría ejecutar y evaluar otra intervención.

## IDCG se construye con todos los juicios de la pregunta

DCG depende de cuánta ganancia existe para una pregunta. Para normalizarlo, construimos una lista ideal ordenando **todos los qrels** por grado y tomando el mismo cutoff k. Su DCG es **IDCG**, ideal discounted cumulative gain.

En el control anterior el ideal coloca A delante de B. IDCG@3 es aproximadamente 3,63093 para las dos listas. Por tanto:

```text
nDCG@3 de C05 ≈ 3,63093 / 3,63093 = 1
nDCG@3 de C06 ≈ 2,89279 / 3,63093 = 0,7967
```

<img src="/assets/interactive/rag-evaluation/ndcg-controls.svg" alt="Controles escritos C05 y C06: al intercambiar grados 2 y 1, nDCG@3 pasa de 1 a aproximadamente 0,7967 aunque Precision, Recall y RR coinciden. No es una comparación de buscadores ejecutados." width="360" height="540" loading="lazy" style="width:100%;height:auto" />

Un error frecuente es construir el ideal únicamente con los documentos recuperados. Si el buscador devolviese sólo B al primer puesto, ese falso ideal tendría ganancia 1 y produciría nDCG@1 = 1.

El ideal correcto conoce que A tiene ganancia 3. La lista que sólo devuelve B obtiene DCG@1 = 1 e IDCG@1 = 3: nDCG@1 = 1/3. Omitir un documento relevante no puede eliminarlo también de la referencia contra la que evaluamos.

## Un ideal vacío no debe convertirse silenciosamente en cero

Cuando todos los documentos tienen grado 0, IDCG vale 0. Nuestra implementación registra **null**, «no definido»:

```javascript
const ndcg = idcg > 0 ? dcg / idcg : null;
```

Es distinto de devolver una lista vacía para una pregunta que sí tiene documentos relevantes. En ese caso, DCG es 0 e IDCG es positivo: nDCG vale 0.

Igual que en [MRR](/posts/rag-mrr-primer-acierto-cobertura), el protocolo informa aparte de las preguntas sin evidencia y no las convierte en puntuaciones perfectas por no tener nada que recuperar. Las herramientas pueden adoptar convenciones distintas; el informe debe declarar la utilizada.

También rechazamos rankings con IDs duplicados o sin juicio. En esta colección todos los documentos están juzgados. En una colección con anotaciones parciales habría que definir el tratamiento de **unjudged** antes de calcular el ideal y los promedios.

## nDCG igual a uno todavía puede dejar evidencia fuera

En Q008 las dos fuentes relevantes tienen grado 1. Al evaluar k = 1, el ideal sólo contiene una de ellas y su ganancia es 1. La búsqueda también coloca una en primer lugar: nDCG@1 = 1.

Pero la pregunta necesita ambas fuentes. Recall@1 sigue en 0,5. nDCG es perfecto respecto al mejor orden posible **dentro de ese cutoff**, no respecto a recuperar toda la evidencia de la colección.

En las doce preguntas de test con respuesta, nDCG medio vale 1 en k = 1, 2, 3 y 5. Eso convive con un Recall medio de 0,75 en k = 1. En las cuatro preguntas de dev con respuesta, nDCG@3 medio es aproximadamente 0,8467.

Hay otro límite del gold que debemos conservar: dentro de cada pregunta de esta captura, los grados positivos son todos 1 o hay un único documento de grado 2. No tenemos una pregunta real del benchmark que mezcle un documento de grado 2 con otro de grado 1. Para explicar ese intercambio hemos utilizado C05 y C06 como controles, sin atribuirlo a las búsquedas ejecutadas.

## Cambiar k cambia también el ideal

No debemos leer nDCG@1 y nDCG@3 como si fueran dos medidas de mejora con la misma referencia. Cada una normaliza contra su propio ideal al cutoff correspondiente.

En el control C01, A aparece primero y B no está en la lista. nDCG@1 es 1. Al ampliar el cutoff, el ideal incorpora también B, pero la lista añade documentos de grado 0. La puntuación normalizada puede bajar aunque el primer resultado siga intacto.

Además, DCG acumula ganancias por documento. Si dos fuentes repiten la misma evidencia, la métrica no descuenta automáticamente esa redundancia factual. Una rúbrica puede valorar ambas y el sistema seguir gastando contexto en información repetida.

Estas limitaciones no hacen inútil la métrica. Delimitan qué decisión ayuda a tomar: comparar orden y ganancia anotada, con el mismo gold, la misma variante y el mismo cutoff. Para estudiar evidencia seleccionada, respaldo de afirmaciones y puntos omitidos necesitamos otras medidas.

## Revisa las contribuciones antes de comparar medias

En el visor, alterna C05 y C06 en «Controles redactados» y abre el ideal. Después vuelve a «Captura BM25», selecciona Q008 y compara k = 1 y k = 2. Observa el cambio de Recall junto a un nDCG que permanece en 1.

<iframe src="/assets/interactive/rag-evaluation/ranking.html?mode=control&amp;focus=ndcg&amp;case=C05" title="Contribuciones DCG, ideal y nDCG de controles escritos y búsquedas BM25 guardadas sin mezclar sus resultados" width="100%" height="1850" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`. `node packages/rag-evaluation/verify-rankings.v1.mjs` verifica la [captura y sus fuentes](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/rankings.v1.json); `pnpm --filter @luisrc-examples/rag-evaluation test` ejecuta las pruebas de métricas y del dataset. La captura conserva veinte búsquedas, ochenta evaluaciones y cero ejecuciones de modelos generativos.

Como ejercicio, calcula IDCG con un documento relevante que no figure en la lista recuperada y repite el cálculo omitiéndolo del ideal. Explica por qué el segundo resultado premia una referencia incompleta. Después identifica qué información adicional necesitarías para saber si los documentos que llegan al contexto permiten responder toda la pregunta: esa pregunta abre la siguiente entrega sobre [la evidencia que llega al contexto](/posts/rag-context-relevance-evidencia-seleccionada).
