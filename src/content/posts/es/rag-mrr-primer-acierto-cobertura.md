---
id: "RAG-MRR"
title: "MRR en un RAG: el primer acierto no demuestra que la búsqueda esté completa"
published: "2026-11-07T10:00:00Z"
locale: "es"
translationKey: "rag-mean-reciprocal-rank"
slug: "rag-mrr-primer-acierto-cobertura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-RECALL-PRECISION"]
description: "Cómo calcular Reciprocal Rank y MRR, qué cambia con el cutoff y por qué una fuente parcial en primer lugar puede ocultar evidencia que aún falta."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "retrieval", "mrr", "evaluation"]
---

Las doce preguntas de test con respuesta tienen una fuente relevante en primera posición. Su **MRR@1** vale 1. Sin embargo, en seis preguntas todavía falta otro documento necesario para responder todos los puntos.

No hay una contradicción en las métricas. **Mean Reciprocal Rank** pregunta dónde aparece el primer resultado relevante; no cuenta toda la evidencia que queda por recuperar. Para usarla bien necesitamos entender esa decisión y mirar también la cobertura.

En la [entrega sobre Recall y Precision](/posts/rag-recall-precision-evidencia-cutoff-k) vimos que reordenar los mismos tres documentos no cambia sus aciertos totales. Ahora vamos a observar lo que ese cambio sí modifica: cuántos resultados hay antes del primer acierto.

## Reciprocal Rank convierte una posición en una puntuación

Para una pregunta, **Reciprocal Rank**, o **RR**, es el inverso de la posición del primer resultado relevante. Las posiciones empiezan en 1:

| Primer acierto | RR |
| --- | --- |
| Posición 1 | 1 |
| Posición 2 | 0,5 |
| Posición 3 | 0,3333 |
| Posición 4 | 0,25 |

Si hay documentos relevantes anotados, pero ninguno aparece dentro del prefijo evaluado, RR vale 0.

La regla da más importancia a un acierto temprano. Mover el primero de la posición 2 a la 1 cambia RR de 0,5 a 1. Moverlo de la 4 a la 3 lo cambia de 0,25 a aproximadamente 0,3333. No es una escala lineal de posiciones.

La [documentación de las colecciones QA de TREC](https://trec.nist.gov/data/qa.html) describe esta forma de evaluación y su uso sobre respuestas. Nuestro laboratorio aplica la misma idea de posición a **documentos** relevantes. La unidad juzgada cambia: no estamos midiendo aquí respuestas correctas de un generador.

## El cutoff forma parte del nombre de la métrica

Imagina la lista `[D, A, B]`, donde D es irrelevante y A y B son relevantes. Al evaluar sólo el primer resultado no aparece ningún acierto: RR@1 = 0.

Con k = 2 aparece A en segunda posición y RR@2 = 1/2. Al ampliar a k = 3 llega también B, pero el primer acierto sigue siendo A: RR@3 = 1/2.

Esta es la diferencia entre mejorar el acceso al primer resultado útil y añadir más evidencia después. RR sólo observa el primer evento.

En el protocolo conservamos la posición como `firstRelevantRank`. Así podemos inspeccionar el dato antes de promediarlo y distinguir «no hay acierto dentro del cutoff» de «no existe gold relevante».

<img src="/assets/visuals/rag-evaluation/RAG-MRR.svg" alt="Reciprocal Rank utiliza la primera posición relevante dentro de k y MRR promedia esos valores. El primer acierto puede ser parcial; gold vacío queda fuera del promedio según este protocolo." width="360" height="750" loading="lazy" style="width:100%;height:auto" />

## MRR promedia puntuaciones, no posiciones

Para un conjunto de preguntas elegibles, MRR es la media aritmética de sus RR:

```text
MRR@k = (RR@k de q1 + ... + RR@k de qn) / n
```

Como ejemplo de cálculo independiente de la captura, supongamos primeros aciertos en las posiciones 1, 2 y 4. Sus RR son 1, 0,5 y 0,25; la media es aproximadamente **0,5833**.

No calculamos primero la posición media, 7/3, para invertirla después. Ese procedimiento daría 3/7, aproximadamente 0,4286, que es otra operación. Tampoco eliminamos del promedio las preguntas que tienen evidencia anotada pero no consiguen ningún acierto: aportan RR = 0.

La población elegida necesita aparecer en el informe. En esta colección calculamos MRR sobre las preguntas con al menos un documento relevante: cuatro de dev y doce de test. Las preguntas sin respuesta tienen otro tratamiento explícito.

## Una fuente parcial puede dar RR igual a uno

En Q008 preguntamos por el separador del CSV y la zona horaria de las fechas exportadas. La primera fuente es `exports-2`, que aporta UTC. La segunda es `exports-1`, que aporta el separador.

Ambas tienen grado 1 en la rúbrica porque cada una cubre parte de los hechos requeridos. Al convertir grados 1 y 2 en «relevante», la primera fuente ya es un acierto válido para RR.

Por eso Q008 tiene RR@1 = 1 y Recall@1 = 0,5. Cuando ampliamos a dos resultados, Recall llega a 1 y RR permanece en 1.

Esta propiedad no es un error del código. Es consecuencia de la pregunta que hace la métrica. Si quisiéramos considerar relevante sólo una fuente que responde todo por sí sola, tendríamos que cambiar la definición. En Q008 ninguna fuente cumpliría esa condición por separado, aunque juntas permiten responder.

No conviene cambiar el umbral de relevancia después de ver una media incómoda. Primero definimos la tarea; después interpretamos el valor con esa definición.

## Dos listas pueden tener el mismo MRR y distinta cobertura

El control redactado C01 utiliza `[A, C, D]`; C02 utiliza `[A, B, D]`. A y B son relevantes. En ambas listas, A ocupa la primera posición, de modo que RR@3 = 1.

C01 recupera un documento relevante de dos: Recall@3 = 0,5. C02 recupera ambos: Recall@3 = 1. Si sólo mirásemos MRR, esa mejora pasaría inadvertida.

También puede ocurrir lo contrario. C02 y C03 contienen los mismos dos documentos relevantes entre los tres primeros, pero C03 empieza por D. Su Recall@3 y Precision@3 coinciden; su RR pasa de 1 a 0,5.

Los controles están escritos para aislar esas propiedades. No son resultados de dos modelos ni demuestran que una intervención de ranking consiga esa mejora en búsquedas reales.

## Qué muestran las medias de la captura real

Entre las doce preguntas de test con respuesta, MRR vale **1** en los cuatro cutoffs evaluados: 1, 2, 3 y 5. Recall pasa de **0,75** a **1** al ampliar de uno a dos documentos.

<img src="/assets/interactive/rag-evaluation/mrr-coverage.svg" alt="En doce preguntas de test con respuesta, MRR es 1 en k1, k2, k3 y k5. Recall vale 0,75 en k1 y 1 desde k2. El primer acierto no revela que a k1 faltan fuentes." width="360" height="620" loading="lazy" style="width:100%;height:auto" />

En dev, MRR@1 es **0,75** y MRR@2 es **0,875**. Q002 explica el cambio: comienza por `exports-1`, irrelevante para su pregunta sobre copias de seguridad, y encuentra `backups-1` en segunda posición.

La otra fuente relevante, `backups-2`, no aparece entre los cinco primeros resultados. RR ya no cambia después del primer acierto; Recall@5 de esa pregunta sigue en 0,5.

Conservar ese fallo ayuda a evitar una lectura demasiado cómoda del promedio. El baseline BM25 es fijo y el dataset es público, pequeño y sintético. No hemos hecho una búsqueda de configuraciones ni demostrado una mejora generalizable a partir de estas veinte preguntas.

## Gold vacío y cero aciertos son casos distintos

En el [dataset inicial](/posts/evaluar-rag-gold-dataset-splits-etiquetas) hay cuatro preguntas sin respuesta en el corpus. Para ellas no existe una primera posición relevante posible según la anotación.

Nuestro protocolo registra RR como **null** y las deja fuera del denominador de MRR. Las cuenta por separado. Es una convención declarada para esta colección, no una afirmación de que todas las herramientas deban tratar así todas las tareas de no-answer.

Una pregunta con evidencia anotada que no recupera ningún documento relevante sí aporta 0. Excluirla por ser un fallo inflaría la media.

La implementación conserva la distinción:

```javascript
const rr = relevantTotal
  ? (firstRelevantRank === null ? 0 : 1 / firstRelevantRank)
  : null;
```

El [evaluador completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ranking-metrics.v1.mjs) usa el mismo gold y el mismo prefijo para Recall, Precision, RR y nDCG. Los tests cubren ausencia de resultados, primer acierto tardío y denominadores separados.

## Los empates también forman parte del protocolo

Si dos documentos tienen el mismo score, elegir el orden puede cambiar dónde aparece el primer relevante. Necesitamos una política de desempate reproducible, definida antes de consultar el gold para evaluar.

El BM25 de este laboratorio ordena primero por score y después por ID ascendente. No reordena un empate usando las etiquetas para colocar delante la respuesta correcta. Esa decisión no dice que el ID sea una señal de relevancia; permite describir exactamente la lista evaluada.

Tampoco descartamos los resultados irrelevantes antes de localizar el acierto. Si filtráramos `[D, A, B]` con el gold, quedaría `[A, B]` y RR se convertiría artificialmente en 1. El evaluador debe observar la lista que produjo el sistema, no una lista corregida con las respuestas de referencia.

## Inspecciona qué deja de cambiar después del primer acierto

En el visor, empieza con Q008 y alterna k entre 1 y 2. Después elige Q002 para ver un primer acierto tardío. Cambia al origen «Controles redactados» y compara C01, C02 y C03.

<iframe src="/assets/interactive/rag-evaluation/ranking.html?focus=rr&amp;case=Q008" title="Primer acierto y RR de búsquedas guardadas con comparación explícita de cobertura" width="100%" height="1850" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecuta `pnpm --filter @luisrc-examples/rag-evaluation test`. El comando `node packages/rag-evaluation/verify-rankings.v1.mjs` verifica los hashes y reproduce las [listas capturadas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/rankings.v1.json) sin modificar el gold ni generar respuestas.

Como ejercicio, conserva el primer documento relevante en posición 1 y coloca los demás relevantes fuera del cutoff. Calcula qué cambia en Recall y qué permanece igual en RR. Después intercambia un documento de grado alto con otro parcial dentro del primer puesto útil: para estudiar esa diferencia necesitaremos conservar los grados con [nDCG y un ideal explícito](/posts/rag-ndcg-orden-grados-ideal).
