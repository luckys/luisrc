---
id: "LM-LOSS"
title: "Next-token loss y perplexity: qué miden y cuándo se pueden comparar"
published: "2026-10-28T18:00:00Z"
locale: "es"
translationKey: "language-models-lm-loss"
slug: "lm-next-token-loss-perplexity-evaluacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LM-CONTEXT"]
description: "Cómo agregar cross-entropy por target y comparar con un baseline. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

Dos modelos pueden acertar el mismo número de tokens y asignar probabilidades muy distintas a los que fallan. Uno puede dejar bastante masa en la respuesta observada; otro descartarla casi por completo. Top-1 accuracy no distingue esos dos comportamientos.

La **next-token loss** utiliza la probabilidad del target observado. La **perplexity** transforma su promedio a otra escala. Ambas necesitan un contrato claro sobre tokenizer, targets y contexto para que una comparación tenga sentido.

## Cross-entropy penaliza la probabilidad de la continuación observada

Para un target concreto calculamos **−ln p(target | prefijo)**. Si recibe probabilidad 0,5, la contribución es aproximadamente 0,6931; con 0,1, sube a 2,3026. Usamos logaritmos naturales, así que hablamos de **nats por token**.

No se penaliza simplemente «no escoger la palabra ganadora». Se penaliza cuánta probabilidad asignó el modelo al target. Una distribución algo indecisa y otra equivocada con mucha confianza pueden tener el mismo top-1 y losses muy diferentes.

El target de cada ejemplo es la continuación que aparece en esa frase. Eso no demuestra que sea la única válida. En nuestro corpus un mismo prefijo admite varios objetos; el aprendizaje debe repartir probabilidad entre ejemplos que comparten ese contexto.

## Calcular desde logits evita el logaritmo de un cero numérico

El softmax puede producir valores extremadamente pequeños. Calcular primero esa probabilidad en punto flotante y después su logaritmo puede perder información por underflow. Usamos log-sum-exp de forma estable.

Esta función se contrasta con cada loss por posición archivada de PyTorch:

```javascript
export function nextLoss(logits, target) {
  if (!logits.length || logits.some(x => !Number.isFinite(x))) throw Error('Logits inválidos');
  if (!Number.isInteger(target) || target < 0 || target >= logits.length) throw Error('Target inválido');
  const maximum = Math.max(...logits);
  const sum = logits.reduce((total, x) => total + Math.exp(x - maximum), 0);
  return maximum + Math.log(sum) - logits[target];
}
```

Restamos el logit del target al logaritmo de la suma de exponenciales. Con logits `[1000, -1000]` y el segundo token como target, obtenemos una loss finita de 2000 aunque su probabilidad pudiera redondearse a cero.

<img src="/assets/visuals/language-models/LM-LOSS.svg" alt="Cómo agregar cross-entropy por target y comparar con un baseline. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## El denominador cuenta targets supervisados, no frases

Cada frase del corpus aporta siete targets, incluido EOS y excluido BOS como respuesta. Train contiene 308; dev y test, 98 cada uno. Promediamos todas sus contribuciones.

Como aquí las frases tienen igual longitud, promediar sus medias daría el mismo valor. En un corpus con longitudes diferentes no sería así. Hay que decidir si medimos por token o damos el mismo peso a cada documento, y mantener la decisión entre modelos.

No utilizamos padding en estos batches porque todas las entradas tienen siete posiciones. Tener PAD en el vocabulario no implica que haya posiciones padded en la loss. Si las hubiera, tendríamos que enmascararlas con una política explícita y ajustar el denominador.

### Tres formas de agregar que no responden a la misma pregunta

Imagina dos documentos: el primero tiene dos targets supervisados y el modelo asigna 0,5 a cada uno; el segundo tiene un target con probabilidad 0,125. Las NLL individuales son `ln 2`, `ln 2` y `ln 8`.

<div role="region" aria-label="Ejemplo de agregación de NLL y perplexity" tabindex="0" style="overflow-x:auto;max-width:100%">

| Cálculo | Resultado |
| --- | ---: |
| NLL media por token: `(ln 2 + ln 2 + ln 8) / 3` | 1,155245 |
| Perplexity por token: `exp(NLL media por token)` | 3,174802 |
| `exp(media de las dos NLL medias por documento)` | 4 |
| Media aritmética de las perplexities por documento: `(2 + 8) / 2` | 5 |

</div>

La primera perplexity da el mismo peso a cada target; la segunda da el mismo peso a cada documento antes de exponenciar. La tercera promedia valores ya exponenciados. No podemos intercambiarlas ni llamar a las tres «perplexity por token».

El [cálculo ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/language-models/aggregation-walkthrough.mjs) reproduce las tres operaciones y comprueba también el caso de documentos con igual número de targets. Es un ejemplo separado; no modifica ni reentrena el modelo de la serie.

## Perplexity es la exponencial de la NLL media

Calculamos **PPL = exp(NLL media)**. La seed 7 obtiene NLL test 1,407849 y perplexity aproximadamente 4,087155. Esto no significa que siempre dude entre cuatro palabras ni que falle cuatro veces por frase.

La [documentación de perplexity de Hugging Face](https://huggingface.co/docs/transformers/perplexity) explica su relación con el promedio de log-likelihood y la importancia de tokenización y contexto. No es una escala universal que permita comparar cualquier par de modelos.

Si cambiamos de palabras a subwords, modificamos cuántas predicciones componen una misma frase. Si una evaluación permite más contexto que otra, también cambia la información disponible. Una perplexity menor puede reflejar esas diferencias, además del modelo.

## Un baseline sin contexto ayuda a interpretar la mejora

Calculamos frecuencias de targets solo en train. Ese baseline **unigram** devuelve siempre la misma distribución, con independencia del prefijo. No se ajusta con dev o test y no usa smoothing; todos los targets evaluados de este corpus tienen frecuencia positiva en train.

En test obtiene NLL **2,673023** y perplexity **14,483693**. Los modelos causales obtienen:

<div role="region" aria-label="NLL y perplexity de las tres seeds" tabindex="0" style="max-width:100%;overflow-x:auto">

| Seed | NLL test | Perplexity test |
| --- | ---: | ---: |
| 7 | 1,407849 | 4,087155 |
| 19 | 1,222869 | 3,396918 |
| 31 | 1,425571 | 4,160231 |

</div>

<img src="/assets/interactive/language-models/test-nll.svg" alt="NLL de test de unigramas y las seeds 7, 19 y 31 sobre los mismos 98 targets. Los modelos causales asignan mayor probabilidad a las continuaciones observadas que el baseline sin contexto." width="360" height="300" loading="lazy" style="width:100%;height:auto" />

Es evidencia de mejor predicción en estas combinaciones de la gramática sintética. No demuestra comprensión general, calidad conversacional ni superioridad sobre modelos de otros corpus. No elegimos la seed 19 como ganadora para seguir afinando con el test.

## Bajar train loss no garantiza la misma mejora fuera de train

Las tres ejecuciones terminan con loss de train alrededor de 0,54–0,55, mientras sus NLL de test están entre 1,22 y 1,43. Hay una diferencia visible entre ajustar las combinaciones disponibles y predecir las reservadas.

Tampoco esperamos necesariamente accuracy de uno en train: algunas posiciones comparten prefijo y tienen continuaciones distintas. Una distribución que reparte masa entre varias opciones válidas puede fallar top-1 sin estar ignorando la tarea.

## Garantías y límites

Contamos targets y verificamos NLL, probabilidades y agregación de forma independiente. La evaluación tiene plantillas y prefijos compartidos entre splits. No equiparamos esta perplexity causal con una puntuación de masked LM obtenida mediante otro procedimiento.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: calcula una contribución y su promedio

En Teacher forcing, elige una posición, localiza la probabilidad de su target y calcula su logaritmo negativo. Compáralo con NLL. Después revisa en Evaluación cuántos targets componen el promedio de cada split.

Continúa con [familias de arquitecturas y objetivos](/posts/lm-encoder-decoder-masked-language-model) para separar qué cambia al completar un hueco o generar una salida condicionada por otra entrada.

## Código completo y pruebas

El [laboratorio language-models](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/language-models) contiene el [corpus y protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/language-models/protocol.json), el [modelo PyTorch](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/language-models/model.py), la [captura completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/language-models/results/observations.json) y los [cálculos del visor](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/language-models/analysis.mjs).

Desde el monorepo, con pnpm, Node 24.19 o posterior y Docker:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/language-models runtime:fetch
pnpm --filter @luisrc-examples/language-models test
pnpm --filter @luisrc-examples/language-models test:container
pnpm --filter @luisrc-examples/language-models verify
```

`verify` reentrena las tres seeds y compara la captura; no la reemplaza. El fetch requiere red, pero el experimento se ejecuta sin acceso a ella.

## Referencias

- [Hugging Face: perplexity de modelos de contexto limitado](https://huggingface.co/docs/transformers/perplexity).
