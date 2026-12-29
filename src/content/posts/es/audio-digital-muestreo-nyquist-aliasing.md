---
id: "P146-SAMPLING"
title: "Audio digital: muestreo, frecuencia de Nyquist y aliasing"
published: "2026-11-29T08:00:00Z"
locale: "es"
translationKey: "digital-audio-sampling-nyquist-aliasing"
slug: "audio-digital-muestreo-nyquist-aliasing"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P002", "P085"]
description: "Escucha tonos sintéticos y descubre por qué una frecuencia puede aparecer como otra cuando el muestreo es insuficiente."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "muestreo", "aliasing", "procesamiento-de-senales"]
---

Una aplicación recibe una señal de 7.000 Hz y termina reproduciendo un tono de 1.000 Hz. No se trata de un efecto añadido por el modelo: puede ocurrir antes de que el audio llegue a él, al tomar muestras demasiado despacio.

Este fenómeno se llama **aliasing**. Para entenderlo generaremos tonos sintéticos, observaremos sus muestras y escucharemos el resultado. En entregas posteriores veremos cómo se almacenan esas muestras y cómo se analizan sus frecuencias a lo largo del tiempo.

## Una señal cambia con el tiempo

El sonido que percibimos está relacionado con variaciones de presión en un medio. Un micrófono convierte esas variaciones en una señal eléctrica que puede digitalizarse. Para estudiar las ideas básicas es útil empezar por una señal matemática sencilla: una **onda sinusoidal**.

```text
x(t) = A × sin(2π × f × t + φ)
```

Aquí `A` es la **amplitud**, `f` la **frecuencia** en hercios, `t` el tiempo en segundos y `φ` la **fase**. La frecuencia indica cuántos ciclos completa la onda por segundo; la fase describe su posición dentro del ciclo respecto a una referencia temporal. Cambiar la amplitud de una señal modifica su nivel, aunque la sensación de volumen también depende de la frecuencia, la duración y la reproducción.

Una voz o una grabación musical no es normalmente un único seno. Sus componentes varían con el tiempo y pueden combinarse con ruido, reverberación y otros sonidos. El seno nos permite aislar una propiedad cada vez.

## Qué significa muestrear

Para convertir una señal continua en una secuencia digital, tomamos valores en instantes separados. La **frecuencia de muestreo** o *sampling rate*, `fs`, indica cuántas muestras por segundo se toman por canal.

```text
señal continua → filtro adecuado → muestras en instantes regulares → representación digital
                       fs = muestras por segundo
```

A `8.000 Hz` tomamos 8.000 muestras por segundo, con una separación ideal de `1 / 8.000` segundos, es decir, `0,125 ms`. A `48.000 Hz` la separación es aproximadamente `0,0208 ms`. La frecuencia de la señal y la frecuencia de muestreo son cosas distintas: una describe la oscilación; la otra, el ritmo al que la medimos.

La frecuencia `fs / 2` se conoce como **frecuencia de Nyquist**. Si muestreamos a `8.000 Hz`, es `4.000 Hz`. Bajo las hipótesis ideales del teorema de muestreo, una señal limitada en banda por debajo de esa frecuencia puede reconstruirse a partir de sus muestras. En la frontera exacta y fuera de las hipótesis ideales aparecen ambigüedades y dificultades prácticas: no conviene interpretarla como una garantía para cualquier señal o equipo.

## Cómo aparece un alias

Considera un seno ideal de `7.000 Hz` muestreado a `8.000 Hz`. Esa frecuencia supera los `4.000 Hz` de Nyquist. En cada instante de muestreo sus valores coinciden con los de un seno de `1.000 Hz` con signo invertido:

```text
sin(2π × 7000 × n / 8000) = -sin(2π × 1000 × n / 8000)
```

La igualdad se cumple para índices enteros `n`. Las dos curvas continuas son distintas, pero coinciden en los puntos que hemos medido. Una vez que solo conservamos esas muestras, no podemos deducir de forma única cuál de las dos señales las produjo. Al reproducirlas como una señal de `8.000` muestras por segundo, aparece la frecuencia de `1.000 Hz` en la banda representable.

![Curvas de 7 kHz y 1 kHz con signo invertido que coinciden en las muestras tomadas a 8 kHz](/assets/visuals/audio-sampling/aliasing.png)

En este caso el alias está a `8.000 - 7.000 = 1.000 Hz`. Para otras frecuencias pueden producirse más pliegues alrededor de múltiplos de la frecuencia de muestreo; restar una sola vez no es una regla general para cualquier valor.

<iframe src="/assets/visuals/alias-demo/alias-demo.html" title="Explorar muestras y aliasing" loading="lazy" width="100%" height="1500" style="border:0;border-radius:12px"></iframe>

[Abre el visor de aliasing](/assets/visuals/alias-demo/alias-demo.html) para comparar varias frecuencias con la misma tasa de muestreo de 8 kHz. La tabla conserva los valores de las muestras y la gráfica muestra las dos ondas ideales. En 4 kHz, la fase cero elegida hace que todas las muestras sean cero, salvo el redondeo numérico; otras fases pueden producir muestras distintas. El visor no reproduce sonido ni aplica un filtro antialiasing.

## Escucha los tres tonos

Los siguientes archivos duran un segundo y se han generado sin grabaciones externas. Empieza con el volumen bajo: el tono de 7 kHz es agudo y su percepción depende de los auriculares y de la audición de cada persona. Cada archivo tiene una entrada y una salida suavizadas para reducir clics en los extremos.

**1. Referencia: seno de 1 kHz muestreado a 8 kHz.**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Tono de referencia de 1 kHz muestreado a 8 kHz"><source src="/assets/visuals/audio-sampling/tone-1000hz-8khz.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

**2. Seno de 7 kHz muestreado directamente a 8 kHz.** Sus muestras coinciden con las del primer tono con signo invertido; el resultado se escucha como un tono alrededor de 1 kHz, no como el original de 7 kHz.

<audio controls controlsList="nodownload" preload="metadata" aria-label="Tono de 7 kHz muestreado a 8 kHz que produce aliasing"><source src="/assets/visuals/audio-sampling/tone-7000hz-sampled-8khz.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

**3. Seno de 7 kHz muestreado a 48 kHz.** En esta frecuencia de muestreo, 7 kHz queda por debajo de Nyquist y puede representarse sin el alias de este ejemplo ideal.

<audio controls controlsList="nodownload" preload="metadata" aria-label="Tono de 7 kHz muestreado a 48 kHz"><source src="/assets/visuals/audio-sampling/tone-7000hz-48khz.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

Los dos primeros archivos tienen señales de signo opuesto, no bytes idénticos. En condiciones de escucha normales, un seno aislado y su inverso suelen percibirse con la misma altura, aunque la reproducción real depende de los dispositivos. El tercer tono puede ser difícil de percibir para algunas personas; las cifras y la gráfica permiten seguir el ejemplo sin depender de escucharlo.

## Prevenir el aliasing

Cuando se digitaliza una señal física, un **filtro antialiasing** atenúa las componentes que no deben entrar por encima de la banda representable antes del convertidor. Los filtros reales tienen una zona de transición, por lo que el diseño necesita margen entre la banda que se quiere conservar y Nyquist.

Al reducir la frecuencia de muestreo de un archivo digital ocurre una necesidad equivalente: hay que limitar la banda antes de descartar muestras. Simplemente quedarse con una de cada varias muestras puede plegar frecuencias altas dentro de la banda restante. El primer laboratorio muestrea directamente una fórmula para hacer visible el error; a continuación compararemos la reducción con y sin un filtro didáctico.

## Reducir de 48 kHz a 8 kHz: con y sin filtro

Partimos de dos senos matemáticos separados, ambos de amplitud `0,4` y muestreados inicialmente a `48.000 Hz`: uno de `1.000 Hz` y otro de `7.000 Hz`. Al reducir a `8.000 Hz`, el segundo queda por encima del nuevo límite de Nyquist de `4.000 Hz`.

```text
48 kHz ── tomar una muestra de cada seis ───────────► 8 kHz
     └── filtro paso bajo ── tomar una de cada seis ─► 8 kHz
```

El ejercicio [downsample_demo.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/audio-sampling/downsample_demo.py) compara ambos recorridos. El filtro es un FIR simétrico de 129 coeficientes, construido con una sinc y ventana de Hamming, con corte de diseño de `3.000 Hz` y ganancia unitaria en continua. Para esta comparación medimos la amplitud de la componente de `1.000 Hz` en el interior de la salida, descartando 100 muestras de cada extremo para no incluir los transitorios de borde.

| Seno de entrada | Sin filtro: amplitud medida a 1 kHz | Filtrado antes de reducir |
| --- | ---: | ---: |
| 1 kHz | 0,400000 | 0,401112 |
| 7 kHz | 0,400000 | 0,000084 |

Sin filtro, el seno de 7 kHz aparece como componente de 1 kHz tras la reducción. En este experimento el filtro conserva aproximadamente el seno de 1 kHz y atenúa mucho el alias del de 7 kHz. No lo elimina de forma ideal y también modifica ligeramente la amplitud en banda. Si ambas componentes estuvieran presentes, sus contribuciones plegadas podrían sumarse o cancelarse según sus fases.

```bash
PYTHONPATH=packages/audio-sampling python3 packages/audio-sampling/downsample_demo.py
PYTHONPATH=packages/audio-sampling python3 -m unittest discover -s packages/audio-sampling -p 'test_downsample_demo.py' -v
```

El programa usa NumPy y solo calcula arrays: no genera un archivo de audio. Aplica una convolución centrada **fuera de línea**, con relleno implícito en los bordes; no es una implementación de streaming ni un diseño listo para producción. La banda de transición, la atenuación, el retardo y el comportamiento en los extremos deben elegirse según la aplicación. La documentación de [`scipy.signal.decimate`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.decimate.html) describe una operación de reducción que filtra antes de disminuir las muestras.

## Reproducir el laboratorio

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-sampling) crea los archivos WAV, la gráfica y un informe. Para una muestra con índice `n`, el núcleo del cálculo es:

```python
t = np.arange(sample_count) / sample_rate
samples = amplitude * np.sin(2 * np.pi * frequency * t)
```

Con un segundo de muestras a `8.000 Hz`, el error máximo calculado entre la secuencia de `7.000 Hz` y la inversa de `1.000 Hz` fue aproximadamente `2,05 × 10⁻¹²` antes de convertir a enteros. Es una diferencia numérica muy pequeña, no una diferencia física entre las secuencias ideales. Los WAV del ejemplo son mono, PCM de 16 bits y amplitud máxima configurada `0,2`; el detalle de PCM y profundidad de bits lo abordaremos en la siguiente entrega.

Las pruebas comprueban la igualdad aproximada de las secuencias, la duración, los extremos suavizados y entradas inválidas. Para ejecutarlas desde la raíz del repositorio de ejemplos, con la imagen de contenedor disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib -v "$PWD/packages:/work" \
  -w /work/audio-sampling --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_sampling.py
```

## Para seguir aprendiendo

- [Analog Devices: muestreo limitado en banda y aliasing](https://www.analog.com/en/resources/technical-articles/basics-of-bandlimited-sampling-and-aliasing.html).
- [Código, tonos y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-sampling).
