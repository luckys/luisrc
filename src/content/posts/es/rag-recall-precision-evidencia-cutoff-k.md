---
id: "RAG-RECALL-PRECISION"
title: "Recall@k y Precision@k: recuperar evidencia sin confundir cantidad con cobertura"
published: "2026-11-07T09:00:00Z"
locale: "es"
translationKey: "rag-recall-precision"
slug: "rag-recall-precision-evidencia-cutoff-k"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P116"]
description: "Qué cuentan Recall@k y Precision@k, cómo tratar listas cortas y gold vacío y por qué encontrar documentos relevantes todavía no demuestra una respuesta completa."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "retrieval", "evaluation", "metrics"]
---

La pregunta pide el separador del CSV y la zona horaria de sus fechas. El primer resultado contiene la zona UTC, pero no el separador. La búsqueda ha encontrado información útil; todavía falta una fuente para contestar todo.

Ese es el caso Q008 del [gold que construimos antes de comparar modelos](/posts/evaluar-rag-gold-dataset-splits-etiquetas). Nos sirve para separar dos preguntas: cuánto de la evidencia relevante hemos recuperado y cuánto de lo que entregamos es relevante.

**Recall@k** y **Precision@k** responden a esas preguntas sobre un conjunto de resultados. Necesitan una unidad de evaluación, unos juicios de referencia y una decisión explícita sobre qué significa k. Sin eso, dos porcentajes con el mismo nombre pueden medir cosas distintas.

## Primero decidimos qué cuenta como documento relevante

Nuestro corpus tiene 16 documentos. Cada pregunta dispone de un juicio para cada documento. La rúbrica asigna grado 0 cuando no aporta ninguno de los hechos requeridos, 1 cuando aporta una parte y 2 cuando aporta todos.

Para estas dos métricas hacemos una conversión **binaria**: los grados 1 y 2 cuentan como relevantes. Cada ID cuenta una vez. Un documento de grado 2 no suma dos aciertos.

Es una decisión importante para Q008: `exports-1` contiene el separador y `exports-2` la zona horaria. Cada uno tiene grado 1, porque aporta una parte de la respuesta. El conjunto de documentos relevantes es:

```text
R = {exports-1, exports-2}
```

La relevancia está definida para esa pregunta, no como una propiedad permanente del documento. `backups-1` puede responder otra solicitud y seguir siendo irrelevante aquí.

La documentación de [medidas de evaluación de TREC](https://trec.nist.gov/pubs/trec14/appendices/CE.MEASURES05.pdf) distingue la recuperación del conjunto relevante de la precisión de los resultados devueltos. Aquí fijamos además un cutoff y el tratamiento de los casos límite del laboratorio.

## Recall@k mide qué parte del conjunto relevante hemos recuperado

Llamamos **top-k** al prefijo de hasta k documentos de una lista ordenada. Recall@k divide los documentos relevantes presentes en ese prefijo entre todos los relevantes anotados para la pregunta:

```text
Recall@k = |top-k ∩ R| / |R|
```

En la captura BM25 de Q008, los tres primeros IDs son `exports-2`, `exports-1` y `backups-1`. Si cortamos después del primero, hay un acierto de dos posibles: Recall@1 = 1/2.

Al incluir el segundo documento recuperamos los dos: Recall@2 = 2/2 = 1. Añadir `backups-1` no aporta otro acierto y Recall@3 sigue en 1.

Esto mide cobertura de **documentos relevantes**, no cobertura semántica de una respuesta. En otro dataset podría haber dos documentos redundantes con el mismo hecho: recuperar uno permitiría responder, pero no daría Recall documental 1. La unidad y la anotación determinan cómo interpretar el número.

Tampoco equivale a recuperar todos los hechos cuando el gold es incompleto. La métrica sólo puede exigir los documentos que hemos anotado. Por eso la revisión del gold forma parte de la evaluación.

## Precision@k mide cuántos puestos son relevantes

En este protocolo, Precision@k divide los aciertos entre el número de puestos solicitados:

```text
Precision@k = |top-k ∩ R| / k
```

Para la misma búsqueda, obtenemos:

<div role="region" aria-label="Resultados por cutoff con desplazamiento horizontal" tabindex="0" style="overflow-x:auto;max-width:100%">

| Cutoff | Aciertos | Precision@k | Recall@k |
| --- | --- | --- | --- |
| 1 | 1 | 1 | 0,5 |
| 2 | 2 | 1 | 1 |
| 3 | 2 | 0,6667 | 1 |

</div>

El tercer resultado reduce la proporción de puestos relevantes sin aumentar la cobertura. Esta tabla no necesita ejecutar tres búsquedas: evaluamos tres prefijos de la misma lista guardada.

Una búsqueda puede tener Precision@1 = 1 porque el primer documento aporta algo útil y Recall@1 = 0,5 porque falta otro documento. Los dos valores son compatibles. Ninguno afirma que un generador ya haya respondido correctamente.

<img src="/assets/visuals/rag-evaluation/RAG-RECALL-PRECISION.svg" alt="El evaluador identifica documentos relevantes, toma el prefijo top-k y divide los mismos aciertos entre k para Precision y entre el conjunto relevante para Recall. El gold vacío deja Recall sin definir." width="360" height="750" loading="lazy" style="width:100%;height:auto" />

## Con listas cortas hay que declarar el denominador

Supongamos que pedimos tres resultados y el buscador devuelve uno, que es relevante. Si dividimos entre lo devuelto, obtenemos 1/1. Si calculamos la Precision@3 que hemos definido, obtenemos 1/3.

No debemos intercambiar esas definiciones manteniendo el mismo nombre. Nuestro evaluador conserva `returned` y `missingSlots`, además de k, para que la diferencia quede visible.

El control escrito C04 ilustra exactamente ese caso. No es una salida de BM25: utiliza los IDs ficticios A, B, C y D para comprobar el comportamiento del evaluador. Es útil para probar una condición que no conviene esconder detrás de una media.

En [ranking-metrics.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ranking-metrics.v1.mjs), el cálculo queda así:

```javascript
const precision = hits / k;
const recall = relevantTotal ? hits / relevantTotal : null;
```

El módulo completo valida antes los IDs, los juicios y el cutoff. Rechaza duplicados y documentos sin juicio, en lugar de contarlos dos veces o inventar una etiqueta.

## Un gold vacío no regala un Recall perfecto

Tres preguntas de test no tienen evidencia que permita responderlas. Por ejemplo, Q018 pide la moneda utilizada al exportar importes, algo que el corpus no especifica.

Aquí no hay documentos relevantes anotados. El denominador de Recall es cero, así que registramos **null**, «no definido». No lo sustituimos por 0 ni por 1.

Precision@k sí vale 0 con nuestra convención: ningún puesto contiene un documento relevante. Esa cifra no distingue entre no devolver nada y devolver varios documentos que no responden la pregunta. Informamos también de si hubo resultados.

En esta captura las tres preguntas de test sin respuesta obtienen candidatos. No se ha ejecutado un generador, por lo que no podemos llamarlas tres alucinaciones ni tres abstenciones incorrectas. Sabemos que retrieval ofrece documentos sin evidencia suficiente; queda por evaluar cómo responde el resto del sistema.

Excluir estos casos del promedio de Recall no significa excluirlos del informe. Necesitan su propio recuento y, después, una evaluación de **no-answer**.

## Las medias necesitan su población al lado

Entre las 12 preguntas de test con respuesta, la media de Recall@1 es **0,75** y la de Precision@1 es **1**. Seis requieren un documento y seis requieren dos; en estas últimas, el primer resultado recupera sólo uno.

Con k = 2, el Recall medio llega a 1. Con k = 3 sigue en 1 y la Precision media de esas 12 preguntas es **0,5**.

Si incluimos las tres preguntas sin respuesta al calcular Precision@3, la media de las 15 preguntas de test pasa a **0,4**. El buscador no ha cambiado. Ha cambiado la población incluida en el promedio.

<img src="/assets/interactive/rag-evaluation/precision-recall.svg" alt="En las doce preguntas de test con respuesta, Recall medio pasa de 0,75 a 1 entre k1 y k2. Precision media vale 1, 0,75, 0,5 y 0,3 para k1, k2, k3 y k5. Son prefijos del mismo BM25 fijado." width="360" height="620" loading="lazy" style="width:100%;height:auto" />

En dev hay además un fallo que conviene conservar. Q002 necesita `backups-1` y `backups-2`; al cortar en cinco resultados sólo recuperamos el primero. Su Recall@5 es 0,5. La media de Recall@3 de las cuatro preguntas de dev con respuesta es 0,875, inferior al 1 de test.

El dataset es pequeño, sintético y conocido por su redactor. No interpretamos esa diferencia como una prueba de que test sea más fácil en general ni como garantía de rendimiento con usuarios reales. Revisamos los casos que producen cada media.

## Aumentar k no mejora todas las métricas de la misma forma

Cuando evaluamos prefijos de una lista fija, el número de aciertos no puede disminuir al aumentar k. Por tanto, Recall@k no disminuye para esa lista y ese gold.

Precision@k puede subir, bajar o quedarse igual. El control C03 empieza con un resultado irrelevante y después añade dos relevantes: Precision@1 es 0 y Precision@3 es 2/3. No sería correcto enseñar que «añadir resultados siempre reduce Precision».

Tampoco debemos ampliar ese razonamiento a dos consultas diferentes de un índice aproximado o a dos pipelines con filtros distintos. Allí puede cambiar la lista, no sólo su prefijo. El experimento necesita describir qué se mantuvo fijo.

Más resultados también pueden consumir espacio de contexto y tiempo, pero esta captura no mide esos costes. Antes de elegir k por una media de Recall, tendremos que comprobar qué fuentes caben y qué utiliza realmente el generador.

## Qué se ejecutó y qué puedes inspeccionar

El protocolo fijó una única configuración **BM25**, con k1 = 1,2 y b = 0,75. El analyzer convierte a minúsculas y normaliza las vocales acentuadas; no elimina stopwords ni aplica stemming. Indexa título y cuerpo, conserva scores positivos y desempata por ID.

Se ejecutaron **20 búsquedas**, una por pregunta, y se calcularon **80 evaluaciones** para k = 1, 2, 3 y 5. Los hashes conservan datos, código, configuración y la pareja de modelos elegida para una fase posterior. No se ajustó el buscador para mejorar estos resultados de test ni se ejecutaron generadores aquí.

En el visor, selecciona Q008 y cambia k entre 1, 2 y 3. Después compara Q002 y Q018. En el origen «Controles redactados» puedes examinar C03 y C04 sin mezclarlos con las medias del experimento.

<iframe src="/assets/interactive/rag-evaluation/ranking.html?focus=recall&amp;case=Q008" title="Recall y Precision de búsquedas BM25 guardadas y controles escritos con denominadores explícitos" width="100%" height="1850" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde la raíz puedes ejecutar `node packages/rag-evaluation/verify-rankings.v1.mjs` para comprobar la [captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/rankings.v1.json) mediante hashes y replay determinista, y `pnpm --filter @luisrc-examples/rag-evaluation test` para las pruebas. El capturador rechaza sobrescribir una ejecución existente.

Como ejercicio, conserva los dos IDs relevantes de Q008 pero muévelos a las posiciones 2 y 3 de una lista de tres. Precision@3 y Recall@3 no cambian. El primer acierto sí: esa diferencia será la pregunta central de la siguiente entrega sobre [MRR y el primer acierto](/posts/rag-mrr-primer-acierto-cobertura).
