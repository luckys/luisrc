---
id: "NER-TRAINING"
title: "Entrenar un detector NER: bajar la loss no garantiza reconocer entidades"
published: "2026-10-28T11:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-training"
slug: "ner-entrenar-token-classifier-loss-generalizacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["NER-RULES"]
description: "Cómo aprender pesos BIO y separar convergencia de generalización. Código probado, diagramas y predicciones guardadas."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

El primer entrenamiento redujo su loss de aproximadamente 1,60 a 0,76 y no reconoció ninguna entidad. Las tres seeds devolvían O en todos los tokens, incluso en las frases usadas para ajustar pesos. El optimizador avanzaba, pero todavía no producía las decisiones que necesitábamos.

Entrenar un detector **NER** requiere comprobar algo más que una curva descendente. Seguiremos cómo aprende el clasificador, cómo convierte sus puntuaciones en BIO y por qué acertar todo train sigue sin demostrar generalización.

## Un token classifier aprende una clase por posición

Usamos las cinco clases del [artículo de BIO](/posts/ner-bio-tags-tokens-reconstruir-entidades): O, B-PER, I-PER, B-ORG e I-ORG. Para cada token construimos **features**: palabra lowercase, vecinos anterior y posterior, prefijos, sufijos e indicadores de forma.

Los indicadores distinguen si comienza con mayúscula, si todo el token son mayúsculas, si contiene solo números y si ocupa la primera posición. Son señales imperfectas: «Mañana» al inicio de una frase comparte propiedades con un nombre sin ser una persona.

Esta función se ejecuta en `model.mjs`:

```javascript
export function featuresAt(tokens,i){
 const word=tokens[i].text,lower=word.toLocaleLowerCase('es');
 return ['bias','w='+lower,'prev='+(tokens[i-1]?.text.toLocaleLowerCase('es')??'<START>'),'next='+(tokens[i+1]?.text.toLocaleLowerCase('es')??'<END>'),
 'upper='+(/^\p{Lu}/u.test(word)),'allcaps='+(/^\p{Lu}+$/u.test(word)),'number='+(/^\p{N}+$/u.test(word)),'first='+(i===0),
 ...[1,2,3].flatMap(n=>['suffix'+n+'='+Array.from(lower).slice(-n).join(''),'prefix'+n+'='+Array.from(lower).slice(0,n).join('')])];
}
```

`prev=alba` y `w=alba` son features distintas, con pesos distintos. Incluimos un bias. El vocabulario se aprende solo con train; las features desconocidas en inferencia se omiten, sin crear parámetros nuevos ni consultar etiquetas externas.

## De features activas a softmax y cross-entropy

Para cada clase sumamos los pesos de las features presentes: **z(c) = suma de w(feature, c)**. Pasamos esos logits por **softmax**: exponenciamos cada uno y dividimos entre la suma de exponenciales. Restar antes el máximo evita desbordamientos numéricos sin cambiar las probabilidades.

La **cross-entropy** penaliza el negativo del logaritmo de la probabilidad asignada a la clase correcta. Si un token es B-PER y recibe poca probabilidad, su contribución será grande. Promediamos sobre los 138 tokens de train.

El gradiente de un peso activo usa `p(c) - 1[c = clase correcta]`. Con **full-batch gradient descent**, acumulamos esas diferencias para todos los tokens, dividimos entre 138 y actualizamos una vez por época. Aquí una época equivale a un paso de actualización.

Una prueba contrasta una actualización con diferencias finitas de una implementación independiente de la loss. Ayuda a distinguir un gradiente mal calculado de un ajuste que necesita más pasos. No certifica que las features basten para cualquier corpus.

<img src="/assets/visuals/entity-recognition/NER-TRAINING.svg" alt="Cómo aprender pesos BIO y separar convergencia de generalización. El diagrama sigue las entradas, las decisiones y la salida del mecanismo explicado en el artículo." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## BIO válido no implica una entidad correcta

Escoger cada clase de forma independiente puede producir I-PER después de O. Nuestro decodificador utiliza **Viterbi** para elegir el camino legal con mayor suma de logits. Prohíbe comenzar con I y continuar una entidad de tipo incompatible.

Las transiciones permitidas cuestan cero; las prohibidas, menos infinito. No aprendemos pesos de transición y no entrenamos un **CRF**. La loss sigue siendo cross-entropy por token.

Para comparar caminos, sumar logits equivale aquí a sumar log-probabilidades: el término de normalización de cada posición es común a todas las secuencias. La restricción asegura formato BIO, pero el tipo y los límites pueden seguir equivocados.

## La primera captura necesitaba más optimización

Fijamos 80 pasos, learning rate 0,05 y seeds 7, 19 y 31. Todas acabaron devolviendo O, con F1 exacto cero en train, dev y test. El acierto por token de test, **49/67 = 73,13 %**, ocultaba que no se extraía nada.

Después fijamos otro protocolo, antes de ejecutarlo, con 800 y 1600 pasos. Mantuvimos datos, features, learning rate e inicialización de cada seed. Mostramos las seis ejecuciones sin escoger una ganadora ni cambiar etiquetas para mejorar cifras.

La primera captura queda en `results/training.json`; el contraste adicional, en `results/convergence.json`. Ya habíamos inspeccionado test. Sus cifras posteriores son descriptivas sobre fixtures conocidas, nunca una evaluación intacta o ciega.

<img src="/assets/interactive/entity-recognition/loss.svg" alt="Loss de train de la seed 7 al aumentar de cero a 1600 pasos. La curva mide el objetivo de optimización, no la calidad de las entidades en documentos nuevos." width="360" height="290" loading="lazy" style="width:100%;height:auto" />

## Aprender train y generalizar son resultados distintos

A 800 pasos, las tres seeds reconocen las 24 entidades de train sin errores. Su loss ronda 0,203. A 1600 baja hasta aproximadamente 0,098, pero las predicciones de dev y test no cambian respecto a 800.

Las seis ejecuciones obtienen F1 **0,235294** en dev y **0,190476** en test. En test hay dos entidades exactas correctas, diez propuestas incorrectas y siete entidades sin recuperar. La loss adicionalmente menor no añade aciertos exactos fuera de train en este contraste.

<img src="/assets/interactive/entity-recognition/f1.svg" alt="F1 exacto de la seed 7 en 80, 800 y 1600 pasos: train pasa de cero a uno, dev llega a 0,235294 y test a 0,190476, sin mejora entre los últimos dos puntos." width="360" height="300" loading="lazy" style="width:100%;height:auto" />

El patrón muestra que el modelo ajusta bien una colección pequeña y generaliza mal a estas otras frases. No demuestra que más pasos sean siempre perjudiciales: aquí dejan de cambiar esas decisiones. Tampoco identifica qué feature causa cada fallo; haría falta un contraste específico.

## Qué incluiría el siguiente experimento

Una siguiente prueba podría estudiar la cobertura de contextos y entidades o contrastar las features léxicas con otras representaciones. La hipótesis debería fijarse antes de modificar datos y conservar tanto los ejemplos que mejora como los que empeora.

Agregar exactamente los nombres de test al train aumentaría familiaridad, pero no respondería a la pregunta de generalización que planteamos. Para estimarla mejor necesitamos más datos y un conjunto nuevo, separado antes de seguir tomando decisiones.

## Garantías y límites

Entrenamos un clasificador lineal con 646 features y 3230 pesos. Las seeds son inicializaciones, no datasets independientes. No hay pretraining, Transformer, GPU ni benchmark de velocidad. Un F1 perfecto sobre 16 frases de train no permite recomendarlo para producción.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar anotaciones, predicciones guardadas, métricas, errores y alineación de subwords" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: mira los spans cuando baja la loss

Compara 800 y 1600 pasos con la misma seed. La loss baja y los spans de test permanecen iguales. Repite con las demás seeds para separar lo que coincide de lo que cambia numéricamente. El verificador reentrena las nueve ejecuciones y compara pesos, losses, logits y métricas.

Continúa con [contexto y alineación en Transformers](/posts/ner-transformers-subwords-alinear-etiquetas), antes de pasar a la evaluación y a los errores concretos.

## Código completo y pruebas

El [laboratorio compartido](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/entity-recognition) contiene el [corpus](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/corpus.json), el [modelo y las métricas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/model.mjs), los [diagnósticos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/diagnostics.mjs) y las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/tests/diagnostics.test.mjs).

La [primera captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/training.json) conserva el fracaso inicial. El [contraste de convergencia](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/convergence.json) guarda pesos, losses, predicciones y confusiones de las otras seis ejecuciones.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/entity-recognition test
pnpm --filter @luisrc-examples/entity-recognition verify
```

El verificador comprueba hashes y reentrena las nueve ejecuciones. No reemplaza las capturas para obtener resultados más favorables.

## Referencias

- [spaCy: EntityRecognizer y exactitud de entidades completas](https://spacy.io/api/entityrecognizer).
