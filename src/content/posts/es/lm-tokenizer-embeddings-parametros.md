---
id: "LM-TOKENS"
title: "Tokenizer, embeddings y parámetros: el contrato de entrada de un language model"
published: "2026-10-28T16:00:00Z"
locale: "es"
translationKey: "language-models-lm-tokens"
slug: "lm-tokenizer-embeddings-parametros"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P108"]
description: "Cómo conservar IDs y distinguir parámetros de activaciones. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

«El equipo» y «el equipo» parecen casi la misma entrada para una persona. Para nuestro tokenizer, la primera contiene una palabra desconocida y la segunda no. Antes de hablar de cuánto sabe el modelo, necesitamos saber qué texto puede representar y con qué IDs.

El **tokenizer**, el vocabulario y los pesos forman un contrato. Cambiar sus correspondencias puede hacer que el modelo interprete un token como otro, aunque todas las dimensiones de las matrices sigan encajando.

## Nuestro tokenizer conserva diferencias que otros podrían normalizar

Agrupamos letras Unicode, marcas combinantes y números. Cada símbolo restante que no sea whitespace se emite individualmente. No convertimos a lowercase ni quitamos tildes.

Es un tokenizer de palabras y símbolos, no **BPE** ni **WordPiece**. Esas técnicas se explicaron en [BPE y merges](/posts/bpe-subwords-aprender-merges-tokenizacion) y [WordPiece greedy](/posts/wordpiece-greedy-vocabulario-unk-diferencias-bpe). Aquí elegimos una regla pequeña que permite inspeccionar todos los tokens del corpus.

Aprendemos el vocabulario solo con train, ordenamos sus tokens por puntos de código y anteponemos cuatro especiales. La correspondencia completa tiene 21 entradas y se guarda en `tokenized.json`. No reconstruimos un orden distinto al cargar el modelo.

## Los IDs son direcciones, no cantidades lingüísticas

En este contrato, PAD es 0, BOS es 1, EOS es 2 y UNK es 3. Un ID mayor no representa una palabra más importante o parecida a otra. Identifica una fila de la tabla de embeddings y una posición en la salida del modelo.

La función que prepara un prefijo vive en `tokenizer.mjs`, junto a `tokenize`:

```javascript
export function encodePrefix(text,vocabulary) {
  const ids=new Map(vocabulary.map((token,i)=>[token,i]));
  return [1,...tokenize(text).map(token=>ids.get(token)??3)];
}
```

`encodePrefix` añade BOS y omite EOS porque vamos a preguntar qué puede venir después. `encode`, utilizada para preparar frases completas de entrenamiento, añade también EOS. Mezclar esas dos entradas cambiaría la pregunta: después del final de frase no estamos evaluando la misma posición que después de su última palabra.

## UNK pierde información en lugar de inventar una representación

Si una palabra no aparece en el vocabulario, se transforma en **UNK**. Como todo el corpus está en minúsculas, «El» se convierte en desconocida y «el» conserva su ID.

Dos nombres nuevos pueden terminar con el mismo ID UNK. El modelo pierde la posibilidad de distinguirlos por su identidad textual. Esta solución mantiene las dimensiones, pero no demuestra que sepa procesar nombres nuevos.

La tabla de embeddings de UNK tampoco ha recibido ejemplos de entrada UNK en nuestro train. Que exista una fila para ese token no significa que haya aprendido un comportamiento útil para él. El laboratorio no evalúa robustez a vocabulario desconocido.

## Un embedding convierte un ID en un vector aprendido

Cada token selecciona una fila de 16 números. Sumamos otro vector aprendido que depende de su posición. Esa suma entra en el bloque de atención y las capas siguientes.

Los embeddings son parámetros: se ajustan durante el entrenamiento. Las activaciones resultantes dependen además de la entrada y cambian entre frases. Confundir ambos conceptos lleva a pensar que cada vector contextual se guarda como una ficha permanente del token.

La salida final tiene otro contrato: una cabeza affine proyecta cada vector de 16 componentes a 21 logits. Su columna de salida y la fila del embedding se relacionan mediante el mismo vocabulario, pero aquí sus pesos son independientes, **untied**.

<img src="/assets/visuals/language-models/LM-TOKENS.svg" alt="Cómo conservar IDs y distinguir parámetros de activaciones. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Podemos contar los parámetros por su función

<div role="region" aria-label="Parámetros del modelo por componente" tabindex="0" style="max-width:100%;overflow-x:auto">

| Componente | Parámetros |
| --- | ---: |
| Token embeddings: 21 × 16 | 336 |
| Position embeddings: 16 × 16 | 256 |
| Proyección QKV, con bias | 816 |
| Proyección de salida de atención | 272 |
| Tres LayerNorm | 96 |
| FFN: 16 → 32 → 16, con bias | 1072 |
| Cabeza: 16 → 21, con bias | 357 |
| Total | **3205** |

</div>

Las tres ejecuciones tienen ese mismo número. Sus valores cambian con la seed y el aprendizaje. Las pruebas cuentan los elementos de los módulos reales, además de contrastar dimensiones de logits.

En float64, los pesos contienen 25 640 bytes numéricos. No es el consumo de memoria total: faltan estados del optimizador, gradientes, activaciones, estructuras del framework y otros recursos. Tampoco permite deducir velocidad de inferencia.

## Capacidad de posiciones no equivale a experiencia con contextos largos

La tabla posicional admite 16 posiciones, incluyendo los tokens especiales que entren en la entrada. El forward rechaza secuencias vacías o de más de 16 IDs; no trunca silenciosamente.

Sin embargo, nuestras frases solo producen siete posiciones de entrada durante el entrenamiento. Las posiciones posteriores no han recibido ese aprendizaje. Que la matriz permita indexarlas no demuestra que el modelo funcione bien con contextos de 16 tokens.

Este límite ayuda a separar arquitectura, entrenamiento y evaluación. Los tres deben quedar identificados antes de comparar modelos con tamaños de contexto diferentes.

## Garantías y límites

Guardamos tokenizer, vocabulario y pesos con versiones verificables. No afirmamos cobertura general del español ni equivalencia con el tokenizer de un checkpoint externo. El orden de IDs y los especiales forman parte del artefacto que hay que conservar.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: sigue un token hasta la salida

Busca EOS en la tabla de probabilidades y comprueba su ID. Después selecciona el prefijo «el servicio publica la propuesta.»: la probabilidad alta de EOS corresponde a terminar la frase, no a emitir una palabra que falta en el texto visible.

Continúa con [contexto, causalidad y teacher forcing](/posts/lm-autoregression-contexto-teacher-forcing) para entender qué información puede consultar cada posición.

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

- [PyTorch: Embedding](https://docs.pytorch.org/docs/stable/generated/torch.nn.Embedding.html).
