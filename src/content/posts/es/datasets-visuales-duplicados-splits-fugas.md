---
id: "P137-SPLITS"
title: "Datasets visuales sin fugas: duplicados, grupos y separación de datos"
published: "2026-11-27T19:00:00Z"
locale: "es"
translationKey: "visual-datasets-duplicates-groups-splits-leakage"
slug: "datasets-visuales-duplicados-splits-fugas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-ANNOTATIONS", "P137-IOU"]
description: "Detecta archivos idénticos y grupos compartidos entre particiones y aprende por qué los casi duplicados necesitan una revisión adicional."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "datasets", "data-quality", "machine-learning"]
---

Un modelo reconoce casi todas las imágenes de test. Antes de celebrarlo, descubrimos que algunas son versiones comprimidas de fotografías usadas durante el entrenamiento. La puntuación sigue siendo un número real, pero ya no responde a la pregunta que creíamos estar haciendo: cómo funciona el modelo con ejemplos nuevos.

La **fuga de datos** (*data leakage*) aparece cuando la evaluación recibe información que no debería estar disponible durante el entrenamiento o las decisiones de desarrollo. En imágenes puede ocurrir con archivos idénticos, recortes de una misma fotografía o varias capturas de un mismo documento repartidas entre particiones.

En los artículos anteriores tratamos [anotaciones](/posts/datasets-visuales-clases-cajas-mascaras) e [IoU](/posts/datasets-visuales-intersection-over-union-iou). Ahora nos centramos en la procedencia de las imágenes y en cómo comprobar su separación.

## Qué pregunta responde cada partición

Una división frecuente reserva tres conjuntos:

- **Train** se usa para ajustar los parámetros del modelo.
- **Validation** sirve para elegir configuraciones y comparar decisiones durante el desarrollo.
- **Test** se reserva para una evaluación final bajo un protocolo definido de antemano.

Si modificamos repetidamente el modelo tras mirar los resultados de test, ese conjunto empieza a influir en las decisiones y deja de ser una comprobación independiente en el mismo sentido. La [guía de Google sobre particiones](https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets) explica este problema y el efecto de los duplicados.

Antes de dividir, conviene formular el uso esperado. Si queremos reconocer fotografías de documentos nunca vistos, una imagen de un documento en train y otra del mismo documento en test pueden hacer la evaluación demasiado optimista. Si el objetivo real es reconocer nuevas fotografías de documentos ya conocidos, la división y la interpretación serán diferentes. La unidad de separación debe corresponder a lo que consideramos «nuevo».

## Por qué dividir imágenes al azar puede fallar

Supongamos que un mismo recibo se fotografía tres veces:

```text
recibo A ── foto frontal ───────────── train
         ├─ foto con inclinación ───── test       ← mismo documento
         └─ copia comprimida ───────── validation ← mismo contenido

recibo B ── foto frontal ───────────── test
```

Aunque los nombres de archivo sean distintos y cada foto pertenezca a una única partición, el documento A aparece en las tres. El modelo puede aprovechar detalles particulares de ese recibo. Para evaluar documentos nuevos, una opción es agrupar las capturas por documento y asignar cada grupo completo a una sola partición.

La agrupación adecuada cambia con el objetivo: puede ser documento, paciente, sesión, producto, ubicación o secuencia de vídeo. Un identificador incorrecto o incompleto deja pasar relaciones reales; un grupo demasiado amplio puede reducir mucho el número de grupos independientes. La [documentación de `GroupShuffleSplit`](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupShuffleSplit.html) muestra una herramienta para dividir por grupos y recuerda que su proporción se refiere a grupos, no necesariamente a imágenes.

Una división temporal puede ser más apropiada si el despliegue se enfrentará a datos futuros. Aun así hay que definir qué hacer con el mismo documento o entidad presente a ambos lados del corte: la respuesta depende de la pregunta de evaluación.

## Duplicados exactos y casi duplicados

Un hash criptográfico como **SHA-256** resume los bytes de un archivo. Si dos archivos son idénticos, producirán el mismo hash; una coincidencia de SHA-256 es evidencia muy fuerte de que los bytes son iguales. Comparar esos valores permite señalar copias exactas aunque tengan nombres diferentes.

El hash de archivo no reconoce necesariamente la misma imagen guardada con otra compresión, tamaño o metadatos. Para descubrir **near-duplicates** se pueden generar candidatos con hashes perceptuales o representaciones visuales y revisarlos junto con información de procedencia. Sus umbrales producen falsos positivos y falsos negativos: dos recibos de una misma plantilla pueden parecerse mucho sin ser el mismo documento, mientras que dos fotos del mismo recibo pueden diferir por una sombra o un recorte.

El estudio [Do We Train on Test Data?](https://arxiv.org/abs/1902.00423) encontró ejemplos repetidos o muy parecidos entre particiones de CIFAR y estudió su efecto en la evaluación. No debemos extrapolar sus resultados numéricos a cualquier dataset, pero sí tomar en serio la posibilidad de solapamiento.

## Laboratorio: dos fugas en tres registros

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye dos SVG sintéticos. `receipt.svg` y `receipt-variant.svg` son archivos distintos y representan dos versiones relacionadas de un documento. Para ilustrar también un duplicado exacto, usamos de nuevo los bytes del primero bajo otro identificador:

| ID | Grupo declarado | Partición | Archivo |
| --- | --- | --- | --- |
| `a` | `doc-1` | train | `receipt.svg` |
| `b` | `doc-1` | test | `receipt-variant.svg` |
| `c` | `doc-2` | validation | `receipt.svg` |

El grupo declarado permite detectar la relación entre `a` y `b`. El hash detecta que `a` y `c` usan los mismos bytes, aunque sus grupos declarados sean diferentes. Ese conflicto también obliga a revisar la calidad de los identificadores de grupo.

El ejemplo calcula el hash sobre los bytes reales y pasa los registros a `auditSplit`:

```javascript
import {readFile} from 'node:fs/promises';
import {auditSplit, sha256} from './splits.mjs';

const original = await readFile(new URL('./data/receipt.svg', import.meta.url));
const variant = await readFile(new URL('./data/receipt-variant.svg', import.meta.url));
const rows = [
  {id: 'a', group: 'doc-1', split: 'train', digest: sha256(original)},
  {id: 'b', group: 'doc-1', split: 'test', digest: sha256(variant)},
  {id: 'c', group: 'doc-2', split: 'validation', digest: sha256(original)},
];
const report = auditSplit(rows);
console.log(JSON.stringify(report, null, 2));
```

El auditor agrupa por identificador de origen y por hash. Para cada valor presente en más de una partición devuelve los identificadores afectados y las particiones; valida además que no falten campos, que los nombres de partición sean conocidos y que los IDs sean únicos. No detecta similitud visual por sí mismo.

Desde la raíz del repositorio de ejemplos:

```bash
node packages/visual-datasets/splits-demo.mjs
node --test packages/visual-datasets/tests/*.test.mjs
```

El primer comando muestra una fuga de grupo para `a` y `b` y una fuga de hash para `a` y `c`; termina con código `1` **de forma intencionada** para que un proceso automático pueda señalar el problema. Las pruebas también comprueban que las repeticiones dentro de una misma partición no se reportan como fugas entre particiones. Eso no significa que siempre deban conservarse: pueden afectar al balance o al peso de las muestras durante el entrenamiento.

## Cuando las relaciones se descubren por pares

Imagina que, tras revisar la procedencia, confirmamos que `a` y `b` deben estar en la misma partición. Una segunda revisión concluye lo mismo para `b` y `c`. Aunque nadie haya comparado directamente `a` con `c`, ambas restricciones solo se satisfacen si las tres imágenes quedan juntas:

```text
a ── relación confirmada ── b ── relación confirmada ── c       d
└──────────────── mismo grupo para repartir ────────────────┘   aislada
```

Podemos tratar las imágenes como nodos y cada restricción confirmada como una conexión. Los conjuntos conectados forman las unidades que no debemos dividir. El ejercicio [confirmed-groups.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/visual-datasets/confirmed-groups.mjs) recibe identificadores y conexiones ya revisadas; para el ejemplo devuelve `[["a", "b", "c"], ["d"]]`. La salida es determinista aunque cambie el orden de entrada. Las pruebas cubren cadenas, conexiones repetidas, grupos aislados e identificadores desconocidos.

```bash
node packages/visual-datasets/confirmed-groups.mjs
node --test packages/visual-datasets/tests/confirmed-groups.test.mjs
```

Estar en el mismo grupo expresa aquí una **restricción de particionado**, no demuestra que todos los archivos sean idénticos o que cada par tenga el mismo significado. La decisión depende de qué relaciones importan para la pregunta de evaluación. Un enlace erróneo que haga de puente puede unir dos grupos completos; una relación que no se ha descubierto puede dejar una fuga. Por eso no conviene convertir automáticamente cada candidato de similitud perceptual en una conexión confirmada.

Este ejercicio construye grupos, pero no asigna `train`, `validation` ni `test` y no busca duplicados. Después de repartir grupos hay que comprobar de nuevo los conflictos y el balance. Si un grupo concentra muchos ejemplos, dividir un porcentaje de grupos puede dar un porcentaje muy distinto de imágenes; además puede ser imposible conservar todas las clases en cada partición. La [documentación de `GroupShuffleSplit`](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupShuffleSplit.html) especifica que sus tamaños se refieren a grupos.

## Corregir la causa y volver a evaluar

La respuesta no tiene por qué ser borrar ciegamente todas las imágenes señaladas. Primero hay que comprobar su procedencia, resolver etiquetas contradictorias y decidir si son copias, capturas relacionadas o ejemplos distintos con apariencia similar. Después se pueden asignar los grupos completos a particiones, documentar los cambios y volver a ejecutar las comprobaciones.

Si una fuga afecta a una evaluación ya utilizada para tomar decisiones, corregir los archivos no corrige retroactivamente la puntuación publicada. Hay que repetir la evaluación con la nueva división y explicar qué ha cambiado. Una división sin conflictos detectados por este script tampoco demuestra ausencia total de fugas: faltan, entre otras cosas, relaciones no registradas y casi duplicados que el hash no identifica.

Guarda una versión del manifiesto, las reglas de agrupación y la semilla si se usa aleatoriedad. Así se puede reproducir la división y entender qué representa el resultado. Antes de entrenar, queda revisar también el balance de clases y que cada partición tenga suficientes grupos y ejemplos para responder a la pregunta planteada.
