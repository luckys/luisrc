---
id: "P151-DIARIZATION"
title: "Diarización de voz: quién habla, cuándo y qué ocurre si se solapan"
published: "2026-11-29T16:00:00Z"
locale: "es"
translationKey: "speaker-diarization-overlap-alignment"
slug: "diarizacion-hablantes-solapamiento-alineacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P111", "P150-ASR"]
description: "Analiza un diálogo sintético con dos voces, un solapamiento y una agrupación limitada a un hablante por ventana."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "diarizacion", "alineacion", "hablantes"]
---

Una transcripción contiene la frase «vamos a revisarlo», pero no indica quién la dijo. En una conversación, saber qué persona habló y cuándo puede ser tan importante como reconocer las palabras. El problema se complica cuando dos voces se oyen al mismo tiempo.

La **diarización de hablantes** intenta dividir el audio en intervalos y agrupar los que pertenecen a una misma voz dentro de la grabación. Para entender sus límites construiremos un diálogo ficticio con dos voces sintéticas, un solapamiento conocido y una agrupación que solo admite una etiqueta por ventana.

## Voz, hablante e identidad son preguntas diferentes

Una **VAD** estima dónde hay voz o actividad que se parece a voz. La diarización añade una pregunta: qué intervalos parecen proceder de un mismo hablante. El **reconocimiento de voz** intenta convertir lo dicho en texto, como vimos en la [entrega anterior](/posts/asr-reconocimiento-voz-wer-ruido).

```text
audio → detectar regiones con voz → representar fragmentos → agrupar hablantes
  └──────────────────────────────→ reconocer palabras y estimar tiempos
                                      ↓
                         combinar texto, tiempos y hablantes
```

Es una representación de posibles etapas, no una arquitectura obligatoria. Algunos sistemas resuelven varias a la vez. Un error de VAD puede eliminar voz antes de agruparla; un error de tiempo puede asignar una palabra al turno equivocado.

Las etiquetas `A` y `B` son identificadores locales. La diarización puede decir «esta voz se parece a la de otro fragmento» sin saber el nombre de la persona. Un **speaker embedding** suele ser un vector aprendido para representar características de voz y facilitar comparaciones, pero no es una identidad personal infalible: canal, ruido, idioma, duración y voces parecidas pueden afectar al resultado.

## Un diálogo fabricado para observar el solapamiento

Generamos tres clips con dos voces de eSpeak NG. Los colocamos en una pista mono a `8 kHz`:

| Clip | Voz sintética | Intervalo insertado |
| --- | --- | --- |
| Primera intervención | A | 0,400–2,577 s |
| Respuesta | B | 1,800–4,047 s |
| Última intervención | A | 4,447–6,168 s |

Los intervalos son las posiciones de los **clips completos**, que pueden incluir pausas o silencio. No son una anotación manual precisa de cada sílaba. Los dos primeros clips se mezclan entre `1,800` y `2,577 s`. En las cuatro ventanas cuyos centros caen dentro de ese intervalo, la energía RMS aislada de cada fuente supera el umbral usado por el ejemplo. Esto confirma que ambas fuentes aportan señal en esas ventanas; no equivale a una anotación fonética.

Escucha el diálogo a volumen bajo. Las voces son artificiales y el solapamiento es intencional:

<audio controls controlsList="nodownload" preload="metadata" aria-label="Diálogo de dos voces sintéticas con solapamiento"><source src="/assets/visuals/audio-diarization/dialogue.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

![Forma de onda y posiciones de los turnos sintéticos, con etiquetas asignadas por ventana](/assets/visuals/audio-diarization/diarization.png)

Las barras indican los intervalos insertados de A y B. Los puntos muestran una etiqueta asignada al centro de cada ventana activa; no son límites exactos de palabras ni segmentos completos de voz.

## Una agrupación deliberadamente limitada

Dividimos la mezcla en ventanas de `0,4 s` con un avance de `0,2 s`. Marcamos actividad con un umbral RMS y calculamos la media de 13 MFCC por ventana. Después estandarizamos las características de las ventanas activas del propio diálogo y aplicamos **K-means con dos grupos**.

Estos vectores son características acústicas sencillas, **no speaker embeddings entrenados**. El número de grupos se fija en dos porque conocemos el ejemplo; un sistema real puede no conocer el número de hablantes. Además, K-means devuelve etiquetas arbitrarias, como `0` y `1`. Para colorear la figura elegimos la correspondencia con `A` y `B` usando los intervalos de referencia sin solapamiento de este mismo diálogo. Ese mapeo utiliza información de referencia y sirve solo para la ilustración: no demuestra que el sistema sepa identificar a nadie.

En las cuatro ventanas cuyos centros están dentro de la zona solapada, la regla detectó actividad y asignó **una única etiqueta**. Por diseño no puede representar simultáneamente A y B, aunque las dos fuentes contribuyen a esas ventanas. Fuera del solapamiento también puede equivocarse o no marcar actividad; no calculamos una accuracy de hablante porque las barras de referencia incluyen silencios y no son anotaciones precisas de voz.

La elección de ventana también importa. Una ventana puede incluir partes de dos turnos aunque su centro caiga fuera del intervalo solapado. Acortarla da más localización temporal, pero deja menos audio para representar cada voz. El umbral RMS puede confundir ruido con actividad o dejar fuera voz tenue, como vimos en el [ejemplo de VAD por energía](/posts/audio-normalizacion-vad-segmentacion).

## Cómo se calculan las etiquetas del ejemplo

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-diarization) guarda las voces sintéticas, las posiciones de inserción, la mezcla, las ventanas y la figura. La parte de agrupación tiene esta estructura:

```python
active = rms >= threshold
scaled = StandardScaler().fit_transform(mfcc_means[active])
clusters = KMeans(n_clusters=2, random_state=42, n_init=10).fit_predict(scaled)
```

Agrupar no descubre automáticamente nombres ni garantiza que cada grupo corresponda a un hablante. En un sistema real podríamos utilizar embeddings y técnicas de agrupación diseñadas para voz, detectar solapamientos y permitir varias etiquetas al mismo tiempo. Cada una de esas decisiones necesita evaluación con datos adecuados.

Desde la raíz del repositorio de ejemplos, con la imagen de contenedor disponible:

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" -e MPLCONFIGDIR=/tmp/matplotlib \
  -v "$PWD/packages:/work" -w /work/audio-diarization --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_diarize.py
```

La prueba comprueba la construcción y los límites de los intervalos sintéticos. No valida calidad de diarización sobre conversaciones reales.

## Alinear palabras no es reconocerlas

La **alineación forzada** parte de un audio y de un texto proporcionado para estimar dónde encajan sus palabras o unidades acústicas. A diferencia de ASR, no parte de una transcripción desconocida que deba descubrir por completo. Si el texto proporcionado es incorrecto, faltan palabras o hay voces solapadas, el alineador puede producir tiempos erróneos aunque devuelva una salida con aspecto ordenado.

Para atribuir palabras a hablantes, una aplicación puede combinar los tiempos estimados con los turnos de diarización. Debe definir qué hacer con una palabra que cruza un cambio de turno o cae en un solapamiento. Las marcas temporales son estimaciones, no límites físicos exactos. En este laboratorio **no ejecutamos un alineador ni calculamos tiempos por palabra**: el texto usado para generar los clips y sus posiciones de inserción son datos de construcción, no un resultado de forced alignment.

## Qué medir antes de confiar en el sistema

Una evaluación necesita conversaciones con referencias revisadas y una política explícita para pausas, bordes y solapamientos. La **diarization error rate** suele descomponer errores en voz omitida, falsas alarmas y confusión de hablante, pero su valor depende del protocolo: por ejemplo, si se excluyen regiones de solapamiento o se permite un margen alrededor de los cambios de turno. Dos cifras no son comparables sin conocer esas opciones.

Conviene revisar también segmentos cortos, cambios rápidos, múltiples micrófonos, ruido y voces que el sistema no ha visto antes. Y si una aplicación pretende relacionar una voz con una persona real, entra en un problema adicional de identificación que requiere sus propios datos, permisos y controles. Las etiquetas locales del ejemplo no resuelven esa identidad.

## Para seguir aprendiendo

- [pyannote.audio: pipeline de diarización](https://github.com/pyannote/pyannote-audio/blob/main/src/pyannote/audio/pipelines/speaker_diarization.py), para ver opciones de evaluación y componentes de un sistema real.
- [Código, diálogo sintético y resultados](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-diarization).
- [Cómo se mide la diarización](/posts/diarizacion-der-calcular-interpretar-errores), para calcular e interpretar la DER paso a paso.
