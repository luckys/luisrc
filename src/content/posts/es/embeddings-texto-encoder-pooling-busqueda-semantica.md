---
id: "P111"
title: "Embeddings de texto: qué representa el vector que usamos para buscar"
published: "2026-10-31T08:00:00Z"
locale: "es"
translationKey: "vector-retrieval-p111"
slug: "embeddings-texto-encoder-pooling-busqueda-semantica"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P076", "P106", "P108"]
description: "Cómo un encoder transforma un texto en un embedding, qué hace el mean pooling y qué debemos conservar para construir una búsqueda vectorial reproducible."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["embeddings", "semantic-search", "retrieval", "machine-learning"]
---

Buscar `deshacer` no encuentra por coincidencia literal la palabra `rollback`. Podemos añadir un sinónimo al analizador, pero mantener esa relación a mano se complica cuando cambian los idiomas, las expresiones o el dominio. Una alternativa consiste en representar los textos mediante vectores y buscar los que quedan próximos a la consulta.

Esa alternativa también necesita decisiones. ¿De dónde sale el vector? ¿Qué significa que dos vectores sean próximos? ¿Una frase cercana es necesariamente una buena respuesta? Antes de elegir un índice vectorial, conviene entender qué datos vamos a indexar.

Esta serie conecta la [representación con vectores](/posts/vectores-matrices-tensores-similitud), la búsqueda léxica y los modelos de lenguaje. Empezaremos por el **embedding** de una frase. Después separaremos geometría, búsqueda exacta, índices aproximados y evaluación de relevancia.

## Un embedding es una representación numérica aprendida

Un **embedding** representa un elemento mediante una lista de números. En esta serie, el elemento es un texto y la lista tiene 384 componentes. El encoder aplica un modelo aprendido al texto para obtener esa representación.

Los componentes no suelen tener una interpretación individual sencilla. No reservamos una coordenada para «base de datos» y otra para «seguridad». La información se distribuye entre dimensiones y depende del modelo que produjo el vector.

Tampoco equivale a una compresión reversible del texto. Guardar 384 números no nos permite reconstruir exactamente cada palabra. Para mostrar un resultado de búsqueda seguimos necesitando el documento original y su identificador.

En un sistema de recuperación buscamos una representación cuya geometría sea útil para la tarea: textos relevantes para una consulta deberían quedar bien posicionados según el criterio elegido. Esa utilidad se mide con consultas y juicios de relevancia; no se deduce del número de dimensiones.

## Un embedding de token y uno de frase cumplen papeles distintos

En las entregas sobre modelos de lenguaje vimos cómo una [tabla de embeddings representa tokens](/posts/lm-tokenizer-embeddings-parametros). Al procesar una secuencia, las capas del modelo producen representaciones contextualizadas para sus posiciones.

Un buscador documental necesita normalmente un vector por fragmento o documento. Tener un vector por token deja otra decisión pendiente: cómo obtener una representación de toda la secuencia.

Esa transformación suele llamarse **pooling**. Algunas arquitecturas utilizan una posición especial; otras agregan varias posiciones. Hay que seguir el procedimiento definido para el modelo elegido. Promediar la salida de cualquier modelo no garantiza obtener una representación adecuada para comparar frases.

El laboratorio utiliza **paraphrase-multilingual-MiniLM-L12-v2**, en una conversión ONNX cuantizada para ejecución local. Su [model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) describe una representación de 384 dimensiones con mean pooling y una longitud máxima de 128 tokens para el modelo de frases. No extrapolamos esas propiedades a todos los encoders.

## El tokenizer forma parte de la representación

La entrada del encoder no es directamente el string de JavaScript. El **tokenizer** lo convierte en IDs y añade los elementos especiales que necesita el modelo. Dos modelos con tokenizers distintos pueden dividir de forma diferente un mismo texto.

En el laboratorio conservamos `inputIds`, `attentionMask` y el número de tokens anterior al truncation. Así podemos comprobar qué secuencia recibió el encoder y qué posiciones participaban en el texto de cada elemento del batch.

Para los documentos concatenamos `title`, un espacio y `body`. Para las consultas conservamos su texto original. Usamos el mismo encoder y el mismo procedimiento de pooling para ambos. Otros modelos requieren instrucciones o prefijos diferentes para consultas y documentos; esos prefijos, cuando corresponden, también forman parte de la configuración que hay que versionar.

No eliminamos acentos ni aplicamos el analizador BM25 antes del encoder. La variante léxica conserva su propia normalización. Mezclar ambos procedimientos sin explicarlo impediría saber qué representación estamos comparando.

<img src="/assets/visuals/vector-retrieval/P111.svg" alt="El texto se transforma en IDs y attention mask. El encoder produce estados por token y el pooling obtiene un vector de frase, que se guarda con su identidad y procedencia." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Mean pooling promedia las posiciones admitidas por la máscara

El encoder devuelve un tensor con dimensiones batch × tokens × 384. Para producir un vector por texto, sumamos sus estados por posición y dividimos por el número de posiciones activas.

Si llamamos h a los estados y m a una máscara de ceros y unos, cada componente d del vector se calcula como:

```text
vector[d] = sum(mask[t] * hidden[t][d]) / sum(mask[t])
```

La **attention mask** distingue posiciones activas de padding. Al preparar un batch, los textos cortos se rellenan para formar un tensor rectangular. Esas posiciones añadidas no deberían cambiar el promedio de la frase.

La implementación del laboratorio, en `pooling.mjs`, es:

```javascript
export function maskedMeanPool(hidden, mask) {
  const [batch, tokens, dimensions] = hidden.dims;
  if (hidden.dims.length !== 3 || mask.dims.length !== 2 || mask.dims[0] !== batch || mask.dims[1] !== tokens || hidden.data.length !== batch*tokens*dimensions || mask.data.length !== batch*tokens) throw Error('Tensor shape mismatch');
  return Array.from({length:batch},(_,b)=>{
    const vector=Array(dimensions).fill(0);let count=0;
    for(let t=0;t<tokens;t++) {
      const active=Number(mask.data[b*tokens+t]);
      if(active!==0&&active!==1)throw Error('Binary attention mask required');
      if(!active)continue;
      count++;
      for(let d=0;d<dimensions;d++) {
        const value=hidden.data[(b*tokens+t)*dimensions+d];
        if(!Number.isFinite(value))throw Error('Nonfinite hidden state');
        vector[d]+=value;
      }
    }
    if(!count)throw Error('Empty unmasked sequence');
    return Array.from(Float32Array.from(vector,value=>value/count));
  });
}
```

`hidden.data` contiene los valores en una secuencia plana. El índice `(b*tokens+t)*dimensions+d` localiza la componente d de la posición t del elemento b. La función valida las formas antes de recorrer esa memoria.

El promedio no elimina automáticamente los tokens especiales. Sigue la máscara: si una posición especial está activa, contribuye. Esta es una decisión concreta del procedimiento utilizado, no una regla universal sobre pooling.

El test numérico usa estados `[1,2]`, `[3,4]` y `[100,100]` con máscara `[1,1,0]`. Esperamos `[2,3]`: el padding no participa. El segundo elemento del batch usa tres posiciones activas y comprueba un promedio diferente. También rechazamos una fila sin posiciones activas, evitando una división entre cero.

## El límite de tokens decide qué texto llega al vector

Fijamos un máximo de 128 tokens y registramos el tamaño anterior al truncation. Si un documento superara ese límite, su vector representaría la secuencia conservada, no la totalidad del documento original.

En los 1.020 textos de esta captura no hubo truncation. Eso evita una fuente de pérdida en estos ejemplos cortos; no demuestra que el mismo procedimiento sea adecuado para informes extensos.

Para documentos largos tendremos que decidir cómo fragmentarlos, conservar procedencia y evaluar recuperación entre fragmentos. Lo trataremos en la serie de ingesta y chunking. Aumentar un parámetro de longitud sin comprobar el modelo y su evaluación no resuelve esa decisión.

## El vector original todavía no tiene norma uno

Guardamos el resultado del pooling antes de normalizarlo. En la captura, las normas de los vectores van aproximadamente de 1,794 a 5,364. Por tanto, no podemos suponer que el producto escalar de esos vectores sea directamente cosine similarity.

En las siguientes entregas distinguiremos dirección y longitud y veremos cuándo normalizar permite relacionar producto escalar, cosine y distancia L2. Separar ambos pasos conserva una evidencia útil: podemos comprobar qué produjo el encoder y qué transformación añadimos para buscar.

No mezclamos vectores de encoders distintos porque tengan 384 dimensiones. Compartir tamaño no significa compartir coordenadas compatibles. Cambiar de modelo o de procedimiento puede exigir regenerar los embeddings e índice; la migración necesita versionar la representación y evaluar el resultado.

## Dos conjuntos permiten hacer dos preguntas diferentes

La captura contiene 20 documentos y 20 consultas etiquetadas de la serie de búsqueda léxica. Conservamos los datos sin cambiar los juicios después de ver resultados. Son datos sintéticos, conocidos por el autor, no una evaluación independiente de usuarios.

Los otros 980 textos son registros de soporte generados mediante reglas deterministas y codificados por el mismo modelo real. No les atribuimos etiquetas de relevancia semántica. Servirán para comparar vecinos de una búsqueda exacta con vecinos de un índice aproximado.

Esta separación importa: recuperar los diez vectores más cercanos según una referencia exacta mide la aproximación del índice. Encontrar documentos útiles para una consulta requiere juicios de relevancia. Un índice exacto puede devolver documentos poco útiles si la representación no ordena bien la tarea.

En esta comparación concreta, el recall@3 medio de las nueve consultas respondibles de test fue 0,778 para búsqueda vectorial y 0,833 para BM25 con accent folding. El encoder no mejoró ese resultado. Conservaremos los rankings y sus regresiones para analizarlos en la entrega de evaluación, sin cambiar el modelo para buscar una tabla más favorable.

## Recorrido interactivo: geometría y parejas guardadas

En **Parejas reales** puedes recorrer las 384 componentes de una consulta y un documento conservados. El dibujo 2D pertenece a un control matemático separado; no es una proyección de esos embeddings.

El visor calcula fórmulas en tu navegador sobre datos conservados. No genera embeddings nuevos ni ejecuta un modelo. Las etiquetas son juicios sintéticos del autor.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría didáctica y embeddings reales conservados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para inspeccionar las componentes con más espacio.

## Garantías y límites

Conservamos los textos, IDs de entrada, máscaras, vectores originales, revisión del modelo y nueve hashes de fuentes. El modelo corre localmente en CPU con Transformers.js 3.8.1, conversión ONNX q8, batches de ocho y dos threads de ejecución interna.

La captura procede de inferencia real; los vectores no se dibujaron a mano. Eso no certifica la relevancia, la verdad de un documento ni la equivalencia entre frases. Tampoco permite concluir que el modelo cuantizado reproduzca exactamente el comportamiento de sus pesos originales sin cuantizar.

## Ejercicio: comprueba qué posiciones entran en el promedio

Abre D01 en `results/embeddings.json`. Tiene 35 posiciones activas en la secuencia conservada. Localiza su `attentionMask` y distingue esas posiciones del padding añadido al batch.

Después ejecuta el test de pooling y cambia el estado de una posición enmascarada. El promedio debe permanecer igual. Cambia una posición activa y verifica que sí se modifica. La máscara es parte del cálculo, no un metadato decorativo.

## Código completo y pruebas

El [laboratorio vector-retrieval](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) conserva el [encoder y la captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/encode.mjs), el [pooling probado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/pooling.mjs) y el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/protocol.json).

Si no tienes el repositorio, usa `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @luisrc-examples/vector-retrieval test
```

El README explica la preparación de los componentes nativos y la descarga verificada del modelo. Las pruebas de geometría y pooling no repiten inferencia. `encode` genera la captura y se niega a reemplazarla si ya existe; conserva una versión anterior antes de ejecutar un experimento distinto.

## Referencias

- [Sentence Transformers: modelo original y procedimiento de pooling](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2).
- [Conversión ONNX empleada con Transformers.js](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2).
