---
id: "P154-VIDEO"
title: "Vídeo digital: fotogramas, codecs, GOP y marcas de tiempo"
published: "2026-11-29T19:00:00Z"
locale: "es"
translationKey: "digital-video-codecs-gop-timestamps"
slug: "video-digital-codecs-gop-timestamps"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P006", "P135"]
description: "Genera un vídeo sintético y compara bitrate, keyframes, tipos de fotograma y tiempos con FFmpeg."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["video", "ffmpeg", "h264", "codecs"]
---

Un vídeo se ve pixelado al transmitirlo con poco ancho de banda. Otro ocupa más espacio de lo esperado y, sin embargo, permite saltar con más frecuencia a posiciones cercanas. Para entender estas diferencias necesitamos separar el contenido, su compresión y la forma en que se organizan sus tiempos.

En este laboratorio generaremos una secuencia sintética, la codificaremos con tres configuraciones H.264 y extraeremos un fotograma de cada una. Las cifras describen esta secuencia y este codificador; no son una tabla universal de calidad para cualquier vídeo.

## Fotogramas, resolución y FPS

Un vídeo puede entenderse como una secuencia de imágenes o **frames**. La **resolución** indica las dimensiones de cada imagen en píxeles; la **tasa de fotogramas** o **FPS** describe cuántos se presentan por segundo, o una tasa media según el flujo.

Nuestro ejemplo tiene `320 × 180` píxeles, `24 FPS` constantes y cuatro segundos: `96` fotogramas. Duplicar los FPS o la resolución cambia la cantidad de información que debe procesarse, pero no determina por sí solo el tamaño final. El contenido, el movimiento, el codec y la configuración también influyen.

No todos los vídeos tienen una tasa constante. Con **variable frame rate**, los intervalos entre presentaciones pueden variar, así que multiplicar duración por un FPS medio no siempre describe con precisión los tiempos de cada fotograma.

## Contenedor y codec no son lo mismo

El **codec** define cómo se codifica y decodifica el vídeo. **H.264/AVC** y **H.265/HEVC** son estándares de compresión distintos; sus implementaciones, configuraciones, compatibilidad y costes de procesamiento varían. Una comparación justa necesita el mismo contenido y condiciones de codificación y reproducción documentadas.

El **contenedor**, como MP4 o Matroska, organiza pistas de vídeo, audio, subtítulos y metadatos junto con su información temporal. Un archivo `.mp4` no indica por sí solo qué codec usa cada pista. En el ejemplo usamos un contenedor MP4 con una pista H.264 codificada por `libx264`, sin audio.

El **bitrate** expresa bits por unidad de tiempo. Un objetivo de bitrate puede guiar el codificador, pero el promedio medido no tiene por qué coincidir exactamente, especialmente en un clip corto y con una estrategia de tasa variable. El tamaño del archivo también incluye estructura del contenedor y otros datos, no solo los bits de la pista de vídeo.

## I, P, B y GOP

La compresión de vídeo puede aprovechar semejanzas entre imágenes cercanas. De forma simplificada:

- Un fotograma **I** utiliza predicción dentro de la propia imagen codificada.
- Un fotograma **P** puede usar información de otros fotogramas como referencia.
- Un fotograma **B** puede utilizar referencias en más de una dirección temporal, según el codec y la configuración.

Una secuencia de imágenes codificadas suele organizarse en **groups of pictures** o **GOP**. Los **keyframes** ofrecen puntos de acceso para iniciar o reanudar la decodificación bajo las condiciones del flujo. Un fotograma I y un punto de acceso aleatorio no son términos intercambiables en todos los codecs y configuraciones: también importan las referencias y los datos necesarios para decodificar.

```text
presentación:  I  B  B  P  B  B  P ... I
               ↑                         ↑
            keyframe                 siguiente keyframe
```

El diagrama es ilustrativo, no una regla que todos los codificadores sigan. Keyframes más frecuentes pueden facilitar ciertos saltos y limitar la distancia hasta un punto de acceso, pero también cambian el coste de compresión. El efecto exacto depende del contenido y del control de bitrate.

## Tres versiones de la misma secuencia

Generamos con FFmpeg una fuente `testsrc2` sin pérdida intermedia y codificamos tres archivos. Los dos primeros comparten un GOP máximo de `48` fotogramas; el tercero usa `12`. Las tres versiones permiten hasta dos B-frames y desactivan la inserción de cortes de escena para este experimento.

| Versión | Bitrate objetivo | GOP máximo | Keyframes observados | Tamaño MP4 | Bitrate medio de vídeo |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baja | 70 kbit/s | 48 | 2 | 39.964 bytes | 76.298 bit/s |
| Alta | 900 kbit/s | 48 | 2 | 351.073 bytes | 698.516 bit/s |
| GOP corto | 900 kbit/s | 12 | 8 | 366.086 bytes | 728.430 bit/s |

Los bitrate de la tabla proceden de la pista de vídeo según `ffprobe`; los tamaños son del archivo MP4 completo. Los objetivos se expresan en miles de bits por segundo y los valores medidos son promedios de este clip corto. No se configuró una salida de bitrate constante garantizado.

Los keyframes observados aparecen en los índices `0` y `48` con el GOP de 48; con el GOP de 12 aparecen en `0, 12, 24, 36, 48, 60, 72 y 84`. En esta ejecución, el archivo de GOP corto ocupa más que el de GOP largo al compartir el objetivo de 900 kbit/s. No podemos convertir esa diferencia concreta en una regla cuantitativa para otras secuencias.

## Observa la diferencia de codificación

Estos vídeos son sintéticos y no contienen sonido. Puedes reproducirlos o comparar el fotograma `48`, correspondiente a los `2 s` en esta secuencia de 24 FPS.

**Objetivo de 70 kbit/s:**

<video controls controlsList="nodownload" preload="metadata" playsinline width="480" aria-label="Vídeo sintético H.264 con objetivo de 70 kilobits por segundo"><source src="/assets/visuals/video-fundamentals/low.mp4" type="video/mp4" /><source src="/assets/visuals/video-fundamentals/low-fallback.webm" type="video/webm" />Tu navegador no admite la reproducción de vídeo.</video>

**Objetivo de 900 kbit/s:**

<video controls controlsList="nodownload" preload="metadata" playsinline width="480" aria-label="Vídeo sintético H.264 con objetivo de 900 kilobits por segundo"><source src="/assets/visuals/video-fundamentals/high.mp4" type="video/mp4" /><source src="/assets/visuals/video-fundamentals/high-fallback.webm" type="video/webm" />Tu navegador no admite la reproducción de vídeo.</video>

Si el navegador no admite H.264, el reproductor ofrece una copia alternativa WebM/VP9 transcodificada desde cada MP4. Esa segunda compresión puede introducir diferencias adicionales; la tabla, el fotograma y PSNR corresponden a los MP4 originales.

![Comparación del mismo fotograma sintético codificado con objetivos de 70 y 900 kilobits por segundo](/assets/visuals/video-fundamentals/frame-comparison.png)

Para complementar la inspección visual, calculamos **PSNR** frente a la fuente intermedia sin pérdida, alineando ambas secuencias por número de fotograma y base de tiempo. El promedio informado por FFmpeg fue aproximadamente `29,28 dB` para la versión baja y `56,37 dB` para la alta. PSNR resume error numérico; no equivale a una valoración humana ni captura todos los artefactos perceptuales. La imagen sintética también es muy distinta de una película o una videollamada.

## PTS y DTS: presentar no siempre es decodificar

El **presentation timestamp** (**PTS**) indica cuándo debe presentarse una muestra; el **decoding timestamp** (**DTS**) indica cuándo debe decodificarse. Con referencias entre fotogramas, el orden de decodificación puede diferir del orden de presentación.

En los primeros paquetes de la versión de GOP 48, `ffprobe` informa, en segundos, pares aproximados `PTS/DTS` de `0/−0,083`, `0,125/−0,042` y `0,042/0`. El orden de los PTS de esos paquetes no es creciente, mientras que el decodificador necesita recibir y procesar referencias en el orden adecuado. Estos valores negativos de DTS aparecen en esta codificación concreta; no debemos asumir que todos los contenedores y herramientas los representarán de igual modo.

La **time base** indica la unidad en la que se expresan los timestamps enteros de una pista. Cuando combinamos audio y vídeo o convertimos formatos, es necesario respetar esas unidades, los offsets y las reglas de sincronización. Ordenar paquetes simplemente por PTS o igualar PTS y DTS puede romper un flujo con reordenación.

### Seguir el reordenamiento con los datos del archivo

El MP4 de bitrate alto conserva una base temporal de `1/12288 s`. `ffprobe` muestra estos primeros paquetes en el orden en que los entrega el contenedor:

| Paquete | PTS entero | DTS entero | PTS en segundos |
| --- | ---: | ---: | ---: |
| 1 | 0 | −1024 | 0 |
| 2 | 1536 | −512 | 0,125 |
| 3 | 512 | 0 | 0,041667 |
| 4 | 1024 | 512 | 0,083333 |

El segundo paquete tiene un PTS posterior al tercero y al cuarto. Al consultar los **fotogramas decodificados**, los primeros PTS aparecen como `0, 512, 1024, 1536`, con tipos `I, B, B, P`. Esto permite observar en este archivo la diferencia entre el orden de los datos comprimidos y el orden de presentación; no debemos asumir que cualquier formato tiene siempre una correspondencia de un paquete por fotograma.

La conversión usa la base de tiempo, no los FPS como si fueran la unidad del timestamp. Por ejemplo, `1536 × 1/12288 = 1/8 s`. Entre dos fotogramas consecutivos de esta secuencia hay `512` unidades, es decir, `512/12288 = 1/24 s`. Los DTS negativos indican posiciones en la escala temporal del flujo, no una medición de tiempo real transcurrido antes de pulsar «reproducir». La [referencia de `AVPacket`](https://ffmpeg.org/doxygen/trunk/structAVPacket.html) documenta estas marcas en unidades de la base temporal del stream y señala que pueden no estar disponibles.

El laboratorio consulta el MP4 archivado, sin volver a codificarlo:

```bash
python3 packages/video-fundamentals/timestamp_trace.py
python3 -m unittest discover -s packages/video-fundamentals -p 'test_timestamp_trace.py' -v
```

Las pruebas contrastan los primeros valores, los tipos de fotograma y los 96 fotogramas decodificados de **este archivo**. No demuestran que todos los vídeos tengan PTS crecientes, DTS negativos o una base de tiempo de `1/12288`.

## Reproducir el laboratorio

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/video-fundamentals) genera la fuente, codifica los archivos, consulta frames y paquetes con `ffprobe`, extrae el fotograma 48 y guarda un informe. Una de las operaciones de extracción es:

```bash
ffmpeg -i high.mp4 -vf 'select=eq(n\,48)' -vsync 0 -frames:v 1 frame48.png
```

Las pruebas vuelven a consultar los 96 fotogramas y comprueban los índices de keyframe y los tamaños frente al informe. Se necesitan FFmpeg con `libx264` y `libvpx-vp9`, y Pillow para generar la figura; el resultado exacto puede cambiar entre versiones y configuraciones del codificador.

## Para seguir aprendiendo

- [FFmpeg: documentación de `ffprobe`](https://ffmpeg.org/ffprobe.html), para inspeccionar streams, paquetes y fotogramas.
- [FFmpeg: opciones de codecs](https://ffmpeg.org/ffmpeg-codecs.html), incluidas las opciones de `libx264`.
- [Código, vídeos sintéticos e informe](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/video-fundamentals).
