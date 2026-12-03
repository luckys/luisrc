---
id: P084-KL
title: 'Divergencia KL: por qué el orden y las probabilidades cero importan'
published: 2026-10-18T00:08:30Z
locale: es
translationKey: kl-divergence-asymmetry-zeros
slug: divergencia-kl-asimetria-ceros
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P084]
description: 'Compara KL en ambos sentidos, analiza un resultado con probabilidad cero y explora qué cambia al sustituir ese cero por epsilon.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, teoria-informacion, probabilidades, machine-learning]
---

Dos distribuciones asignan probabilidades distintas a los mismos resultados. Si calculamos su divergencia KL en un orden y después en el otro, podemos obtener valores diferentes. En algunos casos, uno es finito y el otro infinito.

En la [introducción a entropía y cross entropy](/posts/entropia-cross-entropy-kl-logits) vimos la relación entre estas cantidades. Ahora seguiremos un ejemplo pequeño para entender qué distribución pondera cada resultado y por qué intercambiarlas cambia la pregunta.

## La primera distribución decide qué resultados pesan

Para distribuciones discretas $P$ y $Q$ sobre las mismas categorías, usando logaritmo natural:

$$
D_{KL}(P\Vert Q)=\sum_i P_i\log\frac{P_i}{Q_i}.
$$

El resultado se expresa en **nats**. Podemos interpretarlo como un exceso esperado de información al usar $Q$ cuando la distribución de referencia es $P$. La referencia es la primera distribución: sus probabilidades ponderan los términos. La explicación de [SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.entropy.html) desarrolla esta interpretación.

KL es no negativa y vale cero cuando las distribuciones discretas coinciden. No es una distancia métrica: en general $D_{KL}(P\Vert Q)$ no coincide con $D_{KL}(Q\Vert P)$. Los términos individuales de la suma pueden ser negativos; la propiedad de no negatividad corresponde al total.

## Un cero puede hacer infinita una dirección

Tomemos dos resultados posibles:

$$
P=(0{,}5,\;0{,}5),\qquad Q=(1,\;0).
$$

En $D_{KL}(P\Vert Q)$, el segundo resultado tiene probabilidad positiva bajo P, pero Q le asigna cero. El término correspondiente crece sin límite, de modo que la divergencia es **infinita**.

En el sentido contrario, $D_{KL}(Q\Vert P)$, el segundo resultado tiene peso cero bajo Q y no contribuye. Solo queda el primero:

$$
D_{KL}(Q\Vert P)=1\log\frac{1}{0{,}5}=\log 2\approx0{,}6931\text{ nats}.
$$

El término con peso cero se define mediante su límite como cero; no intentamos evaluar literalmente `0 * log(0)` en código. La diferencia no es un fallo de la fórmula: cada orden usa una distribución de referencia distinta.

<img src="/assets/visuals/kl-asymmetry/orden.svg" alt="Con P igual a medio y medio y Q igual a uno y cero, KL de P respecto de Q es infinita; KL de Q respecto de P es aproximadamente 0,6931 nats." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

## Sustituir cero por epsilon cambia la distribución

Definamos $Q_\varepsilon=(1-\varepsilon,\varepsilon)$, con $0<\varepsilon\le0{,}5$. Ahora ambas categorías tienen probabilidad positiva y las dos divergencias del ejemplo son finitas:

| $\varepsilon$ | $D_{KL}(P\Vert Q_\varepsilon)$ | $D_{KL}(Q_\varepsilon\Vert P)$ |
| ---: | ---: | ---: |
| 0,5 | 0 | 0 |
| 0,1 | 0,5108 | 0,3681 |
| 0,01 | 1,6145 | 0,6371 |
| 0,001 | 2,7612 | 0,6852 |

Al acercarse $\varepsilon$ a cero, la primera divergencia crece sin límite y la segunda se acerca a $\log 2$. Añadir un epsilon no es recuperar el valor de la distribución original: estamos evaluando **otra distribución**. Si se aplica suavizado o clipping en un sistema, debe documentarse cómo se ajustan y normalizan las probabilidades y qué efecto tiene en la métrica.

[Prueba el visor interactivo](/assets/interactive/kl-asymmetry/index.html). Cambia $\varepsilon$ y compara ambos órdenes. Para el caso infinito la barra llega al borde de la escala y el texto dice «infinito»; no representa tres nats.

## Relación con cross entropy

Para las mismas distribuciones discretas:

$$
H(P,Q)=H(P)+D_{KL}(P\Vert Q).
$$

Si P permanece fija y variamos Q dentro de una familia de modelos, $H(P)$ es constante respecto a esa elección de Q. Bajo ese supuesto, minimizar la cross entropy en ese orden equivale a minimizar la KL correspondiente. La [referencia de Deep Learning](https://www.deeplearningbook.org/contents/prob.html) presenta la identidad y la asimetría.

No se puede intercambiar P y Q sin cambiar el objetivo. Tampoco una KL pequeña en una muestra limitada demuestra que un modelo esté calibrado o que generalice a otra población. Esas preguntas necesitan datos y evaluación adicionales.

## Reproducir los cálculos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kl-asymmetry/divergence.py) calcula entropía, cross entropy y KL con Python y biblioteca estándar. Este fragmento de `kl`, después de validar distribuciones y dimensiones, trata el soporte antes de sumar:

```python
if any(x > 0 and y == 0 for x, y in zip(p, q)):
    return math.inf
return math.fsum(
    x * (math.log(x) - math.log(y))
    for x, y in zip(p, q) if x > 0
)
```

La función completa rechaza probabilidades inválidas y listas de distinta longitud. No normaliza automáticamente entradas que no suman uno; esa es una decisión del ejercicio. Por contraste, la documentación de `scipy.stats.entropy` indica que esa función sí normaliza sus entradas si es necesario, por lo que conviene conocer el contrato de la biblioteca utilizada.

Con Python 3.12+ y Node.js 24+, desde `packages/kl-asymmetry` en el repositorio de ejemplos:

```bash
python3 -m unittest discover -s tests -v
python3 divergence.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación del visor con Python en cuatro casos finitos y el caso infinito, y una prueba en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kl-asymmetry/README.md) documenta las versiones y límites. No se entrena ningún modelo ni se ha probado estabilidad para todas las magnitudes posibles.

## Ejercicio: intercambiar el soporte

Usa $P=(1,0)$ y $Q=(0{,}5,0{,}5)$. Calcula ambas divergencias antes de ejecutar el laboratorio. Explica cuál es finita, cuál es infinita y qué distribución asigna peso positivo al resultado al que la otra asigna cero.

La serie continúa con [accuracy y log loss](/posts/accuracy-log-loss-clasificadores-confianza) y después con [Fourier y convolución](/posts/fourier-fft-convolucion-errores-numericos).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [Deep Learning: probabilidad, entropía y divergencia KL](https://www.deeplearningbook.org/contents/prob.html).
- [SciPy: entropía y entropía relativa](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.entropy.html).
