---
id: "LM-INSPECTION"
title: "Inspeccionar un language model pequeño sin exagerar lo que aprendió"
published: "2026-10-28T20:00:00Z"
locale: "es"
translationKey: "language-models-lm-inspection"
slug: "lm-inspeccionar-predicciones-corpus-sintetico"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LM-FAMILIES"]
description: "Cómo auditar las distribuciones guardadas y sus límites experimentales. Modelo entrenado, código verificado y visualizaciones interactivas."
author: "Luis Ramírez Calle"
series: "Modelos de lenguaje: de los tokens a las probabilidades"
tags: ["nlp", "language-models", "deep-learning", "transformers"]
---

El modelo reduce su loss de train y aprende a terminar una frase con EOS, pero casi descarta una continuación válida que no vio en esa combinación de entrenamiento. Ambos resultados pueden ser ciertos a la vez. Inspeccionar un modelo exige conservar los ejemplos que favorecen y los que cuestionan nuestra interpretación.

Vamos a recorrer el laboratorio completo: qué fijamos antes de entrenar, qué resultados guardamos y qué conclusiones permiten las probabilidades observadas.

## El corpus controla lo que podemos afirmar

Creamos 72 frases combinando seis sujetos, tres verbos y cuatro objetos. Dividimos por una regla fija sobre los índices de esos componentes: 44 train, 14 dev y 14 test. Las frases completas son únicas, pero comparten vocabulario, plantillas y prefijos.

No es una muestra natural de cómo escriben usuarios. Tampoco prueba adaptación a otro dominio o generalización a una gramática desconocida. Su ventaja es que podemos inspeccionar todas las combinaciones y relacionar una distribución con el contenido de train.

Fijamos corpus, tokenizer y protocolo antes de ejecutar el ajuste. Las tres seeds usan los mismos datos y se evalúan en el paso final previsto. No elegimos una ganadora para retocar la historia ni modificamos el split tras observar el resultado.

## Entrenamos pesos, no solo visualizamos atención inicializada

El modelo tiene embeddings de 16 componentes, posiciones aprendidas, un bloque pre-LayerNorm con dos heads, FFN de ancho 32 y cabeza de vocabulario independiente. Cuenta 3205 parámetros y produce 21 logits por posición.

Usamos **Adam**, learning rate 0,01, 300 actualizaciones full-batch y float64 en CPU. No hay dropout, pretraining, fine-tuning de un checkpoint externo ni entrenamiento conversacional. Las tres ejecuciones se distinguen por la inicialización 7, 19 o 31.

Cada captura conserva los pesos finales, las 301 losses desde el estado inicial y las predicciones completas de todas las frases. También guarda siete probes por seed y los controles de causalidad. No dependemos de una captura de pantalla para comprobar las cifras.

<img src="/assets/visuals/language-models/LM-INSPECTION.svg" alt="Cómo auditar las distribuciones guardadas y sus límites experimentales. El recorrido relaciona las entradas, las decisiones de cómputo y la interpretación de la salida del laboratorio." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Ordenar probabilidades no debe descartar la distribución original

La tabla del visor ordena los tokens por probabilidad y desempata por ID. La función ejecutada vive en `analysis.mjs`, junto al helper `softmax` explicado al principio de la serie:

```javascript
export function rankDistribution(vocabulary, logits) {
  if (vocabulary.length !== logits.length) throw Error('Vocabulario desalineado');
  return softmax(logits).map((probability, id) => ({id, token:vocabulary[id], logit:logits[id], probability}))
    .sort((a,b) => b.probability - a.probability || a.id - b.id);
}
```

Cada fila conserva ID, token, logit y probabilidad. Reordenar la presentación no cambia el vocabulario ni mueve la posición de un target en los logits archivados. El verificador contrasta la distribución de cada probe y la loss de cada posición supervisada.

La tabla completa evita confundir un top de cinco candidatos con todos los posibles. Su probabilidad restante no desaparece: las barras la agrupan como «resto», mientras los 21 valores siguen disponibles.

## El ejemplo de «los» muestra una dependencia del split

En la gramática, «el equipo revisa» admite «el informe», «la propuesta», «los resultados» y «los datos». Sin embargo, las dos combinaciones con «los» quedaron en dev y test para ese sujeto y verbo.

La seed 7 asigna después de ese prefijo aproximadamente 0,503 a «la», 0,494 a «el» y 0,00255 a «los». Es un error si interpretamos el modelo como representación completa de la gramática; es una pista sobre cómo ajustó las combinaciones disponibles.

El dato no identifica por sí solo qué peso o head causa la decisión. Una investigación causal exigiría nuevos contrastes. La inspección del corpus sí permite descartar una explicación incorrecta: «los» no era una continuación prohibida por nuestra gramática.

## Un final de frase probable no demuestra competencia general

Tras «el servicio publica la propuesta.», la seed 7 asigna aproximadamente 0,99938 a EOS. En el corpus, el punto seguido de final es una regularidad muy fuerte.

Eso demuestra que reproduce esa regularidad en la probe. No prueba que sepa cuándo terminar una conversación, que entienda el contenido ni que mantenga coherencia en un texto más largo. La tarea y la cobertura del entrenamiento siguen siendo pequeñas.

También importa que la tabla posicional admita 16 posiciones pero el train solo use siete. No hemos observado un buen comportamiento en todas las longitudes representables por la arquitectura.

## Las tres seeds muestran mejora frente al baseline y diferencias entre ellas

La loss final de train es aproximadamente 0,5470, 0,5491 y 0,5420. Las NLL de test son 1,407849, 1,222869 y 1,425571, frente a 2,673023 del baseline sin contexto.

<img src="/assets/interactive/language-models/loss.svg" alt="Trayectorias reales de cross-entropy de train de las seeds 7, 19 y 31 durante 300 actualizaciones. La bajada mide ajuste al corpus, sin certificar generalización o comprensión." width="360" height="300" loading="lazy" style="width:100%;height:auto" />

Las tres mejoran esa predicción de targets frente a unigramas, con el mismo tokenizer y los mismos targets evaluados. La diferencia entre seeds no es una estimación suficiente de incertidumbre sobre un corpus real: solo varía la inicialización sobre estos mismos datos.

La accuracy de train ronda 0,66. No la interpretamos automáticamente como un fallo de convergencia, porque hay prefijos con varias continuaciones observadas. Para estudiar ese punto conviene revisar la distribución completa y las frecuencias, además de su máximo.

## Reproducir incluye el entorno y los controles negativos

El runtime fija imagen por digest, Python 3.13.17, NumPy 2.5.4 y PyTorch 2.14.1+cpu. El contenedor usa un thread numérico, dos CPU, 2 GiB, red deshabilitada durante el experimento y fuentes de solo lectura.

El verificador comprueba siete hashes y reentrena los tres modelos. Compara pesos, losses, logits, probabilidades y métricas con tolerancias declaradas. No promete identidad en cualquier hardware o versión y no sustituye la captura por otra más favorable.

El control de futuro debe dar diferencia cero con máscara causal y una diferencia observable al abrirla. Ese segundo caso es un control negativo útil, no un modelo bidireccional correctamente entrenado.

## Garantías y límites

El visor reproduce predicciones guardadas. No ejecuta inferencia sobre texto libre ni sampling. No se han entrenado un masked LM o un encoder-decoder. La evidencia permite estudiar mecanismos y errores en este corpus; no permite extrapolar calidad comercial o conocimiento factual.

<iframe src="/assets/interactive/language-models/explorer.html" title="Inspeccionar distribuciones completas, teacher forcing, loss, métricas y visibilidad de atención" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: escribe una conclusión con su límite

Elige una probe y compara las tres seeds. Redacta primero qué observas con sus cifras y después qué afirmación más amplia no puedes deducir. Por ejemplo, una probabilidad alta de EOS tras un punto no basta para afirmar que el modelo sabe finalizar cualquier texto.

Para una siguiente iteración, fija una hipótesis y datos de evaluación nuevos antes de tocar el corpus. Conserva este resultado y sus fallos como punto de comparación.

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

- [Transformer original](https://arxiv.org/abs/1706.03762).
