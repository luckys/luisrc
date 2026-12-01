---
id: MATH-FFT-RESOLUTION
title: 'FFT: qué cambia al observar más tiempo y qué hace el zero padding'
published: 2026-10-18T00:09:30Z
locale: es
translationKey: math-fft-resolution-zero-padding
slug: fft-resolucion-zero-padding-spectral-leakage
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P085]
description: 'Compara tres espectros de una señal sintética para entender los bins de la FFT, el spectral leakage y los límites del zero padding.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, fft, fourier, audio, procesamiento-senales]
---

La FFT de una señal muestra valores altos en 5 y 6 Hz. ¿Hay dos tonos o uno entre esas frecuencias? Para responder no basta con mirar dónde están los puntos de la gráfica: también necesitamos saber cuánto tiempo observamos la señal y cómo construimos el espectro.

En [el artículo de Fourier](/posts/fourier-fft-convolucion-errores-numericos) generamos tonos que coincidían exactamente con los **bins** de la transformada. Ahora resolveremos el ejercicio que quedó al final: usar un tono de 5,5 Hz y comparar un segundo observado, ese mismo segundo rellenado con ceros y dos segundos observados.

## De las muestras a los bins de frecuencia

Muestreamos una sinusoide de amplitud 1 a **64 muestras por segundo**. Tomamos una ventana rectangular: conservamos las muestras observadas sin aplicarles otra ponderación. Para una FFT de longitud $N$, la separación entre bins es $f_s/N$, donde $f_s$ es la frecuencia de muestreo.

Con 64 muestras observadas y una FFT de 64 puntos, los bins están separados por **1 Hz**. Encontramos bins en 5 y 6 Hz, pero no en 5,5 Hz. Como la observación dura un segundo, contiene cinco ciclos y medio del tono.

La DFT describe esas muestras mediante un conjunto discreto de frecuencias. Para este tramo finito, la contribución del tono aparece repartida entre varios bins. A esto lo llamamos **spectral leakage**. No significa que hayamos añadido físicamente otros tonos a la señal.

## Tres formas de calcular el espectro

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/spectral-leakage) genera la señal y dibuja estos espectros. La gráfica solo muestra de 0 a 10 Hz para facilitar la comparación; cada línea vertical representa un bin calculado.

<img src="/assets/visuals/spectral-leakage/spectra.svg" alt="Tres espectros del tono de 5,5 hercios: un segundo produce contribuciones en varios bins; añadir ceros agrega bins intermedios; dos segundos observados concentran la señal en el bin de 5,5 hercios." width="900" height="780" loading="lazy" style="width:100%;height:auto" />

[Ampliar la gráfica](/assets/visuals/spectral-leakage/spectra.svg).

| Señal utilizada | Muestras observadas | Longitud FFT | Separación de bins |
| --- | ---: | ---: | ---: |
| Un segundo | 64 | 64 | 1 Hz |
| Un segundo y 64 ceros | 64 | 128 | 0,5 Hz |
| Dos segundos | 128 | 128 | 0,5 Hz |

Con un segundo sin rellenar, el laboratorio obtiene aproximadamente **0,664** en 5 Hz y **0,612** en 6 Hz. Esos valores no corresponden a dos tonos independientes: la entrada contiene solo el de 5,5 Hz.

Con **zero padding**, añadimos 64 ceros después del segundo observado antes de calcular la FFT. Ahora aparece un bin en 5,5 Hz con amplitud 1. Los bins que ya existían mantienen sus valores: por ejemplo, el de 5 Hz sigue en aproximadamente 0,664. Hemos evaluado el espectro del mismo tramo en más puntos, no registrado otro segundo de señal.

Con **dos segundos observados**, sí incorporamos 64 muestras nuevas. La ventana contiene exactamente once ciclos y 5,5 Hz coincide con un bin. En este caso ideal, la amplitud aparece en ese bin y el valor en 5 Hz es prácticamente cero, salvo el error numérico de coma flotante.

## Más puntos no equivalen a más información temporal

Los dos últimos espectros tienen bins separados por 0,5 Hz, pero proceden de observaciones de duración distinta. Añadir ceros ayuda a ver la forma del espectro entre los bins originales y, en este ejemplo, permite evaluar exactamente la frecuencia del tono. No cambia la duración observada ni aporta información nueva sobre la señal.

Observar más tiempo puede ayudar a distinguir componentes cercanas cuando la señal se mantiene suficientemente estable, aunque el resultado también depende del ruido, la ventana y las frecuencias implicadas. Nuestro ejercicio contiene un solo tono, así que **no demuestra por sí solo** que dos tonos concretos puedan distinguirse. La [documentación de SciPy](https://docs.scipy.org/doc/scipy/tutorial/signal.html) detalla el leakage y el efecto de las ventanas; la [guía de MathWorks](https://nl.mathworks.com/help/signal/ug/amplitude-estimation-and-zero-padding.html) distingue zero padding de resolución espectral.

Otra ventana, como Hann, reduce habitualmente los lóbulos laterales a costa de ensanchar el principal. También cambia la escala de amplitud, que debe corregirse si queremos comparar niveles. Aquí usamos una ventana rectangular para mantener visible el efecto y no mezclamos esas convenciones.

## Cómo reproducir el cálculo

El código reutiliza la FFT didáctica del artículo anterior. Este fragmento de [leakage.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/spectral-leakage/leakage.py) genera las muestras y añade ceros hasta alcanzar la longitud elegida:

```python
n = FS * seconds
signal = [math.sin(2 * math.pi * FREQUENCY * i / FS) for i in range(n)]
bins = fft(signal + [0.0] * (fft_size - n))
```

Para representar amplitudes unilaterales de esta señal real, el programa divide las magnitudes por el número de **muestras observadas**, no por la longitud rellenada; duplica los bins positivos interiores, pero no DC ni Nyquist. Esta normalización se aplica a la ventana rectangular del ejemplo y no debe copiarse sin revisar cuando se utilicen otras ventanas.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/spectral-leakage
python3 leakage.py
python3 -m unittest -v
```

El script imprime las amplitudes y genera `spectra.svg`. Las pruebas verifican que el relleno conserva los bins originales, que el tono de dos segundos coincide con el bin esperado y que se rechaza una FFT más corta que los datos. No hay ruido, filtros, audio grabado ni una medición de rendimiento.

Como siguiente ejercicio, modifica la frecuencia para que tampoco encaje en un bin de la ventana de dos segundos. Compara los tres espectros de nuevo y anota qué cambió antes de concluir que una duración concreta elimina siempre el leakage.

## Referencias

- [SciPy: análisis espectral y ventanas](https://docs.scipy.org/doc/scipy/tutorial/signal.html).
- [MathWorks: estimación de amplitud y zero padding](https://nl.mathworks.com/help/signal/ug/amplitude-estimation-and-zero-padding.html).
- [NumPy: convenciones de la DFT](https://numpy.org/doc/stable/reference/routines.fft.html).
