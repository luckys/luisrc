---
id: "P148-FILTERS"
title: "Filtros de audio: convolución, FIR e IIR con un ejemplo de ruido"
published: "2026-11-29T12:00:00Z"
locale: "es"
translationKey: "audio-fir-iir-convolution"
slug: "audio-filtros-fir-iir-convolucion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P085", "P147-STFT"]
description: "Filtra una interferencia sintética, mide el error frente a una referencia y entiende las diferencias entre filtros FIR e IIR."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "dsp", "filtros", "convolucion"]
---

Una grabación contiene un zumbido agudo que dificulta escuchar una señal más grave. Un filtro puede atenuar parte de ese zumbido, pero también puede modificar la señal que queremos conservar. Para valorar si ha ayudado necesitamos saber qué ha cambiado, incluido el retardo que introduce.

En este experimento controlado mezclaremos dos tonos sintéticos: uno representará la señal útil y otro la interferencia. Conocemos ambos por separado, así que podremos comparar la salida con una referencia limpia. Una grabación de voz real suele ser bastante más difícil: voz y ruido pueden compartir frecuencias y no siempre disponemos de una referencia sin ruido.

## Qué hace un filtro

Un **filtro digital** transforma una secuencia de muestras. Un filtro paso bajo deja pasar con mayor ganancia una región de frecuencias bajas y atenúa otras más altas; la transición no tiene por qué ser abrupta. También existen filtros paso alto, paso banda y rechazo de banda, entre otros.

La **respuesta al impulso** describe la salida de un sistema lineal e invariante en el tiempo ante un impulso unitario. Para ese tipo de sistema, la salida se obtiene mediante la **convolución** de la entrada con esa respuesta:

```text
y[n] = Σ h[k] × x[n − k]
```

`x` es la entrada, `h` la respuesta al impulso e `y` la salida. Cada muestra de salida combina valores de la entrada ponderados por los coeficientes. La [introducción a Fourier y convolución](/posts/fourier-fft-convolucion-errores-numericos) desarrolla la relación entre operaciones en tiempo y frecuencia.

## FIR e IIR

Un filtro **FIR**, *finite impulse response*, tiene una respuesta al impulso de duración finita en el modelo ideal. Un FIR causal puede calcularse con una suma finita de muestras actuales y pasadas. Si sus coeficientes tienen la simetría adecuada, puede tener fase lineal y un retardo de grupo constante en las regiones donde se define.

Un filtro **IIR**, *infinite impulse response*, utiliza una estructura que puede depender también de salidas anteriores. Su respuesta al impulso suele extenderse indefinidamente, aunque en un filtro estable vaya decayendo. Para algunas especificaciones de magnitud, un IIR puede requerir menos coeficientes que un FIR, pero la fase, la estabilidad, la precisión numérica y los transitorios forman parte de la decisión.

No basta con decir que uno es siempre mejor. El coste depende de la especificación, la implementación y la latencia admisible. Para diseñar y aplicar muchos IIR, SciPy recomienda la representación en **secciones de segundo orden** por sus ventajas numéricas frente a una única forma polinómica de alto orden. En el laboratorio mediremos solo un FIR; no presentaremos una comparación de rendimiento entre ambos.

## Una mezcla en la que conocemos la respuesta

Generamos un segundo de audio mono a `8.000 Hz`:

- **Señal de referencia:** seno de `440 Hz` y amplitud `0,30`.
- **Interferencia:** seno de `2.800 Hz` y amplitud `0,12`.
- **Mezcla:** suma de ambos, con fundidos de 10 ms en los extremos.

Diseñamos un FIR paso bajo con `65` coeficientes, ventana Hamming y frecuencia de corte configurada en `1.200 Hz`. La salida se calcula de forma causal con estado inicial en reposo. Antes de escuchar, empieza con el volumen bajo: la interferencia es un tono agudo.

**Mezcla con interferencia:**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Mezcla de tono útil e interferencia aguda"><source src="/assets/visuals/audio-filters/noisy.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

**Salida filtrada:**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Mezcla procesada con filtro paso bajo FIR"><source src="/assets/visuals/audio-filters/filtered.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

![Respuesta en frecuencia del filtro y comparación temporal de la señal limpia, la mezcla y la salida alineada](/assets/visuals/audio-filters/fir-example.png)

En esta ejecución, la ganancia calculada del filtro es aproximadamente `+0,005 dB` a `440 Hz` y `−63,75 dB` a `2.800 Hz`. La primera gráfica muestra la respuesta en todo el intervalo, incluida la transición. Configurar un corte en `1.200 Hz` no significa que el filtro pase de ganancia completa a cero exactamente en ese punto.

## Medir el resultado sin confundir retardo con error

El FIR de este ejemplo tiene coeficientes simétricos y 65 taps. Su retardo de grupo es `(65 − 1) / 2 = 32` muestras, es decir, `4 ms` a `8.000 Hz`. Si comparamos la salida causal directamente con la referencia sin alinearlas, ese desplazamiento temporal aparecerá como parte del error.

Para evaluar el ejemplo compensamos el retardo y comparamos el mismo intervalo de tiempo. También excluimos los extremos: usamos las muestras de referencia desde el índice `64` incluido hasta `7.936` excluido, un total de `7.872`. La gráfica temporal muestra la salida ya alineada; el archivo de audio filtrado conserva el retardo y el transitorio del procesamiento causal.

Calculamos una relación señal-error usando la potencia media de la referencia limpia y la potencia media de la diferencia entre cada señal evaluada y esa referencia:

```text
relación señal-error = 10 × log10(potencia de referencia / potencia del error)
```

| Señal evaluada | Relación frente a la referencia |
| --- | ---: |
| Mezcla antes de filtrar | 7,96 dB |
| Salida filtrada y alineada | 64,35 dB |

En la salida, el error medido incluye tanto la interferencia residual como cualquier cambio del filtro sobre la señal útil. La mejora es grande porque hemos elegido dos senos bien separados en frecuencia y conocemos la referencia exacta. No predice cuánto mejorará una voz con ruido real, ni indica por sí sola la calidad perceptiva.

## Cuándo el filtro puede borrar información útil

Si la voz o el sonido que queremos conservar contiene componentes por encima del corte, el paso bajo también las atenuará. Si la interferencia ocupa la misma banda que la señal, un filtro fijo de frecuencia puede no separarlas. Un zumbido que cambia con el tiempo o una reverberación tampoco se resuelven necesariamente con este diseño.

Además del espectro, conviene revisar transitorios, fase, amplitud, latencia y los límites entre fragmentos procesados. Si dividimos una señal en bloques, debemos conservar correctamente el estado del filtro entre ellos; reiniciarlo en cada bloque puede introducir discontinuidades. Para evaluar una aplicación de voz hacen falta audios representativos y métricas o revisiones adecuadas a la tarea, no solo este ejemplo de dos tonos.

## Qué ocurre al filtrar por bloques

Un FIR causal de 65 coeficientes necesita, además de la muestra actual, hasta **64 muestras anteriores**. Si procesamos la señal por bloques y sustituimos esas muestras por ceros al empezar cada bloque, el filtro se comporta como si la señal hubiera comenzado de nuevo en cada frontera.

```text
Una pasada:    ───────────────── señal completa ─────────────────► salida

Con historial: [bloque 1] ── últimas 64 muestras ──► [bloque 2] ──► misma salida
Reiniciando:   [bloque 1] ── ceros al comenzar ───► [bloque 2] ──► salida distinta
```

El ejercicio [block_state.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/audio-filters/block_state.py) construye otro FIR de 65 coeficientes con ventana Hamming y corte de diseño de 1.200 Hz. Procesa una señal matemática de 8.000 muestras en bloques de 257, con un último bloque más corto. Compara los primeros 8.000 valores de una convolución causal completa con los resultados por bloques:

| Comparación con la pasada completa | Diferencia absoluta máxima en esta ejecución |
| --- | ---: |
| Conservar las 64 muestras previas | 0,0 |
| Reiniciar el historial en cada bloque | 0,313 aproximadamente |

La igualdad observada corresponde a este cálculo con NumPy; otras implementaciones o precisiones pueden producir diferencias pequeñas de redondeo. La señal de este ejercicio usa las mismas frecuencias y amplitudes que el ejemplo anterior, pero **no incluye sus fundidos** y no genera audio. La diferencia máxima al reiniciar tampoco mide por sí sola el efecto perceptivo.

```bash
PYTHONPATH=packages/audio-filters python3 packages/audio-filters/block_state.py
PYTHONPATH=packages/audio-filters python3 -m unittest discover -s packages/audio-filters -p 'test_block_state.py' -v
```

Las pruebas incluyen bloques más cortos que el filtro, tamaños irregulares y un FIR de un solo coeficiente. Se comparan únicamente las muestras correspondientes a la entrada: la cola adicional de la convolución completa no se emite. Las 64 muestras de historial necesarias no son lo mismo que las **32 muestras de retardo de grupo** del filtro simétrico. En una aplicación real también hay que decidir cómo iniciar, finalizar o reiniciar el flujo y mantener un estado independiente por canal. La API [`lfilter` de SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.lfilter.html) permite proporcionar condiciones iniciales y recuperar el estado final; ese estado interno no es necesariamente una copia directa de las muestras anteriores.

## Reproducir el laboratorio

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-filters) crea los tonos y aplica el filtro:

```python
coefficients = firwin(65, 1200, fs=8000, window="hamming")
filtered = lfilter(coefficients, [1.0], clean + interference)
```

Las pruebas comprueban la simetría de los coeficientes, la linealidad de la operación y el retardo usado en la comparación. El informe guarda los parámetros, las ganancias y el intervalo de evaluación. Desde el repositorio de ejemplos, con la imagen fijada disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-filters --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_filters.py
```

En la siguiente entrega trataremos la normalización y la detección de actividad de voz, dos pasos que pueden facilitar el procesamiento posterior pero que también introducen sus propios errores.

## Para seguir aprendiendo

- [SciPy: diseño FIR con `firwin`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.firwin.html).
- [SciPy: filtro IIR Butterworth y secciones de segundo orden](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.butter.html).
- [Código, audios y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-filters).
