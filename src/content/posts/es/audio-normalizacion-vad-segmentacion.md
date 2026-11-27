---
id: "P148-VAD"
title: "Normalización y detección de voz: qué puede y qué no puede decirnos la energía"
published: "2026-11-29T13:00:00Z"
locale: "es"
translationKey: "audio-normalization-vad-segmentation"
slug: "audio-normalizacion-vad-segmentacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P146-PCM", "P148-FILTERS"]
description: "Aplica una regla de energía a un fragmento de voz y un tono, y descubre cómo influyen la normalización y la segmentación."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "vad", "normalizacion", "segmentacion"]
---

Un sistema de transcripción recibe una grabación larga. Antes de enviarla al reconocedor, decide dividirla y procesar solo las partes que parecen contener voz. Si confunde una consonante suave con silencio, puede cortar una palabra; si interpreta música o ruido como voz, procesará segmentos que no corresponden.

La **detección de actividad de voz**, o **VAD** por *voice activity detection*, intenta identificar intervalos con voz. Vamos a construir una regla más simple basada solo en energía para entender un problema fundamental: un sonido suficientemente fuerte no tiene por qué ser una persona hablando.

## Normalizar no elimina ruido

Una normalización por **pico** multiplica todas las muestras por un mismo factor para acercar su máximo absoluto a un valor elegido. Si el pico original es `0,25` y buscamos `0,5`, la ganancia es `2`:

```text
ganancia = pico objetivo / pico original
salida   = entrada × ganancia
```

Si se aplica la misma ganancia a voz y ruido, ambos suben o bajan juntos. En condiciones ideales, sin recorte ni otras operaciones, su relación señal-ruido no mejora por normalizar. Un ruido inicialmente bajo puede hacerse más audible, y una señal prácticamente silenciosa puede recibir una ganancia excesiva si no fijamos límites.

En nuestro ejemplo limitamos la ganancia máxima a `4` y dejamos el silencio exacto sin cambios para evitar dividir entre cero. Si se alcanza ese límite, la salida puede quedarse por debajo del pico objetivo. La normalización por pico tampoco equivale a igualar la sonoridad percibida, y un único pico aislado puede determinar el factor aplicado a toda la grabación.

## Energía por ventanas

Una regla sencilla divide la señal en ventanas y calcula su **RMS**, la raíz de la media de los cuadrados de las muestras. Si el RMS supera un umbral, marca la ventana como activa:

```text
RMS = raíz cuadrada de media(muestra²)
activa = RMS ≥ umbral
```

Esta regla detecta **actividad energética**, no voz en sentido estricto. Una consonante tenue puede quedar por debajo del umbral; una alarma, música o un golpe pueden superarlo. El resultado depende de la escala de entrada, la duración de la ventana y el entorno.

Una VAD práctica puede utilizar otras características o modelos entrenados para distinguir voz y ruido. Incluso así hay que medir sus errores en los idiomas, micrófonos y condiciones previstos. En WebRTC, por ejemplo, la [documentación de su detector](https://webrtc.googlesource.com/src/+/cc5532f95a6ac81b91d9e4b582af27de608d645e/modules/audio_processing/voice_detection.h) describe el compromiso entre evitar cortes de voz y aceptar más ruido.

## Un experimento con voz y un tono que no es voz

El laboratorio toma tres segundos de una narración sintética en español generada previamente con Azure TTS para este blog. La inserta entre los segundos `1` y `4` de una mezcla de seis segundos, añade ruido sintético de baja amplitud durante toda la señal y coloca un tono de `1.000 Hz` entre los segundos `4` y `5`. Sabemos que ese tono añadido no es voz. La narración puede contener pausas dentro de su intervalo: no estamos dando por hecho que cada una de sus ventanas contenga voz.

Escucha la mezcla con el volumen bajo:

<audio controls controlsList="nodownload" preload="metadata" aria-label="Fragmento de voz con ruido bajo seguido de un tono sin voz"><source src="/assets/visuals/audio-vad/mixture.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

![Forma de onda de una mezcla con voz y un tono, seguida de la energía por ventana antes y después de normalizar](/assets/visuals/audio-vad/energy-gate.png)

Calculamos el RMS en ventanas consecutivas de `20 ms` y usamos un umbral fijo de `0,02` sobre muestras normalizadas. En esta ejecución:

| Medida | Resultado |
| --- | ---: |
| Ventanas totales | 300 |
| Ventanas activas antes de normalizar | 101 |
| Ventanas activas después de normalizar | 121 |
| Ventanas del tono sin voz marcadas como activas antes de normalizar | 50 de 50 |

La última fila es un falso positivo conocido **si interpretamos la regla como detector de voz**. No calculamos precision ni recall de voz: no hemos anotado manualmente los límites de todas las palabras, pausas o consonantes. Los valores de actividad no son una evaluación general de VAD.

La normalización llevó el pico de aproximadamente `0,191` a `0,5`, con una ganancia de `2,62`. Mantener el mismo umbral hizo que más ventanas lo superaran, aunque no se añadió voz. Por tanto, un umbral elegido para una escala de entrada no puede trasladarse sin más a otra.

## De ventanas a segmentos

Podemos unir ventanas activas consecutivas para obtener intervalos. En el ejemplo, la regla devuelve diez segmentos antes de normalizar y seis después. No significa que haya diez o seis frases: pequeños cambios de energía dividen intervalos, mientras que el tono puede quedar unido al final de la voz.

Para una aplicación real suele ser útil estudiar varias decisiones:

- Añadir algo de contexto al inicio y al final para reducir el riesgo de cortar sonidos suaves.
- Unir pausas cortas o exigir una duración mínima, teniendo en cuenta que cada regla puede añadir errores o latencia.
- Mantener la correspondencia entre tiempos del audio original y segmentos procesados.
- Definir qué ocurre al final del archivo si queda una ventana parcial.

Nuestro código incluye la ventana parcial y calcula su RMS usando solo las muestras disponibles. Los segmentos usan intervalos de inicio incluido y fin excluido; el fin del último se limita a la duración real. Estas convenciones deben documentarse para poder sincronizar el resultado con una transcripción o vídeo.

## Implementar y comprobar la regla

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-vad) guarda el fragmento utilizado, el hash de entrada, la mezcla, los parámetros y los intervalos. El núcleo de la detección es:

```python
frame = audio[start:end]
rms = np.sqrt(np.mean(frame ** 2))
active = rms >= threshold
```

Las pruebas cubren silencio, límite de ganancia, una última ventana parcial e intervalos generados. Desde la raíz del repositorio de ejemplos, con la imagen del contenedor disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-vad --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_vad.py
```

Para evaluar una VAD de verdad necesitamos un conjunto representativo con intervalos anotados, una definición de voz y reglas claras para las regiones ambiguas. Conviene medir tiempo de voz omitido, falsas alarmas, latencia y cortes de palabras, además de revisar casos por idioma, nivel de ruido y tipo de voz. Un solo fragmento y un tono conocido sirven para ilustrar una limitación, no para elegir un detector de producción.

## Para seguir aprendiendo

- [WebRTC: interfaz de detección de voz](https://webrtc.googlesource.com/src/+/cc5532f95a6ac81b91d9e4b582af27de608d645e/modules/audio_processing/voice_detection.h), sobre decisiones por bloque y sensibilidad.
- [Código, audio y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-vad).
- [Filtros FIR e IIR con ruido sintético](/posts/audio-filtros-fir-iir-convolucion), la entrega anterior.
