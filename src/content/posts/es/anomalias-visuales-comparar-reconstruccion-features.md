---
id: "P141-COMPARISON"
title: "Anomalías visuales: cómo comparar reconstrucción y características sin confundir el resultado"
published: "2026-11-28T11:00:00Z"
locale: "es"
translationKey: "visual-anomaly-reconstruction-feature-comparison"
slug: "anomalias-visuales-comparar-reconstruccion-features"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P141-INTRO", "P137-SPLITS"]
description: "Prepara una comparación reproducible entre un autoencoder y distancias a características preentrenadas, con una prueba sintética."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "anomaly-detection", "autoencoder", "evaluation"]
---

Una reconstrucción que se parece a la entrada no garantiza que la imagen sea normal: un autoencoder también puede reconstruir un defecto. Una distancia grande en el espacio de características tampoco garantiza que haya una avería: quizá la cámara ha cambiado de iluminación.

La forma de decidir si alguna de esas señales sirve es compararlas con datos y un protocolo definidos. En esta entrega prepararemos dos métodos sencillos y probaremos el pipeline con imágenes sintéticas. **No hemos ejecutado la comparación con MVTec AD**: su descarga oficial requiere completar un formulario y el enlace automático que comprobamos devolvió 404.

El [artículo anterior](/posts/anomalias-visuales-mapas-umbral-evaluacion) introduce mapas y umbrales. Aquí nos limitaremos a una puntuación por imagen y a métricas de ordenación; no generaremos máscaras de anomalía ni seleccionaremos un umbral operativo.

## Dos preguntas sobre la misma imagen

La primera estrategia entrena un **autoencoder** solo con imágenes normales. Después calcula la media del error cuadrático entre la entrada y su reconstrucción. Un error mayor se interpreta como una señal de posible anomalía.

La segunda utiliza una red **ResNet-18 preentrenada** para extraer un vector por imagen. Guarda los vectores de entrenamiento normal y calcula la distancia euclídea desde cada imagen de test hasta su vecino normal más cercano. Una distancia mayor se interpreta como señal de posible anomalía.

```text
imágenes normales ──→ entrenar autoencoder ──────────────┐
                                                       ├─→ error de reconstrucción
imagen de test ─────────────────────────────────────────┘

imágenes normales ──→ ResNet-18 ──→ banco de vectores ──┐
                                                       ├─→ distancia al vecino normal
imagen de test ─────→ ResNet-18 ────────────────────────┘
```

Ambos métodos se evalúan sobre las mismas imágenes, pero sus puntuaciones tienen escalas distintas: no tiene sentido comparar directamente `0,02` de error con `5` de distancia. Además, el segundo método utiliza conocimiento preentrenado de ImageNet, mientras que el autoencoder se entrena desde cero. No es una comparación que aísle solo el tipo de puntuación.

Este ejemplo usa un vector global por imagen. **No implementa PatchCore**, que utiliza características de regiones y una memoria de patches; consulta el [artículo original de PatchCore](https://arxiv.org/abs/2106.08265) para sus detalles.

## Fijar las condiciones de la comparación

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-anomaly-comparison) espera una carpeta de categoría con esta estructura:

```text
categoria/
├── train/good/      imágenes normales para entrenar
└── test/
    ├── good/        imágenes normales reservadas
    └── scratch/     ejemplo de carpeta de anomalías
```

Otras carpetas dentro de `test` también se consideran anómalas. El script acepta PNG, comprueba que haya imágenes normales y anómalas en test y rechaza archivos con bytes idénticos entre train y test. Esa comprobación no detecta imágenes casi duplicadas ni relaciones entre capturas.

Las imágenes se convierten a RGB y se redimensionan a `64 × 64`. El autoencoder recibe valores entre `0` y `1`; ResNet recibe además la normalización de canales de sus pesos. Esta resolución es una elección deliberada del laboratorio y **no reproduce la transformación de evaluación estándar de esos pesos**, que usa otro tamaño y recorte según la [documentación de Torchvision](https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.resnet18.html). La resolución y el redimensionado pueden ocultar defectos pequeños.

El autoencoder se entrena durante diez epochs con Adam y error cuadrático medio. La ResNet permanece congelada y su última capa clasificadora se sustituye por identidad para obtener el vector de características. El banco contiene todos los vectores de train; no aplicamos reducción, normalización L2 ni búsqueda aproximada.

```python
model = resnet18(weights=None)
model.load_state_dict(torch.load(weights, map_location='cpu', weights_only=True), strict=True)
model.fc = nn.Identity()
model.eval()

with torch.no_grad():
    bank = torch.cat([model((batch - mean) / std) for batch in train.split(16)])
    features = torch.cat([model((batch - mean) / std) for batch in test.split(16)])
    nearest = torch.cdist(features, bank).min(dim=1).values
```

El código completo comprueba la huella SHA-256 de los pesos oficiales antes de cargarlos y registra huellas de los manifiestos de train y test. Una huella de archivo ayuda a reproducir una entrada; no demuestra por sí sola que las imágenes estén libres de fuga semántica.

## Qué medimos

Para cada método calculamos **AUROC** y **average precision** a nivel de imagen, con puntuaciones mayores para imágenes más sospechosas. AUROC resume la capacidad de ordenar ejemplos positivos por encima de negativos a través de distintos umbrales; average precision resume una curva precision-recall y depende también de la proporción de positivos en el conjunto.

Estas métricas de imagen no indican dónde está el defecto. Tampoco eligen un umbral de alarma ni dicen cuántas falsas revisiones producirá un sistema en un turno. Para eso harían falta validación representativa, un umbral fijado antes del test y un análisis de errores. Las máscaras de MVTec permitirían plantear además una evaluación espacial, pero este laboratorio todavía no la implementa.

## Una prueba de funcionamiento, no un benchmark

Creamos una muestra artificial de 12 imágenes normales de entrenamiento y 12 de test: seis normales y seis con un rectángulo brillante añadido. Los dos métodos dieron AUROC y average precision de `1,0` en esa muestra. La anomalía es deliberadamente evidente y hay muy pocos ejemplos: el resultado comprueba que el pipeline puede leer datos, entrenar, puntuar y calcular métricas; **no demuestra que los métodos sean equivalentes ni que funcionen con defectos reales**.

Las pruebas unitarias comprueban dimensiones del autoencoder, distancias conocidas, orden de archivos y que AUROC rechace un conjunto sin ambas clases. Desde la raíz del repositorio, con Node, Python con Pillow para crear la muestra y Docker:

```bash
node packages/convolutional-networks/fetch-runtime.mjs
node packages/visual-anomaly-comparison/run.mjs test
python3 packages/visual-anomaly-comparison/make-fixture.py /tmp/anomaly-fixture-new
curl -fL https://download.pytorch.org/models/resnet18-f37072fd.pth -o /tmp/resnet18-f37072fd.pth
node packages/visual-anomaly-comparison/run.mjs compare /tmp/anomaly-fixture-new /tmp/resnet18-f37072fd.pth > /tmp/anomaly-report.json
```

El generador se niega a sobrescribir una carpeta existente. El contenedor monta los datos y pesos en lectura y ejecuta la comparación sin red. El resultado incluye puntuaciones individuales y metadatos; no guarda ni distribuye imágenes de MVTec.

## La misma AUROC puede producir alertas distintas

El informe sintético conserva seis puntuaciones normales y seis anómalas para el método de características. En esa captura, todas las anómalas están por encima de las normales. Si multiplicamos **todas** las puntuaciones por tres, su orden no cambia y la AUROC sigue siendo `1,0`.

Ahora apliquemos a ambas escalas la regla ilustrativa `score ≥ 10`:

| Puntuaciones de la misma captura | AUROC | Anomalías detectadas | Normales marcadas como anomalía |
| --- | ---: | ---: | ---: |
| Originales | 1,0 | 6 de 6 | 0 de 6 |
| Multiplicadas por 3 | 1,0 | 6 de 6 | 6 de 6 |

La diferencia no implica que el segundo modelo sea peor: no hemos cambiado de modelo ni de ordenación, solo de escala. El problema es reutilizar el número `10` sin transformar el umbral junto con la puntuación. Si también multiplicásemos el umbral por tres, las decisiones serían las mismas. Un resultado de AUROC no determina por sí solo cuántas alertas habrá con un umbral numérico concreto.

El script [score-scale.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/visual-anomaly-comparison/score-scale.mjs) lee las puntuaciones ya guardadas y calcula la AUROC mediante comparaciones entre cada par positivo-negativo, dando medio acierto a los empates. No vuelve a ejecutar los modelos:

```bash
node packages/visual-anomaly-comparison/score-scale.mjs
node --test packages/visual-anomaly-comparison/tests/score-scale.test.mjs
```

El umbral `10` se ha elegido **después de observar esta captura** para ilustrar el efecto; no es un umbral operativo ni una evaluación independiente. Para fijar uno de verdad habría que utilizar datos de validación apropiados, congelar tanto el preprocesado como la escala de la puntuación y evaluar después el conjunto de test reservado. Seis imágenes normales son insuficientes para caracterizar una tasa baja de falsas alarmas en una fábrica. La [documentación de AUROC de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.roc_auc_score.html) describe la métrica basada en puntuaciones.

## Qué falta para ejecutar MVTec AD

La [página oficial de MVTec AD](https://www.mvtec.com/research-teaching/datasets/mvtec-ad) solicita un formulario de descarga y declara la licencia **CC BY-NC-SA 4.0**, con uso no comercial. El proyecto [Anomalib indica que sus descargas automáticas de MVTec están temporalmente deshabilitadas](https://github.com/open-edge-platform/anomalib); el enlace directo antiguo que comprobamos respondió 404. Estas condiciones pueden cambiar, así que hay que revisarlas de nuevo antes de descargar o redistribuir materiales.

Con una copia obtenida conforme a sus condiciones, el mismo comando `compare` puede recibir la carpeta local de una categoría en lugar de la muestra sintética. Antes de interpretar el resultado hay que fijar la categoría, comprobar la estructura y las anotaciones, documentar los pesos y considerar si los datos pueden utilizarse para el propósito previsto.

El siguiente paso sería ejecutar y verificar esa comparación con la copia autorizada, añadir evaluación espacial si la tarea lo requiere y revisar errores por tipo de defecto. Hasta entonces, este artículo describe un protocolo preparado y probado con datos artificiales, no resultados del benchmark.
