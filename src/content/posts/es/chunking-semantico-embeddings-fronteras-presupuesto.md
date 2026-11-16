---
id: "INGEST-SEMANTIC"
title: "Chunking semántico: medir fronteras no garantiza conservar mejor el contexto"
published: "2026-11-03T08:00:00Z"
locale: "es"
translationKey: "document-ingestion-semantic"
slug: "chunking-semantico-embeddings-fronteras-presupuesto"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-SIZE"]
description: "Un experimento de chunking semántico con 44 embeddings reales, distancia coseno y presupuesto de tamaño. Cómo interpretar un umbral que corta todas las fronteras y comprobar su utilidad."
author: "Luis Ramírez Calle"
series: "Del documento al índice: ingesta y chunking para RAG"
tags: ["chunking", "embeddings", "rag", "document-ingestion"]
---

El algoritmo calculó embeddings, comparó piezas contiguas y terminó cortando en todas las fronteras. Produjo 44 chunks donde la partición por tamaño había producido 13. Usar información semántica no bastó para conseguir agrupaciones más útiles.

El **chunking semántico** intenta colocar los cortes según cambios en el contenido. Para hacerlo necesitamos convertir esa intención en una regla verificable: qué textos comparamos, con qué modelo, qué distancia medimos y cuándo decidimos separar. La etiqueta «semántico» por sí sola no responde a ninguna de esas preguntas.

En [chunking por tamaño](/posts/chunking-tamano-ventanas-unidades-tokens-contexto) mantuvimos una baseline de 32 unidades de origen. Ahora añadimos una política que compara embeddings de piezas adyacentes, preservando los mismos documentos, versiones y offsets. El propósito es entender sus decisiones antes de atribuirle una mejora de recuperación.

## Primero necesitamos piezas que podamos comparar

Un embedding representa un texto mediante un vector de números. No lo calculamos para cada carácter ni para un documento completo que después pretendemos dividir. Primero obtenemos piezas más pequeñas y conservamos su posición en la representación canónica.

Usamos **Intl.Segmenter** con locale `es` y granularidad `sentence`. La [especificación de ECMA-402](https://tc39.es/ecma402/#segmenter-objects) define esta API de segmentación sensible al idioma. No equivale a dividir cada vez que aparece un punto: abreviaturas, puntuación y convenciones del idioma influyen en las fronteras.

Su entrada sigue siendo el texto extraído. Un título unido a la primera frase puede quedar dentro de la misma pieza; el segmentador no recupera por sí solo la jerarquía visual que faltaba en ese texto.

Aceptamos un final de segmento únicamente cuando coincide con el final de una unidad del registro. Si quedase dentro, lo registraríamos como ignorado para no inventar un corte incompatible con nuestros locators. Además, dividimos las piezas que excedan 32 unidades. Así ninguna pieza inicial impide cumplir el presupuesto posterior.

En estos tres documentos obtuvimos **17 piezas de RUNBOOK, 19 de COLUMNS y 8 de HTML**. No hubo finales ignorados. Son 44 piezas dentro de un corpus de 367 unidades; no son 44 documentos originales nuevos.

## El perfil del encoder forma parte de la política

Ejecutamos **MiniLM multilingüe** mediante **Transformers.js 3.8.1** y **ONNX Runtime**, en CPU y con pesos **q8**. La revisión fijada de `Xenova/paraphrase-multilingual-MiniLM-L12-v2` es `2c4055b12046f11709e9df2c122e59ffbdc2f900`. Su [model card](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) identifica la conversión ONNX compatible con Transformers.js.

El colector utiliza **AutoModel** para obtener las representaciones de tokens. Después aplica **mean pooling** sobre los tokens activos según la attention mask, incluidos los special tokens activos. Conserva un vector de 384 componentes por pieza. El padding del lote queda fuera de la media.

Estas decisiones importan porque la señal depende del modelo, de los pesos, del texto de entrada y de cómo resumimos sus representaciones. Un umbral probado para otro perfil no queda validado por compartir el nombre «distancia coseno». La [API de modelos de Transformers.js](https://huggingface.co/docs/transformers.js/v3.8.1/en/api/models) documenta la carga y ejecución de AutoModel; el pooling concreto está en el laboratorio.

Antes de inferir comprobamos las secuencias completas del tokenizer. El ensayo acepta hasta 128 tokens por pieza, sin truncation. Es un límite de trabajo declarado: recortar el texto silenciosamente rompería la correspondencia entre lo que representa el vector y el rango que afirmamos haber codificado.

## La distancia compara dos piezas vecinas

La **similitud coseno** compara la dirección de dos vectores. Dividimos su producto escalar entre el producto de sus normas y restamos el resultado de uno:

```text
similitud(a, b) = producto_escalar(a, b) / (norma(a) × norma(b))
distancia(a, b) = 1 − similitud(a, b)
```

Vectores con la misma dirección dan distancia cero. Una distancia mayor indica menor similitud bajo esta representación, sin ofrecer una probabilidad de cambio de tema. Tampoco es una comprobación de que las dos frases puedan interpretarse por separado.

Esta función del laboratorio rechaza dimensiones incompatibles, componentes no finitos y vectores de norma nula:

```javascript
export function cosineDistance(a,b) {
 if(!a.length||a.length!==b.length||![...a,...b].every(Number.isFinite))throw Error('Vectores incompatibles');
 const norms=Math.hypot(...a)*Math.hypot(...b);if(!norms)throw Error('Norma nula');
 return 1-a.reduce((sum,value,index)=>sum+value*b[index],0)/norms;
}
```

La función devuelve una señal numérica; la política decide cómo utilizarla. La implementación completa, con sus pruebas, está en [chunking.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/chunking.mjs).

## Un corte puede deberse al contenido o al presupuesto

Fijamos dos condiciones antes de ejecutar el encoder y evaluar la búsqueda:

1. Cortar cuando la distancia entre las piezas adyacentes supera **0,35**.
2. Cortar si añadir la siguiente pieza haría superar **32 unidades** al grupo actual.

El umbral es una hipótesis inicial de este experimento, sin validación previa para este corpus. No es una recomendación general. Cuando se cumplen ambas condiciones, registramos las dos y damos al presupuesto prioridad como motivo principal.

Este fragmento del bucle muestra la decisión:

```javascript
const distance=cosineDistance(vectors[i-1],vectors[i]),overBudget=pieces[i].last-first>budget,semantic=distance>threshold,cut=overBudget||semantic;
boundaries.push({left:pieces[i-1].id,right:pieces[i].id,at:pieces[i].first,distance,budget:overBudget,semantic,cut,reason:overBudget?'budget':semantic?'semantic':'continue'});
```

La comparación semántica se hace entre piezas vecinas. No recalculamos un embedding del grupo acumulado. Por eso una secuencia puede mantener distancias locales pequeñas y terminar reuniendo contenido cuyo principio y final sean bastante diferentes. El límite de tamaño restringe cuánto puede crecer ese grupo.

<img src="/assets/visuals/document-ingestion/INGEST-SEMANTIC.svg" alt="Texto canónico, piezas alineadas, embeddings locales y distancias adyacentes. La política corta por distancia o presupuesto y conserva offsets y versión." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Nuestro umbral cortó las 41 fronteras

Las 44 piezas producen **41 comparaciones**, porque nunca comparamos el final de un documento con el principio del siguiente. Las distancias observadas van de **0,3736 a 1,1113**. Todas superan 0,35.

El resultado fueron 44 chunks: 17, 19 y 8 por documento. Ninguna frontera se mantuvo abierta y ningún corte tuvo el presupuesto como motivo. En esta captura, la regla semántica no añadió agrupación respecto a las piezas iniciales.

<img src="/assets/interactive/document-ingestion/semantic-boundaries.svg" alt="Las 16 fronteras de RUNBOOK, 18 de COLUMNS y 7 de HTML superan el umbral 0,35. Los documentos se presentan por separado para no sugerir comparaciones entre ellos." width="360" height="660" loading="lazy" style="width:100%;height:auto" />

Conservar este resultado permite reconocer una política demasiado sensible para la señal observada. No cambiamos el umbral después de ver las métricas para presentar una mejora. Un siguiente experimento podría comparar otros valores sobre un conjunto de desarrollo, fijar la elección y evaluarla sobre preguntas nuevas.

También habría que revisar el perfil completo: extracción, piezas, modelo y pooling. Elevar el umbral puede reunir más texto; eso no demuestra que las agrupaciones resultantes respeten mejor el significado.

## Más chunks también cambian el trabajo del sistema

La baseline de tamaño tiene 13 chunks y suma **530 tokens del modelo** al codificarlos por separado. La política semántica tiene 44 y suma **592**. Ambas conservan las mismas 367 unidades originales, sin overlap.

En estas secuencias, los 62 tokens adicionales coinciden con dos special tokens por cada uno de los 31 chunks extra. Es una propiedad comprobada de esta captura, no una ley de aditividad para cualquier tokenizer y cualquier partición.

Un índice con más fragmentos también cambia las estadísticas que usa el buscador. Y si después almacenamos un vector por chunk, aumenta el número de vectores. Aquí medimos cantidades y recuperación; no hemos medido el coste total en dinero ni la latencia de un sistema en producción.

## Un chunk que termina en una frase puede seguir necesitando otra

Una instrucción puede mencionar «ambos» refiriéndose a dos valores definidos antes. Conservar sus puntos y su gramática no resuelve esa dependencia. Lo mismo ocurre con una condición seguida de una excepción en la frase siguiente.

En nuestra evaluación posterior, la política semántica recuperó menos evidencia en algunas preguntas. En las ocho preguntas test con respuesta, la cobertura media fue **0,8125**, frente a **0,9792** de tamaño. Estos datos se desarrollan en la [entrega de evaluación](/posts/evaluar-chunking-bm25-cobertura-evidencia-rag), con las reglas de cobertura y los casos individuales.

Ese resultado no demuestra que todo chunking semántico falle. Muestra que esta regla, con este perfil y estas entradas, necesita justificación experimental. También evita confundir el uso de embeddings para decidir cortes con una búsqueda vectorial: en esta comparación la recuperación utiliza BM25.

## Visor: inspecciona la distancia antes de mover el umbral

En **Semántico**, selecciona una frontera y lee las dos piezas. El detalle conserva la distancia y la decisión original. Después mueve el umbral para ver una simulación local de los rangos que produciría la misma regla sobre los valores archivados.

<iframe src="/assets/interactive/document-ingestion/explorer.html" title="Fronteras semánticas guardadas y simulación explícita de agrupación por umbral" width="100%" height="1060" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

La simulación no ejecuta el modelo ni vuelve a buscar. Tampoco cambia la tabla del artículo. Con umbral 2 desaparecen los cortes semánticos, pero siguen actuando las fronteras de piezas y el presupuesto; no obtenemos necesariamente las mismas ventanas mecánicas de 32 unidades.

## Ejercicio y código reproducible

Escoge dos piezas cuyo contenido te parezca relacionado y anota su distancia. Explica qué información conservarías junta y por qué. Después comprueba si la simulación agrupa ese caso sin producir otros grupos poco útiles. Formula la hipótesis antes de mirar los resultados de recuperación.

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/document-ingestion) conserva protocolo, entradas, vectores y decisiones. Clona con `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README.

```sh
pnpm --filter @luisrc-examples/document-ingestion test
pnpm --filter @luisrc-examples/document-ingestion verify:chunks
```

El verificador recalcula las distancias desde los vectores guardados, comprueba rangos y reproduce los rankings. No repite la inferencia. Consulta [semantic-embeddings.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/document-ingestion/results/semantic-embeddings.json) para auditar el resultado original. La siguiente entrega examina [overlap](/posts/overlap-chunks-ventanas-contexto-coste), otra forma de conservar contexto con un coste que también hay que medir.
