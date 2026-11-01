---
id: "LM-FAMILIES"
title: "Encoder, decoder y masked LM: separar arquitectura y objetivo"
published: "2026-10-28T19:00:00Z"
locale: "es"
translationKey: "language-models-lm-families"
slug: "lm-encoder-decoder-masked-language-model"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LM-LOSS"]
description: "Cómo distinguir familias por visibilidad, fuente y objetivo supervisado. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

Quitar la máscara causal cambia los logits de las primeras posiciones cuando modificamos el final de la frase. Eso demuestra que ahora pueden recibir información del futuro. No demuestra que hayamos convertido el modelo en BERT ni que sepa completar huecos correctamente.

Para distinguir **encoder**, **decoder-only** y **encoder-decoder** conviene separar dos preguntas: qué información puede consultar una posición y con qué objetivo se ajustaron los pesos.

## Arquitectura y objetivo de aprendizaje son decisiones distintas

Una arquitectura define módulos y conexiones. Un objetivo define qué predicciones se supervisan y qué error se minimiza. Pueden estar relacionados sin ser intercambiables.

Nuestro modelo tiene self-attention causal, una FFN y una cabeza de vocabulario. Sus pesos se ajustaron para predecir el siguiente token. Abrir su máscara cambia el cómputo, pero no rehace el entrenamiento con un objetivo nuevo.

Tampoco todos los modelos de lenguaje son Transformers. Podemos modelar secuencias con otras arquitecturas. En esta serie usamos un Transformer pequeño para enlazar [atención](/posts/attention-qkv-consultas-claves-valores) con un modelo realmente entrenado, sin convertir su diseño en la única definición de language model.

## Un encoder puede construir representaciones bidireccionales

En un encoder bidireccional, una posición puede atender a tokens anteriores y posteriores de la misma entrada, salvo restricciones como padding. Esa representación sirve para tareas que disponen del texto completo.

**Masked language modeling** oculta o corrompe parte de la entrada y supervisa la recuperación de tokens seleccionados. El contexto disponible puede estar a ambos lados del hueco. **BERT** es un ejemplo de pretraining bidireccional descrito en su [artículo original](https://arxiv.org/abs/1810.04805).

Completar «el equipo [MASK] el informe» no es la misma pregunta que predecir qué viene después de «el equipo». En el primer caso, «el informe» también puede ayudar. En el segundo todavía no forma parte del prefijo visible.

La pérdida de masked LM se aplica a las posiciones seleccionadas según su política, no necesariamente a todos los tokens. No obtenemos directamente la misma factorización causal ni la misma evaluación de perplexity por llamar a ambas cantidades cross-entropy.

## Un decoder-only causal predice continuaciones

En la familia decoder-only que estudiamos, la self-attention bloquea posiciones futuras. Se aprende a asignar probabilidad al siguiente token y se puede extender un prefijo de forma autoregresiva.

Nuestro modelo no tiene un encoder aparte ni cross-attention. El contenido condicionante debe estar en su entrada disponible. No posee por diseño una conexión a una base documental o a una herramienta externa.

Predecir continuaciones no basta para que el modelo siga instrucciones como un asistente. El comportamiento conversacional depende de datos, objetivos y otras etapas de ajuste. El laboratorio no las implementa.

## Un encoder-decoder separa fuente y salida

Un encoder transforma la fuente en representaciones. El decoder genera una salida, con self-attention causal sobre los tokens de salida disponibles y **cross-attention** hacia la fuente.

La fuente puede estar completa mientras la salida continúa generándose. La posición cero de salida puede consultar el último token de la fuente sin que eso sea fuga de un target futuro: son dos secuencias con papeles distintos.

La arquitectura encoder-decoder aparece en [Attention Is All You Need](https://arxiv.org/abs/1706.03762). **T5** estudia tareas en formato text-to-text y objetivos de pretraining dentro de ese enfoque; puedes consultar su [artículo](https://jmlr.org/papers/v21/20-074.html). No hemos entrenado esos modelos ni reproducido sus resultados.

<img src="/assets/visuals/language-models/LM-FAMILIES.svg" alt="Cómo distinguir familias por visibilidad, fuente y objetivo supervisado. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Una matriz de visibilidad aclara qué significa «puede ver»

El visor representa tres esquemas sin padding. En causal, una query solo permite keys hasta su propia posición. En encoder, permite toda la entrada. En cross-attention, las queries de salida permiten todas las posiciones de fuente.

El helper conceptual usado para dibujar esas matrices es:

```javascript
export function visible(kind, query, key) {
  if (![query,key].every(x => Number.isInteger(x) && x >= 0)) throw Error('Posición inválida');
  if (kind === 'causal') return key <= query;
  if (kind === 'encoder' || kind === 'cross') return true;
  throw Error('Tipo de atención desconocido');
}
```

`true` significa permitido, no que el modelo vaya a asignar un peso alto. Tampoco implica que todas las posiciones tengan el mismo peso. Las máscaras describen restricciones; los scores y la normalización determinan los pesos concretos.

En cross-attention los índices de query y key pertenecen a secuencias distintas. Compararlos como `key <= query` bloquearía fuente por un criterio que no corresponde al decoder de este ejemplo. La causalidad de la salida se conserva en su propia self-attention.

## El control sin máscara tiene un alcance limitado

En las tres ejecuciones causales, cambiar el sufijo manteniendo cuatro posiciones iniciales idénticas no altera los logits de ese prefijo. Sin máscara sí cambia: observamos diferencias máximas de 3,1103, 1,3087 y 2,6765.

El control confirma que abrir la visibilidad permite dependencia del sufijo. No evalúa la calidad de completar huecos y no añade un token MASK entrenado al vocabulario. Presentarlo como un experimento de masked LM sería atribuirle otro objetivo al mismo ajuste causal.

Para compararlo de verdad con un encoder masked LM tendríamos que fijar corrupción, labels supervisadas, datos, presupuesto y evaluación adecuados. Para un encoder-decoder también necesitaríamos pares fuente-salida y una tarea concreta.

## Elegir familia exige mirar la entrada disponible y el resultado esperado

Clasificar o extraer información de un texto completo suele aprovechar representaciones bidireccionales. Continuar un prefijo encaja con una factorización causal. Transformar una fuente en otra secuencia puede expresarse con encoder-decoder.

Son relaciones entre mecanismos y tareas, no una clasificación absoluta de qué familia puede resolver cada problema. Un diseño puede adaptarse a más de un uso y requiere mediciones sobre la tarea real antes de decidir coste o calidad.

## Garantías y límites

Solo entrenamos un modelo causal decoder-style. Las matrices encoder y cross son ilustraciones verificadas de permisos, no salidas aprendidas. No atribuimos resultados de calidad, velocidad o consumo a modelos que no ejecutamos.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: sigue dos sistemas de coordenadas

En Visibilidad selecciona Cross-attention. Observa cuatro queries de salida y seis keys de fuente. Explica por qué consultar key cinco desde query cero no rompe la causalidad de la salida.

Después vuelve a Causal y repite la comparación dentro de una misma secuencia. Continúa con [la inspección del laboratorio](/posts/lm-inspeccionar-predicciones-corpus-sintetico) para revisar resultados y límites del modelo realmente entrenado.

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

- [BERT](https://arxiv.org/abs/1810.04805).
- [Transformer original](https://arxiv.org/abs/1706.03762).
- [T5: text-to-text](https://jmlr.org/papers/v21/20-074.html).
