---
id: P116-RECALL-AGGREGATION
title: 'Dos formas de agregar Recall@k pueden elegir buscadores distintos'
published: 2026-12-06T16:00:00Z
locale: es
translationKey: rag-recall-aggregation-query-document
slug: rag-recall-agregacion-consultas-documentos
draft: true
status: draft
level: intermedio
prerequisites: [RAG-RECALL-PRECISION]
description: 'Compara la media por consulta con la proporción agregada de documentos relevantes y descubre cómo sus pesos cambian la decisión.'
author: 'Luis Ramírez Calle'
series: 'Evaluación RAG: datos, métricas y regresiones'
tags: [rag, retrieval, evaluacion, metricas]
---

Un informe recomienda el buscador A y otro recomienda B. Ambos usan las mismas consultas, los mismos juicios de relevancia y el mismo corte `k = 10`. La diferencia está en cómo agregan el recall: uno da el mismo peso a cada consulta y el otro a cada par consulta-documento relevante.

La entrega sobre [Recall@k y Precision@k](/posts/rag-recall-precision-evidencia-cutoff-k) define las métricas por consulta. Aquí examinamos qué pregunta responde una agregación y por qué cambiarla puede invertir una decisión de producto.

## Dos consultas con diferente cantidad de evidencia

Los siguientes recuentos son **sintéticos**; no proceden de modelos ni de usuarios. Un acierto es un documento relevante distinto recuperado en los primeros diez resultados. Para Q1 hay dos documentos relevantes anotados; para Q2 hay diez.

| Consulta | Relevantes anotados | A: aciertos / relevantes | B: aciertos / relevantes |
| --- | ---: | ---: | ---: |
| Q1 | 2 | 2/2 = 1 | 0/2 = 0 |
| Q2 | 10 | 0/10 = 0 | 6/10 = 0,6 |

Además incluimos Q3 sin documentos relevantes anotados. Con la definición de esta serie, su recall es **indefinido**: no dividimos entre cero ni afirmamos que el sistema haya fallado. La excluimos de ambas agregaciones e informamos de su presencia; otra política debe declararse antes de comparar.

## La media por consulta y la proporción agregada

La **media por consulta** suma el recall de cada consulta evaluable y divide por el número de consultas evaluables. En este artículo la llamaremos *macro*:

```text
A = (2/2 + 0/10) / 2 = 0,5
B = (0/2 + 6/10) / 2 = 0,3
```

La **proporción agregada** suma los aciertos y los relevantes sobre las consultas evaluables; aquí la llamaremos *micro*:

```text
A = (2 + 0) / (2 + 10) = 2/12 ≈ 0,167
B = (0 + 6) / (2 + 10) = 6/12 = 0,5
```

Macro prefiere A y micro prefiere B. Ninguno de los cálculos es aritméticamente incorrecto: responden a pesos distintos. En micro, Q2 tiene cinco veces el peso de Q1 porque tiene cinco veces más documentos relevantes anotados. Si un mismo documento es relevante para dos consultas, cuenta como dos pares consulta-documento en esta definición.

```text
macro:  Q1 ── peso 1/2 ──┐
        Q2 ── peso 1/2 ──┴─→ media de recalls
micro:  Q1 ── peso 2/12 ─┐
        Q2 ─ peso 10/12 ─┴─→ aciertos totales / relevantes totales
```

<iframe src="/assets/interactive/rag-recall-agregacion/explorer.html" title="Comparación de recall agregado por consulta y por documentos relevantes" loading="lazy" width="100%" height="420" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/rag-recall-agregacion/explorer.html). Cambia la agregación sobre los mismos recuentos; no ejecuta un buscador ni mide un modelo.

## Elegir según la pregunta, no según la cifra más alta

La media por consulta se aproxima a «¿qué cobertura obtiene una consulta evaluable elegida de esta muestra con el mismo peso?». La proporción agregada responde «¿qué fracción de todos los pares relevantes anotados recuperamos?». Ninguna proporciona por sí sola el porcentaje de preguntas completamente respondidas: dos documentos pueden ser redundantes o una respuesta necesitar varios hechos.

El número de relevantes también depende de la anotación. Si una consulta tiene muchos duplicados anotados y otra pocos, la segunda fórmula da más peso a la primera aunque el producto no necesite todos los duplicados. Si las consultas de la muestra no representan el tráfico real, darles peso uniforme tampoco representa automáticamente a los usuarios. Se pueden definir pesos de producto, pero deben justificarse y registrarse junto a la población y el gold.

No hay una regla universal que convierta Q3 en fallo, éxito o caso excluido. Aquí se marca como indefinida y se cuenta aparte. Una consulta sin respuesta esperada puede requerir una evaluación de abstención; una consulta cuyo gold está incompleto requiere revisar la anotación. Confundir ambos casos oculta problemas distintos.

## Reproducir

El [modelo del visor](/assets/interactive/rag-recall-agregacion/model.mjs) contiene los recuentos y las dos fórmulas. Desde la raíz del blog:

```bash
node --test tests/rag-recall-agregacion.test.mjs
```

Las pruebas comprueban la inversión, el gold vacío y el rechazo de recuentos imposibles o IDs duplicados. El ejemplo recibe **recuentos ya calculados**: no verifica rankings, duplicados dentro de un ranking ni la calidad de las etiquetas. Para comparar buscadores reales, conserva resultados por consulta, cutoff, versión del corpus, juicios y casos excluidos; complementa la cifra agregada con el análisis de errores y la incertidumbre apropiada.

**Ejercicio:** cambia B en Q2 de seis a cuatro aciertos. Calcula ambas agregaciones antes de ejecutar el test y explica cuál gana con cada una. Añade una consulta sin relevantes y comprueba que cambia el número de excluidas, no el denominador de las consultas evaluables.

## Referencias

Consultadas el 21 de diciembre de 2026: [NIST TREC: medidas de evaluación](https://trec.nist.gov/pubs/trec14/appendices/CE.MEASURES05.pdf) para recall y agregaciones por tema, y [scikit-learn: opciones de agregación de recall](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.recall_score.html) como comparación de conceptos micro y macro en clasificación. La definición de este artículo es por pares consulta-documento y debe leerse con su propio protocolo.
