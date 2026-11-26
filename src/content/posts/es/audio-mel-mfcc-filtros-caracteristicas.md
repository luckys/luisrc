---
id: "P147-MFCC"
title: "Mel y MFCC: de un espectrograma a características de audio"
published: "2026-11-29T11:00:00Z"
locale: "es"
translationKey: "audio-mel-mfcc-filterbanks"
slug: "audio-mel-mfcc-filtros-caracteristicas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P147-STFT"]
description: "Sigue el cálculo de bandas Mel y coeficientes MFCC sobre un audio sintético, y compara lo que conserva cada representación."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "mel", "mfcc", "caracteristicas"]
---

Un espectrograma puede tener cientos de valores de frecuencia por cada instante. Para ciertas tareas queremos una representación más compacta que resuma cómo se distribuye la energía entre regiones de frecuencia. Los bancos de filtros **Mel** y los **MFCC** son dos pasos habituales para construirla.

En la [entrega anterior](/posts/audio-fft-stft-espectrograma-tiempo-frecuencia) generamos un audio sintético con un tono de `440 Hz` seguido de otro de `1.000 Hz`. Usaremos exactamente ese WAV para comparar cuatro vistas de la misma señal. El ejemplo explica el cálculo; dos tonos no representan la complejidad de la voz ni sirven para evaluar un reconocedor.

## De las muestras a las características

El flujo del laboratorio es el siguiente:

```text
WAV → muestras → STFT compleja → potencia por bin
                                      ↓
                               banco de filtros Mel
                                      ↓
                              logaritmo por banda
                                      ↓
                               DCT → 13 MFCC
```

La **STFT** conserva un valor complejo para cada frecuencia e instante. En este ejemplo elevamos su magnitud al cuadrado y obtenemos una matriz de potencia. Después combinamos bins de frecuencia mediante filtros solapados, aplicamos un logaritmo y calculamos una **transformada discreta del coseno** o **DCT** sobre las bandas de cada ventana.

Estos pasos resumen información. Al quedarnos solo con potencia descartamos la fase; al agrupar frecuencias y conservar únicamente algunos coeficientes también perdemos detalle. Los MFCC no son una transcripción ni una imagen que pueda convertirse de forma exacta en el audio original.

## Cuatro vistas del mismo audio

El WAV contiene dos segundos, un canal y `8.000` muestras por segundo. La STFT utiliza una ventana Hann de `512` muestras, un hop de `128` y padding con ceros en los extremos. La figura muestra la onda, la potencia STFT, la potencia por banda Mel y los 13 coeficientes obtenidos por ventana.

![Cuatro gráficas del mismo audio: onda, potencia STFT, bandas Mel y coeficientes MFCC](/assets/visuals/audio-mel-mfcc/features.png)

En la segunda gráfica se ven bandas alrededor de `440` y `1.000 Hz`. En la tercera se ven bandas Mel activadas en momentos correspondientes, pero el eje vertical ya no representa bins lineales en hercios: indica índices de filtros. La última muestra coeficientes de la DCT. Un coeficiente MFCC **no corresponde a una frecuencia concreta** como un bin de FFT.

Las dos gráficas de potencia usan `10 × log10` con referencia numérica `1` y un mínimo visual de `−100 dB`; no son niveles de presión sonora ni una medición directa en dBFS. La escala de los MFCC es diferente y admite valores positivos y negativos. El coeficiente `c0` domina su escala de color en este ejemplo, por lo que otros cambios pueden verse tenues. En los extremos y cerca del segundo uno influyen el padding, las ventanas y los fundidos del audio.

## Qué hace la escala Mel

La escala **Mel** propone una relación no lineal entre hercios y una escala inspirada en la percepción de la altura. En términos prácticos, los filtros suelen estar más próximos en hercios a frecuencias bajas y más separados a frecuencias altas. Es una aproximación útil, no una reproducción completa de cómo escucha una persona.

Existen variantes. Nuestro ejemplo usa la fórmula **HTK**:

```text
mel(f) = 2595 × log10(1 + f / 700)
```

Elegimos `40` bandas entre `0` y `4.000 Hz`, que es la frecuencia de Nyquist para este audio. Distribuimos puntos uniformemente en Mel, los convertimos a hercios y construimos filtros triangulares solapados. Cada filtro asigna pesos a los bins que caen dentro de su intervalo; la suma ponderada de sus potencias produce una cifra por banda y ventana.

Los triángulos de este laboratorio tienen altura máxima teórica `1` y **no se normalizan por área**. Como sus centros no necesariamente coinciden con un bin FFT, el máximo discreto de un filtro puede ser algo menor. Otras implementaciones utilizan variantes de la escala, límites o normalizaciones diferentes. Comparar resultados exige registrar esas decisiones.

## Del log-Mel a los MFCC

Después calculamos el logaritmo natural de cada potencia Mel, con un mínimo de `10⁻¹⁰` para evitar `log(0)`. El logaritmo comprime diferencias de escala: una misma diferencia aditiva en el dominio logarítmico corresponde a una relación multiplicativa antes de aplicarlo. El suelo también es una decisión del pipeline y afecta especialmente a bandas silenciosas.

Para dibujar la potencia en decibelios usamos `10 × log10(potencia)`. Para calcular los MFCC de este laboratorio usamos **logaritmo natural**. Son escalas relacionadas, pero cambiar la base o la referencia cambia los valores numéricos de los coeficientes.

La **DCT tipo II ortonormal** combina los valores log-Mel de cada ventana. Conservamos los primeros `13` coeficientes, incluido `c0`, y descartamos el resto. Los coeficientes de menor índice describen variaciones más suaves a través de las bandas; los de mayor índice pueden describir variaciones más rápidas en esa representación. No hay que confundir esa variación sobre bandas con una frecuencia temporal de la señal.

`c0` está relacionado con el nivel global de los valores log-Mel, pero su interpretación exacta depende de la normalización, los filtros y el suelo elegido. Algunos pipelines lo conservan, otros lo sustituyen o lo tratan de otra forma. El número de coeficientes, las derivadas temporales y las etapas adicionales también son decisiones del sistema, no propiedades universales de todos los MFCC.

## El cálculo en código

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-mel-mfcc) lee el WAV generado en la entrega anterior y registra su SHA-256. Su núcleo es:

```python
power = np.abs(stft_values) ** 2
mel_power = filterbank @ power
log_mel = np.log(np.maximum(mel_power, 1e-10))
mfcc = dct(log_mel, type=2, norm="ortho", axis=0)[:13]
```

Con esta configuración, la potencia STFT tiene forma `257 × 128`, las bandas Mel `40 × 128` y los MFCC `13 × 128`. Las columnas son ventanas temporales; las filas representan bins, bandas o coeficientes, respectivamente. Esas dimensiones dependen de la duración, la ventana, el hop y la política de bordes.

Las pruebas verifican la conversión entre hercios y Mel, la forma y el soporte de los filtros y que el silencio produzca coeficientes finitos gracias al suelo logarítmico. Para ejecutarlas desde la raíz del repositorio de ejemplos, con la imagen fijada disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-mel-mfcc --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_features.py
```

## Elegir una representación

Un espectrograma lineal conserva más detalle frecuencial que las bandas agrupadas, pero también produce más valores. Un log-Mel mantiene una estructura de bandas a lo largo del tiempo; los MFCC aplican una transformación adicional y pueden ofrecer una representación más compacta si se conservan pocos coeficientes. La elección depende de la tarea y de lo que necesita el modelo.

Antes de comparar experimentos, fija frecuencia de muestreo, ventana, hop, padding, rango de frecuencias, escala Mel, normalización, tipo de logaritmo, DCT y número de coeficientes. Si alguno cambia entre entrenamiento y producción, el modelo recibirá características distintas aunque ambos sistemas las llamen «MFCC».

## Para seguir aprendiendo

- [Librosa: filtros Mel](https://librosa.org/doc/main/generated/librosa.filters.mel.html), para comparar parámetros y normalizaciones.
- [Librosa: MFCC](https://librosa.org/doc/main/generated/librosa.feature.mfcc.html), con opciones de DCT y características de entrada.
- [SciPy: DCT](https://docs.scipy.org/doc/scipy/reference/generated/scipy.fft.dct.html), sobre tipos y normalización.
- [Código, pruebas y resultados](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-mel-mfcc).
