---
id: "P146-PCM"
title: "Audio PCM: profundidad de bits, dBFS y canales"
published: "2026-11-29T09:00:00Z"
locale: "es"
translationKey: "audio-pcm-bit-depth-dbfs-channels"
slug: "audio-pcm-bits-dbfs-canales"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P146-SAMPLING"]
description: "Aprende cómo se cuantizan las muestras, qué representa un nivel en dBFS y cómo calcular el tamaño de audio PCM."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "pcm", "cuantizacion", "procesamiento-de-senales"]
---

Dos archivos tienen la misma duración y frecuencia de muestreo, pero uno ocupa el doble que el otro. La diferencia puede estar en el número de canales o en los bits utilizados para representar cada muestra. Entender esas piezas también ayuda a interpretar el ruido de cuantización y los niveles que vemos en un editor de audio.

En la [entrega anterior](/posts/audio-digital-muestreo-nyquist-aliasing) tomamos muestras de tonos y vimos cómo aparece el aliasing. Ahora nos centraremos en cómo se representan esas muestras y qué información nos da una cifra expresada en **dBFS**.

## De una muestra a un número PCM

En **pulse-code modulation** o **PCM**, la señal se representa mediante una secuencia de valores discretos. En una representación PCM entera, cada muestra se asigna a uno de un número finito de códigos: ese proceso se llama **cuantización**. La frecuencia de muestreo determina cada cuánto hay un valor; la profundidad de bits determina cuántos códigos pueden representar cada muestra entera.

Con `N` bits hay `2ᴺ` combinaciones. En una representación entera con signo de 16 bits, por ejemplo, los códigos van de `−32.768` a `32.767`. La representación exacta depende del formato: algunos usan enteros sin signo y otros usan valores de coma flotante. Un archivo **WAV** es un contenedor que puede guardar audio en diferentes formatos; la extensión por sí sola no garantiza una profundidad de bits o una codificación concreta.

```text
señal → muestras en el tiempo → cuantización → códigos → almacenamiento
          sample rate              bit depth          canales y formato
```

Si dos valores de entrada caen en la misma zona de cuantización, pueden terminar representados por el mismo código. La diferencia entre la muestra original y su valor representado es el **error de cuantización**. No todos los errores se comportan como ruido aleatorio independiente: eso depende de la señal y del sistema.

## Ver los escalones de cuantización

El [laboratorio sintético](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-pcm) toma un seno de `997 Hz`, amplitud `0,7` y frecuencia de muestreo `48.000 Hz`. Después compara dos cuantizadores uniformes ideales con signo, uno de 3 bits y otro de 8 bits. Tres bits son deliberadamente pocos para que los escalones se vean; no estamos creando un archivo WAV de 3 bits ni recomendando esa profundidad para grabar audio.

![Comparación de muestras sinusoidales originales y cuantizadas a 3 y 8 bits](/assets/visuals/audio-pcm/quantization.png)

En esta representación, el cuantizador de 3 bits tiene ocho códigos, de `−4` a `3`. Al dividirlos entre `4`, sus niveles van de `−1` a `0,75`, separados por `0,25`. El extremo positivo es distinto del negativo por el rango de enteros con signo elegido. El código limita la entrada al rango representable después de redondear; la señal concreta del gráfico no llega a saturar ese extremo.

Para 8 bits el paso es `1/128`, aproximadamente `0,00781`. En el gráfico la curva cuantizada se aproxima mucho más a las muestras originales. Tener más niveles reduce el tamaño del paso en esta comparación ideal, pero no elimina por sí solo el ruido del micrófono, la electrónica, la sala o el procesamiento.

## Medir el error de este ejemplo

Para cuantificar la diferencia calculamos la potencia media de la señal y la del error entre las muestras originales y cuantizadas. Su cociente, expresado en decibelios, es una **signal-to-quantization-noise ratio** o **SQNR** para este experimento:

```text
SQNR = 10 × log10(potencia media de la señal / potencia media del error)
```

| Cuantizador | Paso | SQNR medida en el ejemplo |
| --- | ---: | ---: |
| 3 bits | 0,25 | 16,42 dB |
| 8 bits | 0,0078125 | 46,63 dB |

Estas cifras pertenecen al tono, la amplitud, el redondeo y la duración seleccionados. El laboratorio no añade *dither* ni ruido de captura. Para un convertidor ideal y un seno a escala completa, una aproximación conocida es `6,02 × N + 1,76 dB`, bajo las hipótesis de ese modelo de ruido de cuantización. No es una garantía de calidad ni una medida directa del rango dinámico de cualquier grabadora. [Analog Devices explica la aproximación y sus condiciones](https://www.analog.com/media/en/training-seminars/design-handbooks/Practical-Analog-Design-Techniques/Section4.pdf).

El **rango dinámico** describe, según la definición y el contexto de medición, la separación entre un nivel máximo utilizable y un nivel de ruido o señal mínima relevante. En un sistema real influyen el convertidor, el ruido de fondo, el margen antes de saturación y cómo se mida. No conviene confundir el número de códigos disponibles con una promesa sobre toda la cadena de grabación.

## Qué significa dBFS

**dBFS** expresa un nivel respecto a la escala completa digital. Para el **pico** de muestras normalizadas con referencia `1`, podemos calcular:

```text
pico dBFS = 20 × log10(máximo valor absoluto de las muestras / 1)
```

Un pico de `0,5` corresponde aproximadamente a `−6,02 dBFS`; un pico de `1` corresponde a `0 dBFS` con esta convención. El silencio ideal tiene magnitud cero y su logaritmo tiende a `−∞`. El seno del laboratorio, con amplitud `0,7`, tiene un pico cercano a `−3,10 dBFS`.

Esta cifra es un **pico de muestras**, no una medición completa de sonoridad percibida. Un nivel **RMS** resume la magnitud cuadrática media durante un intervalo y necesita especificar su referencia; un medidor de *true peak* también considera posibles picos entre muestras. Dos audios con el mismo pico pueden percibirse con volúmenes distintos. Algunos formatos de procesamiento en coma flotante pueden contener valores superiores a `1`; al convertir o reproducirlos en una etapa limitada hay que gestionar el posible recorte.

## Mono, estéreo y tamaño

Un archivo **mono** tiene un canal; uno **estéreo** suele tener dos, izquierdo y derecho. Cada canal tiene su propia secuencia de muestras. Dos canales no implican necesariamente dos señales distintas: podrían contener copias de la misma grabación. Mezclarlos a mono requiere una política de suma o promedio y conviene revisar posibles cancelaciones de fase.

Para PCM sin compresión, sin contar cabeceras ni otros metadatos, podemos estimar:

```text
bits por segundo = sample rate × bits por muestra × número de canales
```

Con `48.000 Hz`, `16 bits` y dos canales obtenemos `1.536.000 bits/s`, o `192.000 bytes/s`. Un minuto de datos ocuparía aproximadamente `11.520.000 bytes`, unos `11,52 MB` decimales, más la cabecera y cualquier dato adicional. La cuenta no sirve para predecir directamente el tamaño de un archivo comprimido como MP3.

## El código del cuantizador

Esta función es una versión simplificada del laboratorio. Multiplica por la escala, redondea y limita el resultado al rango entero con signo. `np.rint` utiliza su regla de redondeo para empates; otra implementación puede tomar decisiones distintas.

```python
scale = 2 ** (bits - 1)
codes = np.clip(np.rint(samples * scale), -scale, scale - 1)
quantized = codes / scale
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-pcm) valida el rango de entrada, genera la gráfica y guarda las medidas. Sus pruebas cubren los extremos de 3 bits, el silencio, el cálculo de pico y entradas inválidas. Desde la raíz del repositorio de ejemplos, con la imagen del contenedor disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-pcm --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_pcm.py
```

En la próxima parte pasaremos del valor de cada muestra a la distribución de energía por frecuencias y veremos por qué una FFT de toda la grabación no basta para describir cómo cambia un sonido con el tiempo.

## Para seguir aprendiendo

- [Analog Devices: cuantización y ruido de conversión](https://www.analog.com/media/en/training-seminars/design-handbooks/Practical-Analog-Design-Techniques/Section4.pdf).
- [Python: módulo `wave`](https://docs.python.org/3/library/wave.html), para consultar canales, profundidad y frecuencia en archivos WAV PCM admitidos.
- [Código, pruebas y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-pcm).
