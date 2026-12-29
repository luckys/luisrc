---
id: "P155-TRACKING"
title: "Seguimiento de objetos en vídeo: asociaciones, identidades y oclusiones"
published: "2026-11-29T20:00:00Z"
locale: "es"
translationKey: "video-object-tracking-identities-occlusion"
slug: "seguimiento-objetos-video-identidades-oclusiones"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P139", "P154-VIDEO"]
description: "Sigue dos objetos sintéticos con predicción de movimiento y asignación, y observa cómo una oclusión puede cambiar sus IDs."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["video", "tracking", "kalman", "vision-artificial"]
---

Un detector localiza una persona en cada fotograma, pero devuelve una lista nueva de cajas cada vez. ¿Cómo sabemos que la persona de la izquierda en un fotograma es la misma que aparece detrás de una columna un instante después? El detector aporta observaciones; el **tracking** intenta mantener una identidad temporal a través de ellas.

Vamos a seguir dos objetos sintéticos que se cruzan. Ocultaremos deliberadamente la detección de uno durante tres fotogramas y compararemos dos políticas para conservar su pista. Las posiciones y etiquetas del ejemplo son conocidas, de modo que podemos comprobar qué ID se asigna al reaparecer.

## De detecciones a pistas

Una **detección** describe una observación en un instante, normalmente una caja, una clase y una puntuación. Una **pista** o *track* agrupa observaciones que el sistema considera del mismo objeto a lo largo del tiempo. Su ID es local al seguimiento: no identifica por sí solo a una persona real.

```text
fotograma t → detecciones ─┐
pistas anteriores → predecir posición ─┼→ asociar → actualizar pistas
                                       └→ crear, mantener o eliminar pistas
```

Para asociar se pueden combinar señales como distancia entre centros, **IoU** de cajas, clase o similitud de apariencia. Cada una tiene límites: dos objetos pueden cruzarse, una caja puede cambiar de tamaño y una característica visual puede variar con la luz. La [entrega sobre IoU](/posts/datasets-visuales-intersection-over-union-iou) explica cómo medir solapamiento entre cajas.

## Un cruce con una detección ausente

El laboratorio genera `24` fotogramas con dos objetos que se mueven en sentidos opuestos. El objeto B no entrega detección en los fotogramas `15`, `16` y `17`; al llegar el `18`, vuelve a aparecer. La ausencia está introducida por el código para simular una oclusión: **no ejecutamos un detector sobre imágenes reales**.

![Animación de dos objetos sintéticos: a la izquierda se elimina una pista al faltar una detección; a la derecha se conserva durante tres fotogramas](/assets/visuals/synthetic-tracking/tracking.gif)

Las letras A y B y los colores representan la referencia sintética para poder leer el experimento. El tracker recibe únicamente coordenadas, no esas letras ni los colores. El bloque gris marca la detección de B que hemos ocultado; los IDs se muestran cuando hay detección asignada. La animación utiliza `250 ms` por fotograma para facilitar la observación y no pretende representar la tasa de una cámara real.

Comparamos dos configuraciones del mismo algoritmo:

| Política | Detecciones consecutivas ausentes que tolera | Cambios de ID observados para A | Para B |
| --- | ---: | ---: | ---: |
| Sin memoria | 0 | 0 | 1 |
| Con memoria | 3 | 0 | 0 |

Sin memoria, la pista de B se elimina al primer fotograma ausente y su siguiente detección recibe otro ID. Con memoria de tres fotogramas, la pista permanece disponible y se vuelve a asociar en este caso. El contador compara el ID de cada objeto entre sus detecciones observadas consecutivas, saltando los tres fotogramas sin detección. Es una medida definida para este ejemplo, **no un cálculo estándar de ID switches de un benchmark MOT**.

Conservar pistas durante más tiempo no siempre mejora el resultado: una predicción puede alejarse del objeto o asociarse con otro. El resultado depende de la velocidad, la incertidumbre, la duración de la oclusión y las demás señales de asociación.

## Predecir movimiento con un filtro de Kalman

El ejemplo usa un estado sencillo con posición y velocidad en dos ejes: `[x, y, vx, vy]`. En cada fotograma el **filtro de Kalman** predice una posición suponiendo velocidad aproximadamente constante. Cuando se asocia una detección, actualiza el estado con esa observación y con la incertidumbre representada por su matriz de covarianza.

La predicción no conoce el futuro. Si un objeto gira, se detiene o queda oculto mucho tiempo, el modelo puede fallar. Tampoco hemos calibrado aquí las matrices de incertidumbre con datos reales: sus valores están fijados para una secuencia didáctica de movimiento lineal.

## Elegir asociaciones con Hungarian matching

Para cada pista prevista y detección calculamos una distancia euclídea entre centros. Las distancias forman una matriz de costes. Usamos `linear_sum_assignment` de SciPy para buscar una asignación de coste mínimo y descartamos parejas que superan un límite de `15` unidades de la escena.

Una distancia pequeña no demuestra identidad: en un cruce dos objetos pueden estar muy cerca. Tampoco todos los trackers usan la misma función de coste. El algoritmo de asignación resuelve el problema que le damos; si los costes o las restricciones no representan bien la situación, puede elegir asociaciones equivocadas.

Por ejemplo, imaginemos estas distancias entre dos pistas previstas y dos detecciones, todas dentro del límite permitido:

| Distancia | Detección 1 | Detección 2 |
| --- | ---: | ---: |
| Pista A | 1 | 2 |
| Pista B | 2 | 4 |

Si asignamos primero la detección más cercana a A, elegimos la detección 1 con coste `1`. Entonces B debe quedarse con la detección 2, con coste `4`: la suma es `5`. En cambio, asignar la detección 2 a A y la 1 a B cuesta `2 + 2 = 4`. La segunda combinación tiene un coste total menor, aunque no empareja A con su detección más cercana. Cada detección se usa como máximo una vez.

Este ejemplo ilustra la decisión global; no afirma que la segunda combinación conserve necesariamente las identidades reales. Para eso necesitaríamos información de referencia, que el tracker no conoce. Una matriz de distancias es solo una forma de expresar qué asociaciones parecen plausibles.

```python
distances = np.linalg.norm(predicted[:, None, :] - detections[None, :, :], axis=2)
cost = np.where(distances <= gate, distances, 1e6)
track_indices, detection_indices = linear_sum_assignment(cost)
```

En el código, `gate` es la distancia máxima admitida y `1e6` penaliza las parejas fuera de ese límite para esta escena pequeña. El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/synthetic-tracking) descarta después las parejas fuera del límite, actualiza las pistas asociadas y crea IDs para detecciones sin pareja. Esa penalización depende de la escala de los costes: no es una constante universal para cualquier número de objetos o función de coste. En un sistema más general conviene formular explícitamente las asociaciones prohibidas y las opciones de dejar pistas o detecciones sin pareja.

## Qué aporta ByteTrack

Un detector puede asignar puntuaciones bajas a objetos parcialmente ocultos. **ByteTrack** propone aprovechar también detecciones de baja puntuación en una segunda asociación con pistas existentes, en lugar de descartarlas todas desde el principio. La similitud con las pistas ayuda a distinguir algunas detecciones útiles del fondo; no garantiza recuperar todos los objetos ni elimina los falsos positivos.

Nuestro laboratorio **no implementa ByteTrack**: no tiene puntuaciones de detector ni una segunda fase de asociación. La comparación anterior estudia únicamente la retención de pistas con detecciones sintéticas conocidas. El [proyecto original de ByteTrack](https://github.com/FoundationVision/ByteTrack) describe su método y sus requisitos.

## Medir seguimiento va más allá de contar cambios

En un conjunto anotado podemos estudiar detecciones omitidas, falsas alarmas y asociaciones entre identidades. **IDF1** utiliza una correspondencia global entre identidades de referencia y predichas para combinar precision y recall de identidad. **HOTA** integra aspectos de detección y asociación y se evalúa siguiendo un protocolo que considera umbrales de localización. Sus definiciones son más completas que el contador local de este artículo.

Antes de comparar métricas hay que fijar cómo se emparejan cajas con referencia, qué ocurre durante oclusiones, qué clases se incluyen y qué protocolo o implementación se usa. Un ID que cambia una vez en una secuencia corta puede tener consecuencias distintas a una pista que alterna identidades continuamente.

### Ver la continuidad de identidad en el informe

El informe sintético ya indica qué ID recibió cada detección de A y B. Podemos usar esa información conocida para construir una tabla de coincidencias a lo largo de toda la secuencia:

| Configuración | Referencia A con ID 1 | Referencia B con ID 2 | Referencia B con ID 3 |
| --- | ---: | ---: | ---: |
| Sin memoria | 24 fotogramas | 15 | 6 |
| Con memoria | 24 fotogramas | 21 | 0 |

En la primera configuración, asignar globalmente `1 → A` y `2 → B` conserva `24 + 15 = 39` coincidencias. El ID 3 representa a B en otros seis fotogramas, pero no puede asociarse también a B en una asignación uno a uno. Con memoria se conservan `24 + 21 = 45` coincidencias. B no tiene detección en los tres fotogramas de la oclusión en ninguna de las dos configuraciones.

Para ilustrar un cálculo de identidad, supongamos que la referencia anota **ambos objetos en los 24 fotogramas**, incluidos los tres en los que B está oculto. Hay entonces `48` anotaciones de referencia y `45` detecciones emitidas. Tras la asignación global obtenemos:

| Configuración | Coincidencias de identidad | Referencias sin coincidencia global | Predicciones sin coincidencia global | F1 ilustrativo |
| --- | ---: | ---: | ---: | ---: |
| Sin memoria | 39 | 9 | 6 | 83,9 % |
| Con memoria | 45 | 3 | 0 | 96,8 % |

La fórmula de esta demostración es `2 × coincidencias / (anotaciones de referencia + predicciones)`. Los seis fotogramas con el ID 3 generan tanto referencias como predicciones sin correspondencia **de identidad**; no significa que haya seis cajas inventadas. La diferencia restante procede de las tres detecciones ausentes. Si el protocolo no anotara B durante la oclusión, cambiaría el denominador y las cifras.

El código enumera las correspondencias uno a uno y lee directamente el informe existente:

```bash
python3 packages/synthetic-tracking/identity_overlap.py
python3 -m unittest discover -s packages/synthetic-tracking -p 'test_identity_overlap.py' -v
```

Esto ayuda a entender la idea de IDF1, pero **no es una puntuación oficial MOT**. Aquí conocemos de antemano qué objeto originó cada detección, no hay falsas detecciones de fondo y no se evalúan cajas ni umbrales de IoU. El informe tampoco emite una predicción durante los fotogramas ocultos. En un conjunto real, la [implementación de métricas de identidad de TrackEval](https://github.com/JonathonLuiten/TrackEval/blob/master/trackeval/metrics/identity.py) realiza el cálculo con las reglas y datos del protocolo. La tabla anterior no mide HOTA ni permite comparar trackers reales.

## Reproducir el ejemplo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/synthetic-tracking) genera la animación y el informe con las asignaciones de cada fotograma. Las pruebas comprueban la desaparición de una pista sin memoria y la recuperación de B con la configuración de tres fotogramas.

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$PWD/packages:/work" -w /work/synthetic-tracking --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_tracking.py
```

Para evaluar un sistema real harían falta vídeos etiquetados con múltiples trayectorias, cruces, cámaras, iluminación y duraciones de oclusión. El ejemplo sintético permite razonar sobre una decisión concreta, no estimar el rendimiento en esos escenarios.

## Para seguir aprendiendo

- [SciPy: `linear_sum_assignment`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.linear_sum_assignment.html), sobre el problema de asignación.
- [ByteTrack](https://github.com/FoundationVision/ByteTrack), para consultar el método de asociación de detecciones.
- [HOTA: A Higher Order Metric for Evaluating Multi-Object Tracking](https://arxiv.org/abs/2009.07736), sobre evaluación conjunta de detección y asociación.
- [Código y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/synthetic-tracking).
