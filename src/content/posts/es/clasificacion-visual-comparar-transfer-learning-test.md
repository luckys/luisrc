---
id: "P138-TEST-COMPARISON"
title: "CNN desde cero o transfer learning: una comparación con test reservado"
published: "2026-11-27T23:00:00Z"
locale: "es"
translationKey: "visual-classification-scratch-transfer-heldout-test"
slug: "clasificacion-visual-comparar-transfer-learning-test"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["DL-TRANSFER-LEARNING", "P137-SPLITS"]
description: "Repite una comparación sintética de CNN y evalúa dos estrategias sobre el mismo conjunto de test reservado."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "cnn", "transfer-learning", "evaluation"]
---

Una CNN con pesos reutilizados no siempre supera a otra entrenada desde cero. Incluso si una estrategia gana en validación, conviene comprobar su comportamiento en datos reservados antes de convertir ese resultado en una conclusión.

En un [experimento anterior](/posts/cnn-transfer-learning-freeze-fine-tuning-controles) comparamos cuatro formas de entrenar una CNN pequeña con imágenes sintéticas. Aquella entrega usaba validación y no tenía un test final. Ahora repetiremos dos estrategias con el protocolo ya publicado y las evaluaremos sobre las mismas imágenes adicionales, generadas con otra semilla.

La comparación es didáctica. No utiliza fotografías ni pesos de ImageNet y no determina qué arquitectura elegir para producción. Su valor está en mostrar cómo separar las decisiones de entrenamiento de la evaluación y cómo presentar un resultado que no favorece al transfer learning.

## Qué intentamos clasificar

Cada imagen contiene un trazo sobre un fondo con ruido. La tarea de origen tiene cuatro clases: horizontal, vertical y dos diagonales. La tarea de destino agrupa las dos primeras como **alineadas con los ejes** y las otras dos como **diagonales**. También cambia el fondo, el contraste, el grosor y el ruido respecto a la tarea de origen.

```text
Tarea de origen:  ─   │   ╱   ╲  →  cuatro clases
                         │
                         ↓ backbone aprendido
Tarea de destino: ─   │   → 0      ╱   ╲ → 1
```

El experimento anterior ya había publicado las métricas de validación. Este seguimiento se diseñó conociendo esos resultados; no debemos fingir que todo el estudio se planificó desde cero antes de mirarlos. Sí hemos fijado el protocolo de este test antes de consultarlo y conservamos el anterior sin modificar.

## Dos estrategias y el mismo test

Reentrenamos la TinyCNN para tres inicializaciones: `7`, `19` y `31`. Para cada una comparamos:

| Estrategia | Backbone al comenzar destino | Parámetros que se ajustan en destino |
| --- | --- | --- |
| **Scratch** | Inicializado aleatoriamente | Backbone y head |
| **Frozen** | Entrenado en la tarea de origen | Solo la nueva head |

Los dos modos usan la misma inicialización de la head para cada semilla, los mismos 32 ejemplos de entrenamiento de destino y el mismo orden de batches. Conservamos los 40 epochs y las demás decisiones del [protocolo anterior](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/convolutional-networks/protocol.json). No ajustamos hiperparámetros con los resultados del test.

La nueva muestra de test contiene **128 imágenes sintéticas**, 32 por cada orientación original, generadas con seed `203`. Está equilibrada entre las dos clases de destino. Todos los modelos se evalúan sobre esa misma muestra. El script comprueba que ninguna imagen tenga bytes idénticos a los de train o validation de origen y destino; esta comprobación no demuestra que las imágenes sean semánticamente independientes.

```text
source train → entrenar backbone ──┐
                                  ├─ frozen: entrenar head ──┐
target train ──────────────────────┤                         │
                                  └─ scratch: entrenar todo ─┤
                                                            ↓
target test, seed 203 ─────────────────────────────── evaluar ambos
```

Todos los entrenamientos terminan antes de calcular cualquier métrica de test. La selección de estas dos estrategias es un seguimiento de resultados ya observados, no una comparación exhaustiva de todas las posibilidades.

## Resultado observado

La siguiente tabla muestra accuracy en validación y test de destino. El test contiene 128 ejemplos, por lo que cada acierto equivale a `1/128`, aproximadamente `0,78` puntos porcentuales.

| Seed | Estrategia | Accuracy validation | Accuracy test | Aciertos en test |
| ---: | --- | ---: | ---: | ---: |
| 7 | Scratch | 0,9609 | 0,9688 | 124/128 |
| 7 | Frozen | 0,5156 | 0,4688 | 60/128 |
| 19 | Scratch | 0,9609 | 0,9766 | 125/128 |
| 19 | Frozen | 0,5000 | 0,5391 | 69/128 |
| 31 | Scratch | 0,9766 | 0,9688 | 124/128 |
| 31 | Frozen | 0,5391 | 0,5313 | 68/128 |

En estas condiciones, scratch obtiene más aciertos que frozen en las tres semillas. Frozen queda cerca de la mitad de aciertos en un test equilibrado; eso no prueba por sí solo por qué falla. Las semillas cambian la inicialización, pero los modelos comparten el mismo train y el mismo test: no son tres datasets independientes.

El backbone había aprendido a clasificar la tarea de origen, pero una representación fija no tiene por qué conservar una separación que la nueva head pueda aprender fácilmente. Tampoco aislamos si el resultado se debe principalmente al cambio de apariencia, a la agrupación de etiquetas, al tamaño de la head o al presupuesto de entrenamiento.

## Qué sabemos sobre los aciertos compartidos

Los dos modelos se evaluaron sobre las mismas 128 imágenes, pero el informe guardado contiene solo accuracy y pérdida agregadas, no una predicción por imagen. Por tanto, no sabemos cuáles acertaron ambos ni en qué imágenes solo acertó uno de ellos. Sí podemos calcular **límites posibles** sin inventar esos emparejamientos.

Para la semilla `7`, scratch acierta 124 y frozen 60. Si llamamos `x` al número de imágenes que ambos aciertan, `x` no puede superar 60. Además, scratch solo falla cuatro imágenes: de los 60 aciertos de frozen, al menos 56 tienen que coincidir con aciertos de scratch. Por tanto, `56 ≤ x ≤ 60`.

| Resultado por imagen, seed 7 | Rango compatible con los totales |
| --- | ---: |
| Aciertan ambos | 56–60 |
| Solo acierta scratch | 64–68 |
| Solo acierta frozen | 0–4 |
| Fallan ambos | 0–4 |

Estos rangos están relacionados: no se pueden elegir sus extremos de manera independiente. Por ejemplo, si ambos aciertan 56, entonces solo scratch acierta 68, solo frozen 4 y ambos fallan 0. Si ambos aciertan 60, solo scratch acierta 64, solo frozen 0 y ambos fallan 4. Las dos tablas son compatibles con los mismos totales; la captura no permite elegir una.

El ejercicio [paired-bounds.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/convolutional-networks/paired-bounds.mjs) lee el informe guardado y calcula los rangos para las tres semillas. No vuelve a entrenar ni recupera predicciones individuales.

```bash
node packages/convolutional-networks/paired-bounds.mjs
node --test packages/convolutional-networks/tests/paired-bounds.test.mjs
```

Para comparar errores por orientación, construir la tabla emparejada real o aplicar una prueba estadística emparejada, habría que conservar las predicciones asociadas a cada ejemplo y sus etiquetas. Por ejemplo, la [explicación de McNemar para comparadores de clasificadores](https://rasbt.github.io/mlxtend/user_guide/evaluate/mcnemar/) utiliza los casos en que solo uno de los dos acierta; esos recuentos exactos no figuran en nuestra captura. Incluso con ellos, una inferencia dependería de las hipótesis y no resolvería la falta de fotografías reales ni de datasets independientes.

## Qué hace el código

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/convolutional-networks/independent_test.py) conserva los modelos hasta que finalizan todos los entrenamientos y después calcula las métricas de test:

```python
models = []
for seed in PROTOCOL['seeds']:
    source_model = TinyCNN(4, seed)
    train(source_model, source, seed, 'source')
    source_state = deepcopy(source_model.backbone.state_dict())
    for mode in MODES:  # scratch y frozen
        model = configure_target(source_state, seed, mode)
        history = train(model, target, seed, mode)
        models.append((seed, mode, model, history))

# Ningún resultado de test se consulta durante los entrenamientos.
for seed, mode, model, history in models:
    result = metrics(model, {'test': test}, PROTOCOL['epochs'])
```

La función `metrics` pone el modelo en modo evaluación y desactiva los gradientes. El código completo también genera la muestra reservada, calcula hashes y comprueba solapamientos exactos antes de entrenar. Un test automatizado verifica que la muestra sea reproducible y no coincida exactamente con los otros splits.

Para reproducirlo desde la raíz del repositorio de ejemplos se necesita Docker y la imagen fijada por digest del laboratorio:

```bash
node packages/convolutional-networks/fetch-runtime.mjs
node packages/convolutional-networks/run-independent.mjs test
node packages/convolutional-networks/run-independent.mjs experiment > /tmp/cnn-test.json
```

El contenedor ejecuta el experimento sin red. El [informe de la ejecución](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/convolutional-networks/results/independent-test.json) registra métricas, hashes y versión de PyTorch. Repetimos el procedimiento en el mismo runtime y obtuvimos los mismos resultados y hashes; esto no garantiza identidad en otro hardware o con otras versiones.

## Qué podemos concluir y qué falta

Este seguimiento muestra que, para estas imágenes sintéticas y este protocolo, un backbone congelado no aprovechó mejor la tarea de destino que la CNN entrenada desde cero. No demuestra que transfer learning sea peor en general: un backbone preentrenado con datos diferentes, una head más capaz o un fine-tuning adecuado podrían comportarse de otra manera.

Tampoco demuestra generalización a fotografías reales. Train y test se generan con la misma familia de reglas; una semilla distinta produce imágenes nuevas, pero no introduce cámaras, fondos, iluminación ni variaciones del mundo real. Antes de tomar una decisión de producto habría que definir un dataset representativo, agrupar imágenes relacionadas y comparar estrategias con un test reservado y métricas adecuadas para cada clase.

El [tutorial de PyTorch sobre transfer learning](https://docs.pytorch.org/tutorials/beginner/transfer_learning_tutorial.html) muestra cómo adaptar una red preentrenada a otra tarea. Para diseñar una evaluación, la [guía de Google sobre particiones](https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets) explica por qué train, validation y test cumplen funciones distintas.
