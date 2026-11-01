---
id: "VEC-FAISS"
title: "FAISS: del array de embeddings a un índice que puedes guardar y comprobar"
published: "2026-10-31T13:00:00Z"
locale: "es"
translationKey: "vector-retrieval-faiss"
slug: "faiss-indices-flat-hnsw-persistencia-ids"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["VEC-HNSW"]
description: "Cómo integrar FlatL2 y HNSW de FAISS desde Node, conservar IDs y verificar serialización y parámetros nativos sin confundir un binding con un buscador completo."
author: "Luis Ramírez Calle"
series: "Embeddings y recuperación vectorial: de los vectores a la búsqueda"
tags: ["faiss", "hnsw", "vector-search", "nodejs"]
---

El objeto aceptaba `efSearch = 64` y devolvía 64 al leer esa propiedad. Sin embargo, el parámetro no había llegado al índice nativo: el wrapper genérico no tenía ese setter. Habíamos comprobado que JavaScript podía guardar un campo, no que FAISS lo estuviera utilizando.

Integrar una biblioteca vectorial exige comprobar el puente entre representaciones, memoria nativa y código de aplicación. Esta entrega recorre esa integración con dos tipos de índice, IDs estables y una prueba de serialización.

La [entrega sobre HNSW](/posts/hnsw-grafo-capas-m-efsearch-recall) explicó la estructura aproximada. Ahora veremos qué aporta **FAISS** y qué responsabilidades conserva el programa que lo utiliza.

## FAISS ofrece varios índices, no una única estrategia

FAISS es una biblioteca de búsqueda sobre vectores. Elegirla no decide automáticamente que la búsqueda sea aproximada: **IndexFlatL2** realiza un recorrido exhaustivo, mientras que una configuración **HNSW,Flat** utiliza un grafo para seleccionar candidatos y conserva vectores sin comprimir en su almacenamiento Flat.

El nombre Flat dentro de HNSW no convierte el recorrido del grafo en exhaustivo. Describe parte de su almacenamiento. La [referencia de índices de FAISS](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) separa estas familias y sus propiedades.

El laboratorio accede a la biblioteca mediante **faiss-napi 0.10.3** en Node. El binding y su bundle nativo forman parte de la configuración observada. No asumimos que todos los métodos del API de Python o C++ estén expuestos igual en JavaScript.

Tampoco obtenemos por ello generación de embeddings, permisos, almacenamiento de textos o un servicio HTTP. Esas funciones pertenecen a otras partes del sistema.

## La matriz y los IDs deben conservar el mismo orden

Antes de insertar, normalizamos cada vector y aplanamos la matriz. Para mil registros de 384 componentes, el array plano contiene 384.000 valores. Las primeras 384 posiciones pertenecen al primer documento; las siguientes, al segundo.

Con las inserciones secuenciales del laboratorio, el resultado nativo devuelve etiquetas 0, 1, 2 y sucesivas. Mantenemos un array de documentos en ese mismo orden y traducimos la etiqueta a su ID estable.

Este fragmento pertenece al wrapper `search` de `bench-native.mjs`. `result` procede de la búsqueda y `documents` conserva el orden de inserción:

```javascript
const labels=result.labels.map(Number);assert.ok(labels.every(x=>x>=0&&x<documents.length));
return {elapsedMs,ids:labels.map(i=>documents[i].id),distances:result.distances};
```

La comprobación evita traducir una etiqueta fuera de rango. Nuestro control tiene mil elementos, por lo que la conversión de BigInt a Number es representable de forma exacta para esas etiquetas. No la presentamos como solución general para identificadores arbitrarios de 64 bits.

Si cambia el orden o se elimina una posición sin actualizar el mapping, podríamos mostrar un texto distinto del vector recuperado. El índice y su correspondencia necesitan versionarse juntos.

<img src="/assets/visuals/vector-retrieval/VEC-FAISS.svg" alt="Vectores y documentos conservan el mismo orden al aplanar e insertar. La búsqueda nativa devuelve etiquetas que se traducen mediante ese mapping. El índice serializado y su manifiesto se guardan por separado." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Un índice Flat nos da la referencia nativa

Creamos `IndexFlatL2(384)`, insertamos la matriz y comprobamos `ntotal` y `dims`. El índice no necesita aprender centroides para esta configuración. Compara la consulta con los vectores almacenados y devuelve squared L2.

Esa referencia utiliza los mismos vectores normalizados que HNSW. Podemos evaluar qué IDs pierde el recorrido aproximado sin cambiar simultáneamente la representación.

La cuantización q8 que usamos para ejecutar el encoder es otra etapa. No significa que IndexFlatL2 almacene automáticamente los vectores como códigos de ocho bits: aquí insertamos componentes float32.

Mantener separados encoder, representación e índice evita atribuir a FAISS una transformación que ocurrió antes o suponer que cambiar el índice obliga siempre a volver a ejecutar el modelo.

## La clase genérica y el wrapper tipado no exponen lo mismo

En este binding, `Index.fromFactory` construye la configuración HNSW con almacenamiento Flat, pero devuelve un wrapper genérico. Los setters específicos de HNSW pertenecen al wrapper tipado.

Asignar `factory.efSearch = 64` podía crear un campo normal de JavaScript. Leer ese mismo campo no probaba el estado nativo. Por eso comprobamos `getEfSearch()` en los experimentos reales.

El constructor HNSW directo del bundle observado tenía otra limitación: creaba la estructura base sin almacenamiento Flat y el probe abortó al intentar añadir vectores. No lo ocultamos ni usamos ese ejemplo incompleto para medir.

Nuestro helper construye la configuración completa mediante la fábrica y la restaura con el lector tipado:

```javascript
export function createHnsw(dimensions, m, efConstruction) {
  const factory=faiss.Index.fromFactory(dimensions,`HNSW${m},Flat`,faiss.MetricType.METRIC_L2);
  let index;
  try{index=faiss.IndexHNSW.fromBuffer(factory.toBuffer());}finally{factory.dispose();}
  index.efConstruction=efConstruction;
  assert.equal(index.getEfConstruction(),efConstruction);
  assert.equal(typeof Object.getOwnPropertyDescriptor(Object.getPrototypeOf(index),'efSearch').set,'function');
  return index;
}
```

El módulo importa `faiss` de `faiss-napi` y `assert` de `node:assert/strict`. Al usar `fromBuffer` obtenemos un wrapper con los accesores específicos y comprobamos que el setter exista realmente en su prototipo.

Esto resuelve el caso observado en la versión fijada. No es una regla que debas aplicar a todos los bindings. Si eliges otra integración, comprueba su API y sus tests en lugar de trasladar el workaround sin necesidad.

## Serializar el índice no guarda toda la aplicación

Tras insertar registramos sus bytes y SHA-256. Las serializaciones observadas ocupan:

<div role="region" aria-label="Tamaños de índices FAISS serializados" tabindex="0" style="max-width:100%;overflow-x:auto">

| Índice | Bytes del archivo |
| --- | ---: |
| FlatL2 | 1.536.045 |
| HNSW M4 | 1.585.630 |
| HNSW M16 | 1.680.090 |

</div>

El archivo del índice no sustituye un manifiesto de representación ni el mapping de documentos de la aplicación. Conservamos modelo, revisión, normalización, dimensión, parámetros e IDs asociados.

También distinguimos tamaño serializado de RAM y de coste de construcción. `insertionMs` en la captura mide la llamada a `add`, no toda la preparación del runtime ni el tiempo de generar embeddings.

FAISS dispone de [operaciones de I/O y copia de índices](https://github.com/facebookresearch/faiss/wiki/Index-IO,-cloning-and-hyper-parameter-tuning). Nuestro probe prueba el camino concreto del binding, con un índice pequeño cuya salida conocemos.

<img src="/assets/interactive/vector-retrieval/serialized-size.svg" alt="Tamaños de archivo de FlatL2, HNSW M4 y HNSW M16 en MB decimales. La figura mide serialización, no memoria del proceso." width="360" height="380" loading="lazy" style="width:100%;height:auto" />

## La restauración debe conservar algo más que el número de elementos

`probe-native.mjs` inserta dos vectores `[1,0]` y `[0,1]`. Al buscar `[1,0]` espera etiquetas 0 y 1, con squared L2 0 y 2. Después serializa y restaura el índice.

En el índice restaurado comprobamos dimensión, cardinalidad, `efConstruction`, `efSearch` y el mismo resultado de búsqueda. Estos controles detectan errores que no veríamos mirando solo que el archivo exista.

Usamos datos diminutos para esta prueba de integración. No volvemos a construir los grafos de mil registros ni repetimos latencias para verificar que el código de persistencia funciona.

El probe también libera los objetos nativos con `dispose` en bloques `finally`. No confiamos en que la vida de un objeto JavaScript coincida de inmediato con la memoria que mantiene una biblioteca nativa.

## El runtime nativo forma parte de la reproducción

El bundle necesita sus bibliotecas compartidas. `native-run.mjs` configura su ruta local antes de iniciar el proceso que importa FAISS. También fija las variables de threads utilizadas por el protocolo.

Las instalaciones se realizan con pnpm. El script `native:prepare` ejecuta únicamente el instalador de prebuilds revisado y evita su fallback de compilación con npm. Conservamos hashes del addon y sus bibliotecas para identificar qué ejecutamos.

El verificador de capturas no necesita cargar ese bundle: recalcula distancias y métricas con JavaScript sobre los datos guardados. Ejecutar el probe sí requiere preparar el componente nativo compatible con la plataforma. Son comprobaciones distintas.

## Recorrido interactivo: referencia y vecinos conservados

En **Vecinos FAISS** compara `flat`, `hnsw4-ef64` y `hnsw16-ef64`. Abre los datos de construcción para inspeccionar bytes serializados y parámetros. Los tiempos mostrados agregan las 600 llamadas de cada estrategia, no la consulta individual seleccionada.

El navegador reproduce salidas de la captura y calcula su intersección. No ejecuta FAISS ni reconstruye índices. Los registros de control sin etiquetas no se presentan como documentos irrelevantes.

<iframe src="/assets/interactive/vector-retrieval/explorer.html" title="Geometría y comparación de vecinos vectoriales guardados" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/vector-retrieval/explorer.html) para comparar las tablas con más espacio.

## Garantías y límites

El laboratorio comprueba el mapping, las dimensiones, los parámetros nativos y un roundtrip de serialización con resultados conocidos. Mantiene separadas la prueba pequeña de integración y las mediciones archivadas.

No convierte el binding en un buscador de producción ni evalúa permisos, actualizaciones concurrentes, borrados o recuperación ante caídas. Los tamaños y tiempos pertenecen a un bundle, hardware y conjunto sintético concretos; no son una recomendación universal de capacidad.

## Ejercicio: comprueba el estado nativo y el mapping

Revisa `createHnsw` y localiza la diferencia entre leer una propiedad creada en JavaScript y llamar al getter nativo. Después ejecuta el probe y comprueba qué condiciones se verifican tras restaurar.

Por último, imagina que ordenamos el array `documents` después de construir el índice. Explica por qué la distancia nativa puede seguir siendo correcta mientras el texto mostrado es erróneo. El mapping es parte del resultado, no un detalle de presentación.

## Código completo y pruebas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vector-retrieval) contiene el [helper HNSW](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/native-index.mjs), el [probe de integración](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/probe-native.mjs) y el [launcher](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/vector-retrieval/native-run.mjs).

Puedes clonarlo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Desde su raíz, tras instalar según el README:

```sh
pnpm --filter @luisrc-examples/vector-retrieval native:prepare
pnpm --filter @luisrc-examples/vector-retrieval native:probe
pnpm --filter @luisrc-examples/vector-retrieval verify
```

El probe usa dos vectores; `verify` audita las capturas. Los comandos de benchmark se distinguen de ellos y se niegan a reemplazar sus resultados existentes.

## Referencias

- [FAISS: familias de índices y almacenamiento](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes).
- [FAISS: I/O y copia de índices](https://github.com/facebookresearch/faiss/wiki/Index-IO,-cloning-and-hyper-parameter-tuning).
- [faiss-napi: API del binding utilizado](https://github.com/asilvas/faiss-node).
