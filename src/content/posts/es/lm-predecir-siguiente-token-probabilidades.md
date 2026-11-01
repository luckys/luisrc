---
id: "P108"
title: "Qué predice un modelo de lenguaje: probabilidades, no una única respuesta"
published: "2026-10-28T15:00:00Z"
locale: "es"
translationKey: "language-models-p108"
slug: "lm-predecir-siguiente-token-probabilidades"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P103", "P106"]
description: "Cómo interpretar una distribución condicionada sin confundirla con verdad. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

Después de «el equipo revisa», nuestro modelo asigna aproximadamente 0,503 a «la», 0,494 a «el» y solo 0,00255 a «los». Sin embargo, «el equipo revisa los datos» es una frase válida dentro del corpus que diseñamos. ¿Está aprendiendo una regla del español o una regularidad de los ejemplos que ha visto?

Un **language model** asigna probabilidades a secuencias de tokens. Entender qué significa esa distribución ayuda a interpretar sus respuestas sin confundir una continuación probable con una afirmación verdadera o una regla lingüística.

## Predecir el siguiente token significa repartir probabilidad

El modelo recibe un prefijo y devuelve una puntuación para cada token de su vocabulario. No devuelve únicamente una palabra ganadora. En nuestro laboratorio hay 21 tokens, incluidos los especiales, y cada posición de salida tiene 21 logits.

Escribimos **p(siguiente token | prefijo)** para expresar que la distribución depende de lo que ya está disponible. Tras «el» son plausibles varios nombres; después de «el equipo» aparecen verbos. La misma palabra puede recibir probabilidades distintas según su contexto.

El token más probable es una decisión posible sobre esa distribución, no la distribución completa. En la seed 31, después de «el equipo», «consulta», «publica» y «revisa» reciben probabilidades muy parecidas. Conservar solo el primero escondería esa ambigüedad.

## Softmax transforma logits en probabilidades normalizadas

Un **logit** es una puntuación real, sin obligación de estar entre cero y uno. Aplicamos **softmax**: exponenciamos cada puntuación y dividimos por la suma de todas las exponenciales. Restamos antes el máximo para evitar desbordamientos sin cambiar el resultado.

La función del visor se contrasta con las probabilidades archivadas de PyTorch:

```javascript
export function softmax(logits) {
  if (!logits.length || logits.some(x => !Number.isFinite(x))) {
    throw Error('Necesitamos logits finitos');
  }
  const maximum = Math.max(...logits);
  const weights = logits.map(x => Math.exp(x - maximum));
  const total = weights.reduce((sum, x) => sum + x, 0);
  return weights.map(x => x / total);
}
```

Las 21 probabilidades suman uno. Si mostramos las cinco mayores, su suma normalmente será menor. No renormalizamos ese top para hacerlo parecer una distribución completa: agrupamos la masa restante en una barra «resto» y conservamos todas las entradas en la tabla.

<img src="/assets/visuals/language-models/P108.svg" alt="Cómo interpretar una distribución condicionada sin confundirla con verdad. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

Con logits `[1000, 1000]`, ambas clases reciben 0,5. No hay que calcular directamente exponenciales enormes. Tampoco importa añadir la misma constante a todos los logits: el reparto relativo permanece igual.

## Una continuación puede ser válida sin ser la observada

Entrenamos con 72 frases sintéticas que combinan seis sujetos, tres verbos y cuatro objetos. Por ejemplo, «la ingeniera consulta los resultados». Una misma combinación de sujeto y verbo admite varios objetos dentro de esta gramática.

El entrenamiento usa 44 frases; dev y test contienen 14 cada uno. Las particiones separan combinaciones completas, pero comparten palabras, plantillas y muchos prefijos. El autor conoce la gramática y la ha creado para enseñar el mecanismo. No es una prueba de lenguaje natural ni de dominio desconocido.

En «el equipo revisa», las combinaciones con «los resultados» y «los datos» quedaron fuera de train. Las otras dos, con «el informe» y «la propuesta», sí aparecen. La distribución aprendida refleja ese sesgo: no podemos interpretar la baja probabilidad de «los» como si fuera una prohibición del español.

## Las probabilidades describen este modelo, no la verdad del mundo

Una probabilidad de token responde a una pregunta sobre la continuación bajo el modelo. No indica directamente que una afirmación sea verdadera, que una explicación sea correcta o que un documento externo respalde lo escrito.

Incluso dentro de nuestro pequeño corpus, una probabilidad baja puede corresponder a una continuación válida que el split dejó poco representada. El modelo también debe repartir masa entre tokens que casi nunca convienen en esa posición. Que una salida tenga forma de probabilidad no demuestra calibración.

Los tres modelos comparten arquitectura, datos y número de pasos, pero parten de inicializaciones distintas. Tras «la ingeniera consulta los», la seed 7 asigna aproximadamente 0,553 a «resultados» y 0,445 a «datos»; la seed 31 reparte alrededor de 0,503 y 0,496. No seleccionamos una de ellas como respuesta universal.

<img src="/assets/interactive/language-models/probabilities.svg" alt="Distribución guardada de la seed 7 tras la ingeniera consulta los: resultados y datos concentran la mayor parte de la probabilidad. Se conserva la masa restante de los 21 tokens." width="360" height="390" loading="lazy" style="width:100%;height:auto" />

## Un modelo pequeño permite inspeccionar la cadena completa

Usamos un Transformer causal entrenado desde cero, con 3205 parámetros. No llamamos a una API ni consultamos un checkpoint preentrenado. Los pesos, logits y probabilidades se guardaron junto al protocolo y sus hashes.

Para estudiar atención y sus componentes puedes volver a [queries, keys y values](/posts/attention-qkv-consultas-claves-valores). Para las decisiones sobre dividir texto, a [tokenización](/posts/tokenizacion-texto-palabras-identificadores-negacion). Aquí añadimos un objetivo de aprendizaje y una distribución sobre el siguiente token.

El visor muestra resultados guardados, no inferencia libre. Cambiar de prefijo o seed selecciona una ejecución archivada. Así podemos revisar las mismas cifras sin convertir el artículo en una dependencia de un servicio externo.

## Garantías y límites

Comprobamos normalización, logits, loss y controles de causalidad. No demostramos comprensión del español, conocimiento factual ni rendimiento de un LLM comercial. La escala pequeña facilita inspeccionar el cálculo; también limita radicalmente las conclusiones.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: mira lo que desaparece al guardar solo top-1

Selecciona «el equipo» y compara las tres seeds. Anota las probabilidades de los tres verbos y después qué palabra quedaría si guardaras únicamente la mayor. La decisión discreta puede cambiar aunque las distribuciones sean muy parecidas.

Continúa con [tokenizer, embeddings y parámetros](/posts/lm-tokenizer-embeddings-parametros) para ver cómo el texto se convierte en las entradas y salidas numéricas de este modelo.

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

- [Transformer: Attention Is All You Need](https://arxiv.org/abs/1706.03762).
