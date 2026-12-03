---
id: MATH-FFT-CONVOLUTION
title: 'Convolución con FFT: por qué el final aparece al principio'
published: 2026-10-18T00:09:30Z
locale: es
translationKey: math-fft-linear-circular-convolution
slug: convolucion-circular-lineal-fft-padding
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P085]
description: 'Descubre la diferencia entre convolución lineal y circular y cómo elegir el padding para obtener la salida completa mediante FFT.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, fft, fourier, procesamiento-senales]
---

Un filtro produce los valores que esperabas en casi toda la señal, pero el primero parece incorrecto. Calculas la misma operación con una convolución directa y descubres una diferencia: lo que debería aparecer al final se ha sumado al principio.

Esto puede ocurrir al multiplicar espectros obtenidos mediante una **FFT** demasiado corta. En este artículo veremos de dónde sale ese valor, cómo reservar espacio para la salida y qué comprueba realmente el código. Partimos de la [introducción a Fourier y convolución](/posts/fourier-fft-convolucion-errores-numericos).

## Una salida que necesita cinco posiciones

Tomemos una señal de cuatro muestras y un kernel de dos coeficientes:

```text
señal x = [1, 2, 3, 4]
kernel h = [1, 1]
```

La **convolución lineal completa** suma las contribuciones que coinciden en cada posición. Podemos imaginar que cada muestra de `x` coloca una copia escalada del kernel:

```text
              índice:  0  1  2  3  4
1 × [1, 1]             1  1
2 × [1, 1]                2  2
3 × [1, 1]                   3  3
4 × [1, 1]                      4  4
                        ─────────────
resultado              1  3  5  7  4
```

Por ejemplo, en el índice 2 coinciden las contribuciones 2 y 3; por eso el resultado es 5. El último 4 también forma parte de la salida, aunque la señal original solo tenga cuatro muestras. Si las entradas tienen longitudes $L$ y $M$, la salida completa tiene $L+M-1$ posiciones. En nuestro ejemplo son $4+2-1=5$.

## Qué sucede con una FFT de cuatro puntos

La multiplicación de dos transformadas discretas de longitud $N$, seguida de su inversa, produce una **convolución circular** de longitud $N$. Sus índices se interpretan módulo $N$: después del índice $N-1$ se vuelve al 0. No hay una quinta posición independiente si $N$ es 4.

```text
Salida lineal:       índice  0  1  2  3  4
                             1  3  5  7  4
                             ↑           │
                             └──── +4 ───┘
Salida circular de 4:        5  3  5  7
```

El 4 del índice 4 se suma al 1 del índice 0: **1 + 4 = 5**. No hemos descubierto una muestra nueva en el inicio; son dos contribuciones que ocupan la misma posición circular. La convolución circular puede ser justo la operación deseada, pero aquí buscamos la salida lineal completa.

<iframe src="/assets/visuals/fft-linear-convolution/" title="Explorar convolución lineal y circular" loading="lazy" width="100%" height="780" style="border:0;border-radius:12px"></iframe>

[Abre el visor interactivo](/assets/visuals/fft-linear-convolution/) y cambia entre cuatro y ocho puntos. La tabla calcula la convolución circular directamente, sin FFT, para hacer visible el comportamiento; el laboratorio Python comprueba esos mismos valores con la transformada.

## Añadir espacio antes de transformar

Para recuperar la salida lineal completa, elegimos una longitud $N$ que sea **al menos $L+M-1$** y rellenamos ambas entradas con ceros hasta esa longitud. Nuestra FFT didáctica solo admite potencias de dos; por eso elegimos 8, la primera que permite al menos cinco posiciones:

```text
x rellenada = [1, 2, 3, 4, 0, 0, 0, 0]
h rellenado = [1, 1, 0, 0, 0, 0, 0, 0]

FFT(x) × FFT(h) → FFT inversa
resultado = [1, 3, 5, 7, 4, 0, 0, 0]
                  └─ salida completa ─┘
```

La operación sigue siendo circular, pero ahora no hay contribuciones no nulas que tengan que volver al principio. Conservamos las primeras cinco posiciones y descartamos los ceros restantes. El requisito de usar potencia de dos es de **esta implementación**, no de la DFT ni de todas las bibliotecas FFT.

La [guía de SciPy sobre FFT](https://docs.scipy.org/doc/scipy/tutorial/fft.html) explica la relación entre multiplicación espectral y convolución circular; [NumPy](https://numpy.org/doc/stable/reference/generated/numpy.convolve.html) también señala la necesidad de padding para obtener la convolución lineal.

## La misma palabra, otra decisión

En el [artículo sobre resolución espectral](/posts/fft-resolucion-zero-padding-spectral-leakage), añadimos ceros para evaluar el espectro de una observación en más puntos. Aquí los añadimos para disponer de espacio suficiente y evitar que se solapen posiciones de la **salida de una convolución**. En ninguno de los dos casos estamos obteniendo muestras adicionales de la señal original.

## Compruébalo con código

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/fft-linear-convolution) incluye una FFT pequeña escrita con la biblioteca estándar de Python y una convolución directa para contrastar el resultado. La parte que combina las transformadas es:

```python
X = fft(list(x) + [0] * (size - len(x)))
H = fft(list(h) + [0] * (size - len(h)))
resultado = ifft([a * b for a, b in zip(X, H)])
```

Para reproducirlo:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/fft-linear-convolution
python3 convolution.py
python3 -m unittest -v
```

El programa muestra `[1, 3, 5, 7, 4]` con la operación directa, `[5, 3, 5, 7]` con una FFT de cuatro puntos y `[1, 3, 5, 7, 4, 0, 0, 0]` con una de ocho. Las pruebas comparan también otro kernel y rechazan tamaños no admitidos.

Las FFT usan números complejos y coma flotante: un cero puede aparecer como un número diminuto y la parte imaginaria puede contener residuos cercanos a cero. Las pruebas comparan con tolerancia; redondear para mostrar no convierte esos cálculos en exactos. La normalización de la transformada inversa también depende de la convención de la biblioteca.

## Cuándo merece la pena usar FFT

La convolución directa suele ser una opción sencilla para entradas o kernels pequeños. La FFT puede resultar útil con secuencias grandes, pero calcular transformadas, reservar memoria y elegir el tamaño también tiene un coste. Conviene **medir con datos reales**. [SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.convolve.html) permite elegir entre método directo y FFT, o delegar la elección en una estimación.

En señales largas que llegan por bloques no basta con procesar cada bloque por separado y concatenar resultados: también hay que conservar las contribuciones que cruzan los límites. Técnicas como *overlap-add* y *overlap-save* resuelven ese problema, pero quedan fuera de este laboratorio.

Como ejercicio, cambia el kernel a `[1, -1]`: la salida lineal completa es `[1, 1, 1, 1, -4]`. ¿Qué ocurre con el primer valor cuando la FFT tiene cuatro puntos? Compruébalo antes de mirar la prueba incluida.

## Referencias

- [SciPy: transformadas discretas y convolución circular](https://docs.scipy.org/doc/scipy/tutorial/fft.html).
- [NumPy: convolución lineal y padding](https://numpy.org/doc/stable/reference/generated/numpy.convolve.html).
- [SciPy: selección del método de convolución](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.convolve.html).
