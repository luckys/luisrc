---
id: P116-INCOMPLETE-JUDGMENTS
title: 'Un documento sin juzgar no es necesariamente irrelevante: evaluar dos buscadores con gold incompleto'
published: 2026-12-06T16:15:00Z
locale: es
translationKey: rag-evaluation-incomplete-judgments
slug: rag-evaluacion-juicios-incompletos
draft: true
status: draft
level: intermedio
prerequisites: [P116, RAG-RECALL-PRECISION]
description: 'Compara cobertura de juicios y precisión bajo supuestos explícitos para descubrir cuándo un benchmark favorece los candidatos ya anotados.'
author: 'Luis Ramírez Calle'
series: 'Evaluación RAG: datos, métricas y regresiones'
tags: [rag, retrieval, evaluacion, metricas]
---

Un benchmark declara que el buscador A acierta dos de sus tres primeros resultados y B ninguno. Al inspeccionar los datos aparece una diferencia: los tres resultados de A fueron revisados, pero nadie ha juzgado los de B. El cero de B describe una convención de puntuación; no demuestra que sus resultados sean irrelevantes.

La [entrega sobre el gold](/posts/evaluar-rag-gold-dataset-splits-etiquetas) explica cómo construir y separar conjuntos de evaluación. Aquí seguimos una consulta sintética para entender qué ocurre cuando los buscadores recuperan documentos distintos y las etiquetas cubren solo una parte del corpus.

## Tres estados, no dos

Para una consulta y un documento, distinguimos **relevante**, **irrelevante juzgado** y **sin juicio**. El último estado significa «no sabemos bajo este protocolo», no «el documento es malo». Relevancia es relativa a la consulta, al documento y a la rúbrica.

Nuestro ejemplo tiene `k = 3`, listas de tres documentos distintos y los siguientes juicios iniciales:

| Buscador | Top 3 | Juicios disponibles | Relevantes conocidos |
| --- | --- | ---: | ---: |
| A | `a1`, `a2`, `a3` | 3/3 | 2 |
| B | `b1`, `b2`, `b3` | 0/3 | 0 |

Si la convención trata lo no juzgado como irrelevante, la precisión observada es `2/3` para A y `0/3` para B. Es una convención usada por medidas tradicionales de recuperación con ciertos conjuntos incompletos; debe identificarse como tal, junto a la cobertura de juicios. El [informe de TREC 33](https://trec.nist.gov/pubs/trec33/papers/overview_33.pdf) explica el papel del *pooling* y ese supuesto.

## Un rango compatible con la información disponible

Suponiendo que los juicios existentes son correctos, podemos calcular para esta lista un límite inferior al tratar todos los elementos sin juicio como irrelevantes y otro superior al tratarlos todos como relevantes:

```text
límite inferior = relevantes juzgados / k
límite superior = (relevantes juzgados + sin juzgar) / k
```

A tiene el rango `2/3–2/3`; B, `0/3–3/3`. Estos son **límites lógicos para el top 3 concreto bajo ese supuesto**, no intervalos estadísticos ni probabilidades. Si las etiquetas existentes son erróneas o ambiguas, ni siquiera esos límites describen necesariamente la relevancia correcta.

<iframe src="/assets/interactive/rag-juicios-incompletos/explorer.html" title="Cobertura de juicios y rango de precisión para dos buscadores" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/rag-juicios-incompletos/explorer.html). Todos los candidatos y juicios son inventados; cambiar el control no solicita una evaluación humana real.

## Ampliar el conjunto puede cambiar la conclusión

En el escenario ficticio, un evaluador revisa después `b1`, `b2` y `b3` con la misma rúbrica y los marca relevantes. Ahora B obtiene `3/3`, frente a `2/3` de A. La inversión se ha construido deliberadamente para mostrar lo que podía esconderse en los documentos sin juicio; no predice que B vaya a ganar en una evaluación real.

```text
pool inicial:  candidatos A → juzgar → comparación parcial
pool ampliado: candidatos A ∪ candidatos B → juzgar nuevos → comparar de nuevo
```

Ampliar el *pool* con resultados de sistemas diversos puede mejorar la cobertura, pero consume trabajo de anotación y no garantiza que el corpus completo quede juzgado. El estudio de NIST sobre [sesgo y límites del pooling](https://www.nist.gov/publications/bias-and-limits-pooling-large-collections) analiza ese riesgo en colecciones grandes. Registra qué sistemas y profundidades aportaron candidatos, quién juzgó, versión de la rúbrica y desacuerdos. Si eliges qué anotar después de ver resultados, conserva un conjunto independiente para la decisión final y documenta esa selección.

Calcular precisión **solo entre documentos juzgados** tampoco soluciona automáticamente el problema: B no tiene denominador en la primera fase y, con cobertura parcial, los juzgados pueden ser una muestra sesgada. Hay métricas y diseños de muestreo específicos para juicios incompletos; su elección requiere supuestos y un protocolo explícitos.

## Reproducir

El [modelo del visor](/assets/interactive/rag-juicios-incompletos/model.mjs) calcula los recuentos y límites. Desde la raíz del blog:

```bash
node --test tests/rag-juicios-incompletos.test.mjs
```

Las pruebas comprueban estados desconocidos, la inversión del ejemplo y el rechazo de duplicados, juicios inválidos y listas más cortas que `k`. No llaman a buscadores ni miden acuerdo entre evaluadores. El modelo no cubre listas cortas, grados de relevancia, recall de corpus ni incertidumbre estadística.

**Ejercicio:** cambia uno de los juicios nuevos de B a irrelevante. Predice su precisión y compárala con A; después elimina ese juicio y explica por qué vuelve a existir un rango de resultados compatibles. Mantén separadas las cifras observadas de las hipótesis sobre los documentos sin juzgar.

## Referencias

Consultadas el 21 de diciembre de 2026: [TREC 33: metodología y juicios de relevancia](https://trec.nist.gov/pubs/trec33/papers/overview_33.pdf), [NIST: sesgo y límites del pooling](https://www.nist.gov/publications/bias-and-limits-pooling-large-collections) y [NIST: evaluación con información incompleta](https://www.nist.gov/publications/retrieval-evaluation-incomplete-information).
