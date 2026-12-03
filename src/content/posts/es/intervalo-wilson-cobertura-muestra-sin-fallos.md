---
id: P082-WILSON
title: 'Diez aciertos de diez: qué nos dice un intervalo de Wilson'
published: 2026-10-18T00:06:30Z
locale: es
translationKey: wilson-interval-finite-coverage
slug: intervalo-wilson-cobertura-muestra-sin-fallos
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P082]
description: 'Compara el bootstrap percentil con Wilson en una muestra extrema y calcula la cobertura bajo un modelo binomial finito.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, estadistica, intervalos-confianza, inferencia]
---

Un clasificador acierta los diez ejemplos de una evaluación. La accuracy observada es 100 %, pero sería precipitado concluir que nunca falla: diez casos no muestran todo lo que podría ocurrir en la población que queremos evaluar.

En la [introducción a inferencia y bootstrap](/posts/inferencia-bootstrap-intervalos-confianza) vimos que un bootstrap percentil sobre diez aciertos devuelve `[1, 1]`: todas las réplicas contienen solo los valores observados. Ahora compararemos ese resultado con un intervalo de **Wilson** y examinaremos qué significa su nivel nominal.

## El bootstrap no puede inventar un fallo que no está en la muestra

Si representamos cada acierto con un `1`, la muestra es `[1, 1, 1, 1, 1, 1, 1, 1, 1, 1]`. Al remuestrear con reemplazo, todas las réplicas siguen teniendo media uno. El intervalo percentil es `[1, 1]` por construcción.

Eso describe una limitación del procedimiento en esta muestra. No significa que bootstrap sea inútil en todos los problemas, ni que añadir más réplicas vaya a crear variación que los datos originales no contienen.

<img src="/assets/visuals/binomial-interval-coverage/extremos.svg" alt="Con diez aciertos de diez, el bootstrap percentil devuelve de uno a uno y el intervalo de Wilson nominal al 95 por ciento va aproximadamente de 0,7225 a uno." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

## Wilson plantea un modelo para una proporción

Supongamos, para este ejemplo, que evaluamos un modelo fijo sobre diez ensayos independientes con una misma probabilidad de acierto $p$. El número de aciertos $K$ sigue una distribución binomial con parámetros $n=10$ y $p$.

El intervalo bilateral de **Wilson** parte de una aproximación normal y devuelve un rango de valores compatibles con el procedimiento de inversión del test de score. Para $k$ aciertos de $n$, definimos $\hat p=k/n$ y usamos $z\approx1{,}95996$ para un nivel nominal del 95 %:

$$
\frac{\hat p+\frac{z^2}{2n}\;\pm\;
z\sqrt{\frac{\hat p(1-\hat p)}{n}+\frac{z^2}{4n^2}}}
{1+\frac{z^2}{n}}.
$$

Con diez aciertos de diez, el laboratorio calcula aproximadamente **[0,7225; 1]**. Con cero aciertos de diez obtiene **[0; 0,2775]**. El intervalo no afirma que conozcamos la probabilidad verdadera; expresa incertidumbre bajo el modelo y el procedimiento elegidos.

El [módulo de proporciones de statsmodels](https://www.statsmodels.org/stable/generated/statsmodels.stats.proportion.proportion_confint.html) ofrece Wilson junto a otras alternativas, como Clopper-Pearson. No son intercambiables en todos los tamaños muestrales ni tienen idénticas propiedades de cobertura.

## Nominal 95 % no significa cobertura exacta del 95 % en cada caso

En una interpretación frecuentista, la **cobertura** se refiere a repetir el muestreo y construir un intervalo cada vez. Si el parámetro verdadero es fijo, preguntamos qué proporción de esos intervalos lo contendría bajo el modelo supuesto.

Para $n=10$ solo hay once recuentos posibles, de cero a diez. Podemos calcular la cobertura sin generar muestras aleatorias: construimos el intervalo para cada $k$ y sumamos la probabilidad binomial de los casos cuyo intervalo contiene el $p$ hipotético.

$$
\operatorname{Cobertura}(p)=
\sum_{k=0}^{n}\mathbf{1}\{L_k\le p\le U_k\}
\binom{n}{k}p^k(1-p)^{n-k}.
$$

La enumeración del laboratorio produce estos valores para Wilson nominal 95 % y $n=10$:

| Probabilidad verdadera hipotética $p$ | Cobertura calculada |
| ---: | ---: |
| 0,50 | 97,85 % |
| 0,90 | 92,98 % |
| 0,99 | 90,44 % |

Por ejemplo, con $p=0{,}99$, entre los once posibles recuentos solo el intervalo correspondiente a diez aciertos contiene ese valor. Su probabilidad bajo el modelo es $0{,}99^{10}\approx90{,}44\%$. La discreción de los recuentos contribuye a que la cobertura cambie a saltos; el nivel nominal no garantiza 95 % para cada $p$ y cada $n$.

[Abre el gráfico interactivo](/assets/interactive/binomial-interval-coverage/index.html). Cambia el número observado de aciertos y el valor hipotético de $p$. La figura muestra 101 puntos de cobertura, no una curva interpolada; la línea discontinua marca el 95 % nominal.

El valor de $p$ que eliges en el gráfico es conocido **solo dentro de la hipótesis del experimento**. En una evaluación real no conocemos la probabilidad verdadera y no podemos elegir el punto del gráfico que «corresponde» a nuestro modelo a partir de diez casos.

## Qué suponen estas cifras

La enumeración es exacta respecto al modelo binomial finito, salvo redondeo numérico. No demuestra que los ejemplos reales sean independientes o representativos. Diez mensajes de una misma persona, por ejemplo, pueden compartir dificultades; tratarlos como diez usuarios independientes puede ser inapropiado.

Tampoco hemos repetido el entrenamiento ni la selección del clasificador. El intervalo trata el modelo evaluado como fijo y no incluye toda la incertidumbre de elegir modelos, ajustar umbrales o cambiar de población. Para datos agrupados, la entrega de [bootstrap por usuario](/posts/bootstrap-observaciones-agrupadas-por-usuario) muestra otra estructura de remuestreo.

Un intervalo frecuentista concreto tampoco se convierte automáticamente en una probabilidad posterior de que $p$ esté dentro. Una interpretación bayesiana requiere especificar un modelo y una distribución previa.

## Reproducir la cuenta

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/binomial-interval-coverage/intervals.py) calcula Wilson y suma las probabilidades de los recuentos incluidos. Esta es la parte de enumeración, después de validar los argumentos:

```python
included = []
for k in range(n + 1):
    low, high = wilson(k, n)
    if low <= p <= high:
        included.append(math.comb(n, k) * p ** k * (1 - p) ** (n - k))
return math.fsum(included)
```

Con Python 3.12+ y Node.js 24+, desde `packages/binomial-interval-coverage` en el repositorio de ejemplos:

```bash
python3 -m unittest discover -s tests -v
python3 intervals.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación del visor con Python para once intervalos y 101 probabilidades, y una prueba en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/binomial-interval-coverage/README.md) documenta versiones y límites. No se evalúa ningún clasificador real.

## Ejercicio: cambiar el tamaño de muestra

Calcula el intervalo de Wilson para 100 aciertos de 100 y compáralo con el de 10 de 10. Después calcula la cobertura del procedimiento para $n=100$ y $p=0{,}99$ con `exact_coverage(100, 0.99)`. Explica por qué el intervalo cambia y por qué el resultado sigue dependiendo de independencia, población y modelo fijo.

La serie continúa con [bootstrap por usuario](/posts/bootstrap-observaciones-agrupadas-por-usuario) y, después, con [experimentos A/B](/posts/experimentos-ab-p-value-efecto-potencia).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [statsmodels: intervalos para una proporción binomial](https://www.statsmodels.org/stable/generated/statsmodels.stats.proportion.proportion_confint.html).
- [NIST: distribución binomial](https://www.itl.nist.gov/div898/handbook/eda/section3/eda366i.htm).
- [NIST: interpretación de intervalos de confianza](https://www.itl.nist.gov/div898/handbook/prc/section1/prc14.htm).
