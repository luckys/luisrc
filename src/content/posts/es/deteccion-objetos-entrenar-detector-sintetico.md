---
id: "P139-LAB"
title: "Entrenar y evaluar un detector pequeño: un laboratorio con dos formas"
published: "2026-11-28T06:00:00Z"
locale: "es"
translationKey: "object-detection-train-synthetic-detector-lab"
slug: "deteccion-objetos-entrenar-detector-sintetico"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P139-ARCHITECTURES", "P139-AP", "P137-SPLITS"]
description: "Entrena una red pequeña de detección sobre formas sintéticas y evalúa IoU y AP por clase en imágenes reservadas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "object-detection", "pytorch", "evaluation"]
---

Un detector puede obtener una puntuación perfecta en un test y seguir sin estar preparado para una fotografía real. Para ver por qué, entrenaremos una red pequeña con un problema deliberadamente sencillo y examinaremos tanto sus resultados como las condiciones que los hacen posibles.

El laboratorio genera imágenes con rectángulos horizontales y verticales, entrena un detector de cuadrícula desde cero y evalúa sus predicciones sobre imágenes reservadas. No usa YOLO ni pesos preentrenados. El objetivo es conectar las [arquitecturas de detección](/posts/deteccion-objetos-one-stage-two-stage-yolo), el [emparejamiento de cajas](/posts/deteccion-objetos-precision-recall-emparejamiento) y el cálculo de [average precision](/posts/deteccion-objetos-average-precision-map) que hemos visto en la serie.

## El problema sintético

Cada imagen tiene `32 × 32` píxeles grises y contiene uno o dos objetos. Hay dos clases: rectángulos horizontales de `8 × 4` píxeles y verticales de `4 × 8`. Los centros siempre coinciden con el centro de una celda de una cuadrícula `4 × 4`; una celda no contiene más de un centro. El fondo tiene un ruido leve.

```text
Imagen 32 × 32            Cuadrícula 4 × 4
┌────────────────┐        ┌────┬────┬────┬────┐
│      ━━━━      │        │    │ ●  │    │    │
│                │        ├────┼────┼────┼────┤
│            ┃   │        │    │    │    │    │
│            ┃   │        ├────┼────┼────┼────┤
│                │        │    │    │    │ ●  │
└────────────────┘        ├────┼────┼────┼────┤
                          │    │    │    │    │
                          └────┴────┴────┴────┘
```

La ilustración es esquemática. En el generador, cada clase tiene siempre el mismo tamaño y los objetos se dibujan con la misma intensidad. Esta regularidad convierte la tarea en una buena práctica para verificar un pipeline, pero en una mala representación de la variedad del mundo real.

## El protocolo antes de mirar test

Fijamos una sola configuración antes de evaluar:

- **Entrenamiento:** 256 imágenes, semilla del generador `41`.
- **Test:** 80 imágenes adicionales, semilla `42`, generadas después del entrenamiento.
- **Modelo y optimización:** semilla `7`, 40 epochs, batch de 32 y Adam con learning rate `0,003`.
- **Selección:** último estado del entrenamiento; no hay selección por validation ni búsqueda de hiperparámetros en este experimento.
- **Evaluación:** AP ilustrativo por clase con IoU `0,50` y 101 niveles de recall, usando todas las puntuaciones generadas.

El script comprueba que no haya imágenes con bytes idénticos entre train y test. Una semilla distinta y esa comprobación no bastan para demostrar generalización amplia: ambos conjuntos proceden del mismo generador y comparten sus reglas. Para un problema real necesitaríamos separar por la unidad apropiada, como pieza, sesión o cámara, y usar imágenes representativas.

## Qué predice la red

La red usa tres bloques de convolución y reducción espacial para producir una salida `4 × 4`. Cada celda devuelve siete valores: uno para presencia del objeto, cuatro para su caja y dos puntuaciones de clase. En este ejemplo, la caja se describe mediante centro relativo a la celda y tamaño relativo a la imagen.

El entrenamiento combina tres pérdidas:

```python
present = target[..., 0].bool()
object_loss = F.binary_cross_entropy_with_logits(
    output[..., 0], target[..., 0], pos_weight=torch.tensor(5.0)
)
box_loss = F.smooth_l1_loss(
    output[..., 1:5][present].sigmoid(), target[..., 1:5][present]
)
class_loss = F.cross_entropy(
    output[..., 5:7][present], target[..., 5:7][present].argmax(-1)
)
loss = object_loss + 5 * box_loss + class_loss
```

El código completo también contempla el caso sin celdas positivas. La pérdida de presencia se calcula para todas las celdas; las pérdidas de caja y clase, solo para las que tienen objeto. El peso `5` es parte de este protocolo didáctico, no un valor recomendado para cualquier detector.

Durante la evaluación, cada celda produce una caja y dos puntuaciones calculadas como presencia por probabilidad de clase. Generamos un candidato por celda y por clase, sin aplicar NMS. Para cada clase ordenamos los candidatos, emparejamos con referencias de la misma imagen a IoU `≥ 0,50` y calculamos AP con 101 niveles de recall. Es una implementación educativa: no incluye las reglas de objetos ignorados, áreas o límites de detecciones del evaluador COCO.

## Qué ocurrió en el test reservado

La pérdida media de entrenamiento bajó de `1,5173` en el primer epoch a `0,000293` en el último. En test obtuvimos:

| Clase | Objetos de referencia | Objetos emparejados a IoU ≥ 0,50 | AP@0,50 ilustrativo | IoU medio de los emparejados |
| --- | ---: | ---: | ---: | ---: |
| Horizontal | 47 | 47 | 1,000 | 0,929 |
| Vertical | 66 | 66 | 1,000 | 0,947 |

La media de los dos AP es `1,000`. Hay `16 × 80 = 1.280` candidatos por clase: que AP sea 1 no significa que todos sean verdaderos positivos. Significa que, bajo esta ordenación y este cálculo, los objetos se recuperaron antes de que los candidatos restantes redujeran la precision en niveles nuevos de recall.

El IoU de la tabla promedia **solo las parejas aceptadas**; no penaliza por sí mismo objetos sin pareja ni falsas alarmas. Aquí se emparejaron todas las referencias, pero esa distinción seguiría siendo necesaria en otro resultado. La [evaluación oficial de COCO](https://cocodataset.org/dataset/detection-eval.htm) define una métrica más completa, con varios umbrales de IoU y reglas adicionales: no llamamos a este resultado «mAP COCO».

Repetimos el entrenamiento en el mismo runtime y obtuvimos un informe de predicciones idéntico byte por byte. Eso confirma la repetición en esas condiciones, no garantiza identidad con otra versión de PyTorch, otro hardware o una configuración diferente.

## Reproducir y comprobar el experimento

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/toy-object-detector) contiene generador, red, pruebas, predicciones y métricas. Necesitas Node, Docker y la imagen CPU fijada por digest en el repositorio. Desde la raíz:

```bash
node packages/convolutional-networks/fetch-runtime.mjs
node packages/toy-object-detector/run.mjs test
node --test packages/toy-object-detector/tests/*.test.mjs
node packages/toy-object-detector/run.mjs run > /tmp/toy-detector.json
node packages/toy-object-detector/evaluate.mjs /tmp/toy-detector.json
```

El contenedor ejecuta el entrenamiento sin red y con el código montado en lectura. Las pruebas comprueban formas de entrada y salida, datos reproducibles, cajas con área positiva y un caso de AP conocido. El informe conserva los hashes de los datasets para identificar la ejecución.

## Por qué no llevaría este resultado a producción

El modelo sabe, por la forma del problema, que solo hay dos tamaños posibles y que todos los centros caen en posiciones fijas. Tampoco se enfrenta a imágenes vacías, objetos de varias escalas, oclusiones realistas o cambios de cámara. La cuadrícula admite como máximo un centro por celda. Una tarea con dos objetos en la misma celda rompe ese supuesto.

El siguiente experimento debería introducir variación de posición, tamaño, fondo y número de objetos, incluyendo imágenes vacías, con un protocolo fijado antes de consultar el nuevo test. Después haría falta un conjunto de imágenes reales autorizado, anotaciones revisadas y una evaluación adecuada al despliegue. El [tutorial oficial de detección de Torchvision](https://docs.pytorch.org/tutorials/intermediate/torchvision_tutorial.html) muestra otro tipo de flujo para ajustar un detector preentrenado con un dataset anotado.

El resultado de hoy verifica que nuestras piezas pueden trabajar juntas en un escenario controlado. Su principal enseñanza es mirar las condiciones del dataset junto a la cifra: el `1,000` describe este experimento, no la capacidad general de detectar objetos.
