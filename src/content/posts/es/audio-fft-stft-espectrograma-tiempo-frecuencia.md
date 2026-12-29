---
id: "P147-STFT"
title: "FFT y STFT: cómo ver las frecuencias de un audio a lo largo del tiempo"
published: "2026-11-29T10:00:00Z"
locale: "es"
translationKey: "audio-fft-stft-time-frequency"
slug: "audio-fft-stft-espectrograma-tiempo-frecuencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P085", "P146-PCM"]
description: "Escucha dos secuencias de tonos y compara su espectro global con un espectrograma calculado mediante STFT."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "fft", "stft", "espectrograma"]
---

Dos grabaciones contienen los mismos tonos, pero en orden inverso. Si reducimos cada una a la magnitud de una única FFT de todo el audio, sus espectros pueden resultar indistinguibles. Para una tarea que necesita saber **cuándo** ocurrió cada sonido, esa representación ha perdido una parte importante de la información.

Vamos a generar dos secuencias sintéticas, escucharlas y comparar su forma de onda, su FFT global y una **short-time Fourier transform** o **STFT**. La [introducción a Fourier](/posts/fourier-fft-convolucion-errores-numericos) explica la DFT y los números complejos; aquí nos centraremos en el tiempo y la frecuencia del audio.

## Dos secuencias con distinto orden

Creamos dos tonos de un segundo, uno de `440 Hz` y otro de `1.000 Hz`, muestreados a `8.000 Hz`. Cada segmento tiene entradas y salidas suavizadas de 10 milisegundos. La primera secuencia contiene el tono grave seguido del agudo; la segunda contiene exactamente los mismos segmentos en orden inverso.

Empieza con el volumen bajo. Los ejemplos son sintéticos y duran dos segundos cada uno.

**Primera secuencia: 440 Hz → 1.000 Hz.**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Tono de 440 hercios seguido de 1000 hercios"><source src="/assets/visuals/audio-stft/low-high.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

**Segunda secuencia: 1.000 Hz → 440 Hz.**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Tono de 1000 hercios seguido de 440 hercios"><source src="/assets/visuals/audio-stft/high-low.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

![Formas de onda, magnitudes FFT globales y espectrogramas de dos secuencias con los tonos en orden inverso](/assets/visuals/audio-stft/time-frequency.png)

Las formas de onda representan amplitud frente a tiempo. Las FFT globales muestran picos cerca de los dos tonos, pero sus magnitudes coinciden prácticamente. En los espectrogramas, en cambio, la banda de `440 Hz` aparece antes en la primera secuencia y después en la segunda.

## Qué conserva una FFT global

La **DFT** transforma una secuencia finita de muestras en coeficientes complejos asociados a frecuencias discretas. La **FFT** es una familia de algoritmos para calcular esa transformación eficientemente. Cada coeficiente tiene magnitud y fase; aquí mostramos solo la **magnitud** de la FFT de la señal completa.

Las dos secuencias del laboratorio son desplazamientos circulares entre sí: intercambiar dos mitades iguales equivale a desplazar la señal un segundo y envolverla. Esa operación cambia la fase de los coeficientes de Fourier, pero conserva su magnitud. En la ejecución archivada, la diferencia máxima entre ambas magnitudes fue aproximadamente `5,7 × 10⁻¹⁴`, atribuible al cálculo numérico.

Esto no significa que dos audios cualesquiera con los mismos sonidos tengan siempre espectros idénticos. Tampoco significa que la FFT compleja completa descarte toda la información temporal: la **fase** importa. La pérdida concreta de este ejemplo aparece al quedarnos con la magnitud global.

## Ventanas pequeñas y espectros locales

La STFT divide la señal en fragmentos solapados. En cada uno multiplica las muestras por una **ventana**, calcula una FFT y coloca el resultado en una columna asociada al tiempo de ese fragmento.

```text
audio:    ──────────────────────────────────→ tiempo
ventanas: [──────]
              [──────]
                  [──────]
                      [──────]
                ↓ FFT en cada ventana
          frecuencia × instante → matriz compleja
```

Una ventana como **Hann** reduce gradualmente el peso de las muestras próximas a sus extremos. Esto ayuda a controlar la fuga espectral causada por los bordes del fragmento, a costa de cambiar la forma y la anchura de los picos. No elimina toda la fuga ni convierte una frecuencia entre bins en un único punto perfecto.

El **hop** es el avance entre comienzos o centros de ventanas consecutivas, según la convención utilizada. Un hop menor produce columnas más próximas y más solapamiento, pero no hace que cada ventana contenga información de un intervalo más corto.

## Cómo leer nuestro espectrograma

En el laboratorio usamos una ventana Hann periódica de `512` muestras y un hop de `128` muestras, con `fs = 8.000 Hz`:

| Parámetro | Cálculo | Resultado |
| --- | --- | --- |
| Duración de ventana | `512 / 8.000` | 64 ms |
| Avance entre columnas | `128 / 8.000` | 16 ms |
| Separación entre bins FFT | `8.000 / 512` | 15,625 Hz |

Cada columna procede de una ventana de 64 ms, aunque las columnas estén separadas 16 ms. El tono de 440 Hz no coincide exactamente con un bin de 15,625 Hz y su energía se reparte entre bins próximos. El de 1.000 Hz sí coincide con uno de esos bins, aunque la ventana y los cambios de amplitud también influyen en la representación.

La figura muestra `20 × log10` de la **magnitud** de la STFT, relativa al máximo compartido entre ambos audios, con suelo visual de `−80 dB`. Esa escala es relativa a esta figura; no son valores en dBFS ni una medición de presión acústica. La implementación añade ceros en los extremos cuando una ventana sobresale de la señal; los bordes y las transiciones deben interpretarse teniendo en cuenta ese padding y los fundidos.

Algunas herramientas llaman espectrograma a una representación de magnitud y otras utilizan su cuadrado, es decir, potencia. Las escalas y normalizaciones pueden diferir: antes de comparar imágenes o alimentar un modelo conviene comprobar qué calcula cada biblioteca.

## El compromiso entre tiempo y frecuencia

Una ventana más larga observa más ciclos y, con la misma frecuencia de muestreo y una FFT de igual longitud que la ventana, produce bins más próximos. Sin embargo, mezcla información de un intervalo temporal más largo. Una ventana corta puede situar mejor eventos breves, pero dispone de menos muestras para distinguir frecuencias cercanas.

La separación `fs / N` describe la **rejilla de bins** de una FFT de longitud `N`; no es una garantía de que dos tonos separados por esa cantidad puedan distinguirse en cualquier situación. La duración y forma de la ventana, las amplitudes, el ruido y otros factores afectan a la resolución efectiva. Añadir ceros para calcular una FFT más larga densifica la rejilla, pero por sí solo no incorpora nuevas observaciones de la señal.

## Una rejilla más fina no siempre separa dos componentes

Para verlo con números, el ejercicio [zero_padding_demo.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/audio-stft/zero_padding_demo.py) suma dos cosenos matemáticos de `1.000` y `1.040 Hz`, sin ruido, muestreados a `8.000 Hz`. Aplica una ventana Hann simétrica y busca máximos locales entre `900` y `1.150 Hz` que superen el 20 % del máximo del espectro. No genera ni reproduce audio.

| Muestras observadas | Duración | Tamaño FFT | Separación entre bins | Picos encontrados bajo esa regla |
| ---: | ---: | ---: | ---: | --- |
| 128 | 16 ms | 128 | 62,5 Hz | 1.000 Hz |
| 128 | 16 ms | 8.192 | 0,977 Hz | 1.019,53 Hz |
| 2.048 | 256 ms | 8.192 | 0,977 Hz | 1.000 y 1.040,04 Hz |

La segunda fila usa **las mismas 128 muestras** que la primera y añade ceros antes de calcular la FFT. Hay muchos más valores en la rejilla, pero el máximo observado sigue siendo uno, situado entre las dos frecuencias de entrada. En la tercera fila mantenemos el tamaño de FFT, pero observamos más señal: en este caso aparecen dos máximos separados.

```bash
PYTHONPATH=packages/audio-stft python3 packages/audio-stft/zero_padding_demo.py
PYTHONPATH=packages/audio-stft python3 -m unittest discover -s packages/audio-stft -p 'test_zero_padding_demo.py' -v
```

Este resultado depende de la señal, las fases, la ventana y la regla concreta para contar picos. No demuestra que el relleno con ceros nunca ayude a localizar un máximo entre bins: una rejilla más densa puede hacerlo más visible. Tampoco garantiza separar dos componentes en una ventana larga si hay ruido, amplitudes muy distintas u otras condiciones desfavorables. Las magnitudes del ejercicio no se normalizan entre longitudes de ventana y no deben compararse como amplitudes físicas. La [guía de análisis espectral de SciPy](https://docs.scipy.org/doc/scipy/tutorial/signal.html) explica el sobremuestreo de la rejilla y el compromiso entre lóbulo principal y lóbulos secundarios de las ventanas.

<iframe src="/assets/visuals/stft-window-demo/window-demo.html" title="Comparar ventanas y avance de STFT" loading="lazy" width="100%" height="1150" style="border:0;border-radius:12px"></iframe>

[Abre el visor de ventanas](/assets/visuals/stft-window-demo/window-demo.html) para cambiar su longitud manteniendo el hop de 128 muestras. La tabla muestra intervalos con inicio incluido y fin excluido. El dibujo ilustra tres ventanas sin padding; no calcula un espectrograma ni demuestra por sí solo que dos frecuencias puedan distinguirse.

## Reproducir el experimento

El [laboratorio de código](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-stft) genera los tonos, calcula la FFT global y usa `ShortTimeFFT` de SciPy para la STFT:

```python
window = windows.hann(512, sym=False)
stft = ShortTimeFFT(window, hop=128, fs=8000, scale_to="magnitude")
coefficients = stft.stft(audio)
```

Las pruebas comprueban la igualdad aproximada de las magnitudes FFT globales y que los picos locales aparecen en el orden esperado. Para ejecutarlas desde el repositorio de ejemplos, con la imagen de contenedor disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-stft --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_stft.py
```

En la siguiente entrega utilizaremos representaciones derivadas del espectrograma: bancos de filtros **Mel** y coeficientes **MFCC**. Veremos qué resumen y qué información dejan de conservar.

## Para seguir aprendiendo

- [SciPy: ShortTimeFFT](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.ShortTimeFFT.html), con parámetros de ventana, hop y frecuencia.
- [SciPy: espectrograma de ShortTimeFFT](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.ShortTimeFFT.spectrogram.html), que define su versión basada en potencia.
- [Código, audios y resultados](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-stft).
