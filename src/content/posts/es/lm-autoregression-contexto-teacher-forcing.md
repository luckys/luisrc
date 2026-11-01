---
id: "LM-CONTEXT"
title: "Autoregression y teacher forcing: aprender sin mirar el token futuro"
published: "2026-10-28T17:00:00Z"
locale: "es"
translationKey: "language-models-lm-context"
slug: "lm-autoregression-contexto-teacher-forcing"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LM-TOKENS"]
description: "Cómo desplazar targets y conservar causalidad al entrenar posiciones en paralelo. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

El batch contiene la frase completa y, aun así, la posición que predice «revisa» no debe verla por adelantado. Si puede consultar ese token, aprenderá a recuperar una respuesta presente en la entrada y la loss dejará de medir la tarea que nos interesa.

La **autoregression** define cómo predecimos una secuencia a partir de sus prefijos. El desplazamiento de targets y la máscara causal son las dos piezas que permiten entrenar esa tarea con varias posiciones a la vez.

## Una secuencia se descompone en predicciones condicionadas

Un modelo causal asigna probabilidad a cada token usando los anteriores. La probabilidad de una secuencia se obtiene multiplicando esos términos condicionales, incluido el final si forma parte del contrato.

En «el equipo revisa el informe», una posición aprende qué puede venir tras BOS, otra después de BOS y «el», y así sucesivamente. No son preguntas independientes: al cambiar el prefijo puede cambiar la distribución.

La **context window** limita qué tokens están disponibles. Nuestro modelo admite hasta 16 posiciones y no implementa una memoria externa de textos anteriores. Eso no equivale a decir que todos los modelos tengan la misma ventana o pierdan contexto de la misma manera.

## Teacher forcing usa el prefijo de referencia durante el aprendizaje

En entrenamiento conocemos la frase. Podemos preparar dos secuencias desplazadas una posición. Para un ejemplo simplificado, la entrada es `BOS el equipo revisa .` y los targets `el equipo revisa . EOS`.

La posición que recibe «equipo» debe predecir «revisa». El target no se añade a ese prefijo, aunque sí aparezca más adelante en el tensor de entrada. Ahí entra la máscara causal.

Esta función del laboratorio trabaja con los IDs especiales definidos en el [artículo de tokenización](/posts/lm-tokenizer-embeddings-parametros):

```javascript
export function teacherForce(ids) {
  if(ids.length<2 || ids[0]!==1 || ids.at(-1)!==2 || ids.some(id=>!Number.isInteger(id)||id<0))throw Error('Secuencia BOS..EOS inválida');
  return {input:ids.slice(0,-1),target:ids.slice(1)};
}
```

En **teacher forcing** usamos los tokens de referencia como contexto, no las predicciones anteriores del modelo. Esto facilita calcular la loss de todas las posiciones. En generación, la siguiente llamada puede usar el token que hayamos elegido de la distribución, incluso si no coincide con la continuación observada en entrenamiento.

Por eso evaluar NLL con teacher forcing y evaluar una secuencia generada son procedimientos distintos. Una buena puntuación del primero no garantiza que cualquier estrategia de generación produzca un texto útil.

## La máscara bloquea caminos hacia tokens futuros

Para self-attention causal permitimos que una query consulte su posición y las anteriores. Bloqueamos keys posteriores antes del softmax de atención. El texto completo puede estar en memoria sin quedar accesible desde cada posición.

En el modelo manual calculamos scores, rellenamos con menos infinito las posiciones futuras y aplicamos softmax. Con una máscara correcta, esas posiciones reciben peso cero. La implementación no depende de que el modelo aprenda a ignorar el futuro por su cuenta.

<img src="/assets/visuals/language-models/LM-CONTEXT.svg" alt="Cómo desplazar targets y conservar causalidad al entrenar posiciones en paralelo. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

La matriz triangular del visor representa permisos. No muestra los pesos aprendidos de atención, que pueden distribuirse de muchas maneras entre posiciones permitidas. Confundir ambas matrices haría parecer que todas las posiciones visibles reciben el mismo peso.

## Entrenar posiciones en paralelo no elimina la dependencia al generar

El batch de train tiene 44 frases, con siete targets cada una: 308 predicciones supervisadas por paso. PyTorch calcula las posiciones con operaciones matriciales; la máscara conserva qué prefijo corresponde a cada una.

Al generar una continuación nueva, todavía no conocemos sus tokens. Hay que obtener una distribución, elegir un token y ampliar el prefijo antes de repetir. Técnicas como una KV cache pueden evitar recomputar parte del trabajo, pero este laboratorio no las implementa ni mide.

Tampoco implementamos aquí temperature o sampling. El visor presenta distribuciones guardadas. Las decisiones de generación y sus efectos pertenecen al siguiente bloque del roadmap, no a una funcionalidad que ya podamos atribuir a este demo.

## Un control de sufijo comprueba la causalidad observada

Comparamos las entradas «BOS el equipo revisa el informe .» y «BOS el equipo revisa los datos .». Sus cuatro primeras posiciones son idénticas. Con máscara causal, los logits de esas cuatro posiciones deben permanecer iguales aunque cambie el sufijo.

Las tres seeds producen diferencia máxima cero en ese control. Al quitar la máscara con los mismos pesos, las diferencias son aproximadamente 3,1103, 1,3087 y 2,6765. El sufijo puede entonces influir sobre el prefijo.

Quitar la máscara no convierte el modelo en un **masked LM** entrenado. Solo cambia su acceso a información durante este control. Sus pesos se optimizaron con la tarea causal y no se han ajustado para completar huecos bidireccionalmente.

El test es un control concreto de implementación, no una prueba exhaustiva de todos los posibles errores del pipeline. Lo acompañamos con revisión del shift, las máscaras, la loss y la reconstrucción de los datos.

## Qué pasa al agotar el contexto

Nuestro forward rechaza más de 16 tokens de entrada. No implementamos ventana deslizante ni reinicio de posiciones. Además, el entrenamiento solo usó siete posiciones; no podemos deducir calidad para las restantes por el mero tamaño de la tabla.

En otros modelos, truncar o desplazar una ventana cambia las condiciones de cada predicción. Para medir una secuencia larga habría que documentar qué prefijo se usa y evitar contar unos targets más veces que otros.

## Garantías y límites

La tarea es causal, con teacher forcing y targets desplazados. Verificamos un control de futuro y límites explícitos de contexto. No hay generación libre, KV cache, atención sobre documentos externos ni promesa de coherencia en textos largos.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: separa token de entrada y target

En Teacher forcing, selecciona un documento y recorre sus siete posiciones. Anota el último token del prefijo visible y el target: deben estar desplazados. En la última posición, el prefijo termina en punto y el target es EOS.

Después consulta el control de futuro en Evaluación. Continúa con [cross-entropy y perplexity](/posts/lm-next-token-loss-perplexity-evaluacion) para ver cómo esas predicciones se convierten en una métrica.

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

- [Transformer original: máscara causal del decoder](https://arxiv.org/abs/1706.03762).
