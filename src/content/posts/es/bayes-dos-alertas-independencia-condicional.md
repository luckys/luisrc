---
id: P080-INDEPENDENCIA
title: 'Dos alertas no siempre son dos pruebas independientes'
published: 2026-10-18T00:04:30Z
locale: es
translationKey: bayes-two-dependent-alerts
slug: bayes-dos-alertas-independencia-condicional
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P080]
description: 'Compara dos modelos con las mismas tasas individuales y distinta dependencia para entender cómo cambia una probabilidad posterior.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, probabilidad, bayes, estadistica]
---

Un filtro marca un correo como spam y una segunda regla también lo señala. Parece razonable confiar más en dos alertas que en una. Pero si ambas reaccionan al mismo indicio, la segunda quizá esté repitiendo información que ya teníamos.

En la [introducción a Bayes](/posts/probabilidad-bayes-prior-alertas) calculamos la probabilidad de spam después de una alerta. Ahora compararemos dos modelos con las mismas tasas individuales y distinta relación entre las alertas.

## Las tasas individuales no describen toda la relación

Llamemos $S$ al evento «el correo es spam» y $A$ y $B$ a las dos alertas. Mantendremos los supuestos ficticios del artículo anterior:

- El 1 % de los correos es spam: $P(S)=0{,}01$.
- Cada regla marca el 90 % del spam: $P(A\mid S)=P(B\mid S)=0{,}9$.
- Cada regla marca el 5 % del correo legítimo: $P(A\mid\neg S)=P(B\mid\neg S)=0{,}05$.

Estas cifras no indican por sí solas cuántas veces saltan **las dos** reglas en el mismo correo. Dos reglas podrían detectar correos diferentes, coincidir siempre o encontrarse en algún punto intermedio.

Para calcular $P(S\mid A\cap B)$ necesitamos las probabilidades conjuntas dentro de cada clase:

$$
P(S\mid A\cap B)=
\frac{P(A\cap B\mid S)P(S)}
{P(A\cap B\mid S)P(S)+P(A\cap B\mid\neg S)P(\neg S)}.
$$

La condición «dentro de cada clase» importa. **Independencia condicional dado spam** es una afirmación distinta de independencia sin condicionar sobre toda la población. Para el cálculo siguiente necesitamos el supuesto correspondiente tanto en spam como en correo legítimo.

## Caso 1: alertas independientes dentro de cada clase

Si suponemos independencia condicional, podemos multiplicar las tasas dentro de cada grupo:

$$
P(A\cap B\mid S)=0{,}9\times0{,}9=0{,}81,
$$

$$
P(A\cap B\mid\neg S)=0{,}05\times0{,}05=0{,}0025.
$$

En una población **hipotética de un millón**, esperamos 10.000 correos spam y 990.000 legítimos. De ellos, las dos alertas coincidirían en 8.100 spam y 2.475 legítimos. Entre todos los correos con ambas alertas:

$$
P(S\mid A\cap B)=\frac{8100}{8100+2475}\approx76{,}60\%.
$$

Son recuentos esperados bajo el modelo, no una medición. La multiplicación depende del supuesto de independencia condicional; no se deduce únicamente de que conozcamos las tasas de cada regla.

## Caso 2: las alertas son idénticas

Ahora imaginemos que B siempre coincide con A. Cada una conserva sus mismas tasas individuales, pero la segunda no añade información cuando ya hemos visto la primera:

$$
P(A\cap B\mid S)=0{,}9,\qquad
P(A\cap B\mid\neg S)=0{,}05.
$$

En el millón hipotético, ambas alertas coinciden en 9.000 spam y 49.500 legítimos. La posterior es $9000/(9000+49500)\approx15{,}38\%$, la misma que obtuvimos con una sola alerta.

<img src="/assets/visuals/bayes-dependent-alerts/dos-alertas.svg" alt="Con independencia condicional se esperan 8100 spam y 2475 correos legítimos con ambas alertas; si las alertas son idénticas se esperan 9000 spam y 49500 legítimos." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

Las reglas individuales son igual de sensibles en ambos casos. Lo que cambia es su distribución conjunta. Por eso, multiplicar likelihoods sin justificar la independencia puede dar una confianza demasiado alta en este escenario.

## Un modelo intermedio para explorar el efecto

[Abre el visor interactivo](/assets/interactive/bayes-dependent-alerts/index.html). El control mezcla dos comportamientos **dentro de cada clase**:

- Con peso $1-r$, las alertas se generan de forma independiente, cada una con tasa $p$.
- Con peso $r$, ambas toman el mismo resultado, con esa misma tasa $p$.

La probabilidad de ambas alertas en esa clase es:

$$
P(A\cap B\mid\text{clase})=(1-r)p^2+rp.
$$

El visor usa el mismo peso $r$ para spam y correo legítimo. Con $r=0$ obtenemos el primer caso; con $r=1$, el segundo. Para $r=0{,}5$, la posterior calculada es aproximadamente **24,76 %**. Los recuentos para un millón pueden ser fraccionarios porque son esperanzas, no una lista simulada de correos.

Esta mezcla es una familia didáctica concreta. No representa todas las dependencias posibles ni estima cómo se comportan dos reglas reales. En la práctica habría que medir sus resultados conjuntos sobre datos pertinentes, considerar la incertidumbre de esas medidas y revisar si la población cambia.

## Relación con Naive Bayes

**Naive Bayes** usa una hipótesis de independencia condicional entre features dada la clase para simplificar el cálculo. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/naive_bayes.html) muestra esa factorización. La hipótesis puede ser útil aunque la realidad sea más compleja, pero no queda verificada por usar el algoritmo.

Una clasificación puede resultar útil y, aun así, producir probabilidades mal calibradas. Si esas probabilidades se usan para priorizar revisiones o tomar decisiones costosas, hay que evaluarlas en datos adecuados. El ejemplo de scikit-learn sobre [calibración con features redundantes](https://scikit-learn.org/stable/auto_examples/calibration/plot_calibration_curve.html) ilustra una situación en la que esa dependencia afecta a las probabilidades.

## Reproducir el cálculo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/bayes-dependent-alerts/alerts.py) implementa la mezcla y Bayes con Python y biblioteca estándar. Su núcleo calcula las coincidencias dentro de cada clase:

```python
def both(rate: float) -> float:
    return (1 - coupling) * rate ** 2 + coupling * rate
```

La función completa valida los parámetros y rechaza el caso en que ambas alertas tienen probabilidad cero, porque entonces la posterior condicionada no está definida. Con Python 3.12+ y Node.js 24+, desde `packages/bayes-dependent-alerts` en el repositorio de ejemplos:

```bash
python3 -m unittest discover -s tests -v
python3 alerts.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación del visor con Python en los once valores del selector y una prueba en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/bayes-dependent-alerts/README.md) documenta versiones y límites. No se ha entrenado un clasificador ni se han recogido correos.

## Ejercicio: cambiar el prior sin cambiar las reglas

Mantén sensibilidad 90 %, falsas alertas 5 % e independencia condicional, pero cambia el prior de spam al 20 %. Calcula primero $P(S\mid A\cap B)$ y comprueba después el resultado con `posterior(0.2, 0.9, 0.05, 0)`. Explica qué supuestos has conservado y por qué las tasas podrían cambiar al pasar a otra población.

La serie continúa con [distribuciones, medias y percentiles](/posts/distribuciones-media-percentiles-latencia).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [Deep Learning: independencia y probabilidad condicional](https://www.deeplearningbook.org/contents/prob.html).
- [scikit-learn: Naive Bayes](https://scikit-learn.org/stable/modules/naive_bayes.html).
- [scikit-learn: curvas de calibración](https://scikit-learn.org/stable/auto_examples/calibration/plot_calibration_curve.html).
