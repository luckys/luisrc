---
id: "NER-TRANSFORMERS"
title: "NER con Transformers: el contexto ayuda, la alineación sigue importando"
published: "2026-10-28T12:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-transformers"
slug: "ner-transformers-subwords-alinear-etiquetas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["NER-TRAINING"]
description: "Qué cambia con contexto y cómo alinear subwords. Código probado, diagramas y predicciones guardadas."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

«Prisma Tech» aparece completo en la salida del modelo, pero etiquetado como persona. El problema no está en los offsets: el clasificador ha elegido el tipo equivocado. Cambiar de arquitectura puede añadir señales contextuales, pero no evita revisar la anotación y la reconstrucción de entidades.

Un **Transformer** para **NER** cambia la representación de entrada al clasificador. Conviene entender qué aporta y cómo se alinean sus piezas antes de interpretar la salida de una librería como spans fiables.

## El modelo lineal sí utiliza contexto local

Nuestro [clasificador entrenado](/posts/ner-entrenar-token-classifier-loss-generalizacion) observa la palabra actual y sus vecinos inmediatos. La limitación está en cómo representa esa información: suma pesos de features discretas que diseñamos a mano.

`w=alba` aporta el mismo vector de pesos cada vez. Otras features pueden compensarlo, pero no construimos una representación contextual profunda ni analizamos todo el documento. Tampoco modelamos automáticamente todas las interacciones entre señales.

Un gazetteer busca entradas conocidas y devuelve su tipo guardado. El modelo lineal puede proponer nombres ausentes del catálogo usando señales compartidas, aunque nuestro experimento muestra que también introduce límites y tipos incorrectos.

## Un encoder contextual cambia la representación de cada token

Las capas de **self-attention** de un encoder Transformer combinan información de distintas posiciones. La representación de una pieza puede cambiar según el texto que la rodea. Sobre ella añadimos una cabeza que produce logits de clases NER.

**BERT** aprende representaciones bidireccionales mediante pretraining y puede adaptarse a tareas supervisadas. Su [artículo original](https://arxiv.org/abs/1810.04805) describe esa separación. Nuestro clasificador, ajustado desde cero con 16 frases, no dispone de esa etapa previa.

No implica que un Transformer acierte cualquier mención ni que cualquier checkpoint sirva igual para español. Importan sus datos, tokenizer, clases y ajuste. No hemos entrenado un Transformer NER en este laboratorio: esta comparación describe mecanismos, no resultados experimentales entre arquitecturas.

<img src="/assets/visuals/entity-recognition/NER-TRANSFORMERS.svg" alt="Qué cambia con contexto y cómo alinear subwords. El diagrama sigue las entradas, las decisiones y la salida del mecanismo explicado en el artículo." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Las palabras anotadas pueden convertirse en varias subwords

Dos palabras de un nombre pueden tener las etiquetas B-PER e I-PER. El tokenizer del checkpoint puede dividirlas en más piezas y añadir tokens especiales. La longitud de entrada ya no coincide con la lista de labels original.

Necesitamos relacionar cada pieza con su palabra. Un fixture de **word IDs** es `[null, 0, 0, 1, 2, 2, null]`: null representa posiciones especiales y los índices repetidos, piezas de la misma palabra.

Es un array escrito para probar el contrato. No es la segmentación real de un nombre por BERT ni una salida descargada de un tokenizer. No le atribuimos vocabulario ni comportamiento de un checkpoint concreto.

## Supervisar solo la primera pieza es una política posible

Asignamos la etiqueta de palabra a su primera subword e ignoramos continuaciones y especiales. El helper del laboratorio recibe word IDs y clases numéricas. `-100` identifica las posiciones ignoradas bajo la convención de loss elegida.

```javascript
export function alignFirstSubwords(wordIds, wordLabels) {
  let previous = null;
  const seen = new Set();
  return wordIds.map(id => {
    if (id === null) { previous = null; return -100; }
    if (!Number.isInteger(id) || id < 0 || id >= wordLabels.length) throw Error('Word ID fuera de rango');
    if (id === previous) return -100;
    if (seen.has(id)) throw Error('Word ID no contiguo');
    seen.add(id); previous = id;
    return wordLabels[id];
  });
}
```

Para los word IDs anteriores y clases `[1, 2, 0]`, devuelve `[-100, 1, -100, 2, 0, -100, -100]`. No convierte cada pieza de una palabra en otra entidad nueva.

La guía de [token classification de Hugging Face](https://huggingface.co/docs/transformers/tasks/token_classification) muestra esa estrategia con `word_ids()` y `-100`. Aquí la probamos con fixtures, sin ejecutar su tokenizer ni su entrenamiento.

Otra política puede supervisar todas las piezas, adaptando correctamente B e I. Cambia cuántos términos aporta una palabra a la loss: si está muy fragmentada puede pesar más. Mezclar políticas entre entrenamiento y evaluación dificultaría interpretar el resultado.

## Ignorar una posición no equivale a etiquetarla como O

O es una respuesta que queremos aprender. `-100` no es otra clase NER: indica que no usamos esa posición como objetivo supervisado en este cálculo.

Los tokens especiales pueden seguir participando en el encoder según arquitectura y máscaras. Una continuación ignorada sigue perteneciendo a la palabra cuando reconstruimos el span. La política de loss y la de agrupación deben ser compatibles.

Si usamos la predicción de la primera pieza como respuesta de la palabra, la proyectamos sobre el intervalo original de esa palabra. No concatenamos prefijos como `##` ni buscamos el nombre reconstruido en otra parte del documento. Esos marcadores pertenecen al tokenizer, no necesariamente al texto original.

## Truncation y ventanas también afectan a las entidades

Un límite de longitud puede excluir parte del documento o cortar una mención. El helper admite que solo estén disponibles algunos word IDs; no inventa etiquetas para las palabras que no entraron.

Eso no resuelve la evaluación. Hay que registrar la cobertura de cada ventana y cómo combinamos resultados. Un solapamiento puede evitar perder un nombre en un borde y también producir dos predicciones de la misma mención.

Los offsets locales deben convertirse a coordenadas del documento original antes de deduplicar o medir. Comparar posiciones de ventanas distintas como si pertenecieran al mismo texto crearía coincidencias inexistentes.

## La arquitectura se elige midiendo la tarea completa

Las reglas encajan con catálogos y patrones acotados. El modelo lineal hace explícitas sus features. Un encoder preentrenado aporta representaciones más ricas y requiere gestionar checkpoint, tokenizer, memoria, inferencia y alineación.

No tenemos mediciones para ordenarlos por latencia, coste o calidad en este corpus. Habría que fijar datos, métricas y versiones, y medir el pipeline completo. El F1 publicado en otro dataset no constituye un contraste con nuestro laboratorio.

## Garantías y límites

Comprobamos first-subword alignment con fixtures. El detector realmente entrenado es lineal. No atribuimos un tokenizer real al ejemplo de índices ni capacidades medidas de Transformer a sus resultados.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar anotaciones, predicciones guardadas, métricas, errores y alineación de subwords" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: cambia el reparto de piezas

Compara `[null,0,0,1,2,2,null]` con `[null,0,1,2,null]` y las mismas clases `[1,2,0]`. Debe cambiar el número de posiciones ignoradas, no las clases supervisadas de las tres palabras.

Después prueba `[0,1,0]`: rechazamos que una palabra reaparezca de forma no contigua. Continúa con [las métricas exactas por entidad](/posts/ner-evaluar-entidades-precision-recall-f1-exacto).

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

- [BERT: pretraining bidireccional y adaptación](https://arxiv.org/abs/1810.04805).
- [Hugging Face: token classification y alineación](https://huggingface.co/docs/transformers/tasks/token_classification).
