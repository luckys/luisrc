---
id: P083-MULTIPLES
title: 'Muchas comparaciones, un resultado significativo: qué controla Bonferroni'
published: 2026-10-18T00:07:30Z
locale: es
translationKey: multiple-comparisons-family-error
slug: comparaciones-multiples-bonferroni-error-familiar
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P083]
description: 'Calcula la probabilidad de al menos un falso positivo en una familia de pruebas y compara un ajuste de Bonferroni con sus límites.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, estadistica, experimentacion, ab-testing]
---

Un equipo compara veinte métricas entre dos variantes y comunica únicamente la que obtuvo `p < 0,05`. Aunque ninguna variante tenga efecto en esas métricas, repetir la búsqueda ofrece varias oportunidades de encontrar un resultado que cruce el umbral por azar.

En la [introducción a experimentos A/B](/posts/experimentos-ab-p-value-efecto-potencia) distinguimos efecto, p-value y potencia. Ahora fijaremos una pregunta más concreta: ¿qué probabilidad tiene una **familia** de pruebas de producir al menos un rechazo falso?

## El error de una prueba y el error de una familia son preguntas distintas

El **family-wise error rate** o **FWER** es la probabilidad de rechazar al menos una hipótesis nula verdadera dentro de la familia considerada. Para interpretarlo hay que definir qué pruebas forman esa familia: métricas, variantes y comparaciones que respaldarán una decisión, por ejemplo.

Empecemos con un modelo idealizado: todas las nulas son ciertas, cada p-value es uniforme entre cero y uno bajo su nula y los p-values son independientes. Un test con umbral 0,05 tiene probabilidad 0,05 de rechazar falsamente. La probabilidad de que **ninguno** de $m$ tests independientes rechace es $0{,}95^m$; por complemento:

$$
P(\text{al menos un rechazo falso})=1-(1-0{,}05)^m.
$$

Con una prueba es 5 %. Con cinco, aproximadamente **22,62 %**. Con veinte, aproximadamente **64,15 %**. La fórmula depende de la independencia y del modelo uniforme: no es una tasa que podamos aplicar automáticamente a cualquier conjunto de métricas reales.

<img src="/assets/visuals/multiple-comparisons/familia.svg" alt="En un modelo de veinte pruebas independientes con todas las nulas ciertas, la probabilidad de al menos un rechazo falso es aproximadamente 64,15 por ciento sin ajuste y 4,88 por ciento con Bonferroni." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba el visor interactivo](/assets/interactive/multiple-comparisons/index.html). Cambia el número de pruebas y compara los casos independientes e idénticos. Las barras son probabilidades teóricas de este modelo, no resultados de un experimento de producto.

## La dependencia cambia el cálculo

Si las veinte pruebas produjeran exactamente el mismo p-value, no habría veinte oportunidades independientes: con todas las nulas ciertas, la probabilidad de al menos un rechazo al umbral 0,05 sería 5 % en este modelo. Es el extremo de pruebas idénticas, no una descripción general de métricas correlacionadas.

Entre independencia perfecta e identidad pueden aparecer muchas relaciones. Las métricas de un mismo usuario, los segmentos solapados o las variantes que comparten control pueden generar dependencia. Por tanto, ni el 64,15 % ni el 5 % son una respuesta universal: necesitamos conocer el procedimiento y sus supuestos.

Tampoco significa que un resultado individual con `p < 0,05` tenga una probabilidad del 5 % de ser falso. El p-value y el error familiar describen eventos bajo hipótesis y procedimientos determinados, no esa probabilidad posterior.

## Bonferroni reparte el umbral

Una opción sencilla para controlar el FWER en una familia predefinida es comparar cada p-value con $\alpha/m$. Para veinte pruebas y $\alpha=0{,}05$, el umbral individual es $0{,}0025$.

Bajo el modelo de veinte p-values independientes y uniformes, la probabilidad de al menos un rechazo falso pasa a:

$$
1-\left(1-\frac{0{,}05}{20}\right)^{20}\approx4{,}88\%.
$$

La garantía de Bonferroni se basa en una cota por unión: si cada prueba verdadera tiene un p-value válido y usamos $\alpha/m$, la probabilidad de al menos un rechazo falso es como máximo $\alpha$, incluso sin independencia. El valor exacto puede ser menor. En el caso extremo de veinte p-values idénticos del visor, sería 0,25 %.

Ese control tiene un coste: un umbral más estricto puede reducir la **potencia** para detectar efectos reales. No hemos calculado potencia en este experimento. Métodos como Holm o procedimientos que controlan la tasa de descubrimientos falsos responden a decisiones distintas; no basta con sustituir un nombre sin definir qué error queremos controlar. La [referencia de statsmodels](https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html) enumera varias alternativas.

Bonferroni tampoco arregla p-values inválidos por una asignación defectuosa, datos seleccionados o una regla de parada que no forma parte del diseño. Si se hacen pruebas adicionales y se ocultan, el tamaño de familia usado en el ajuste puede no representar lo que realmente se hizo.

## Una simulación que comprueba el modelo, no un A/B real

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/multiple-comparisons/family.py) genera p-values uniformes sintéticos bajo nulas verdaderas. Usa 10.000 familias por escenario y una semilla fija. Para veinte pruebas independientes, una ejecución produjo:

| Procedimiento | Familias con al menos un rechazo falso | Proporción simulada | Valor teórico del modelo |
| --- | ---: | ---: | ---: |
| Sin ajuste | 6.476 de 10.000 | 64,76 % | 64,15 % |
| Bonferroni | 449 de 10.000 | 4,49 % | 4,88 % |

La simulación utiliza las mismas familias para comparar ambos umbrales. Las proporciones no tienen que coincidir exactamente con las probabilidades teóricas: 10.000 repeticiones todavía tienen variación Monte Carlo. No hemos generado usuarios, asignaciones ni métricas de un experimento A/B.

Archivo: `packages/multiple-comparisons/family.py`, parte del cálculo teórico tras validar los parámetros:

```python
threshold = alpha / count if adjusted else alpha
if dependence == 'identical':
    return threshold
return -math.expm1(count * math.log1p(-threshold))
```

La última expresión calcula $1-(1-\text{threshold})^m$ de forma numéricamente más cuidadosa para umbrales pequeños. El archivo completo importa `math`, valida los argumentos y contiene la simulación.

## Llevarlo a un diseño de producto

Antes de lanzar una comparación, escribiría la métrica principal, la familia de contrastes que se usará para decidir, las métricas de seguridad y el tratamiento de análisis exploratorios. Después comunicaría tamaños de efecto e intervalos, no solo qué p-value cruzó un umbral.

La familia debe corresponder a la pregunta y a las decisiones previstas. Puede haber análisis exploratorios útiles, pero conviene identificarlos como tales y evitar presentarlos como confirmación independiente. Si además se revisa el mismo test repetidamente para decidir cuándo parar, aparece otro problema de procedimiento: la [simulación de miradas repetidas](/posts/experimentos-ab-miradas-repetidas-simulacion) lo estudia por separado.

## Ejecutar el ejemplo

Con Python 3.12+ y Node.js 24+, desde `packages/multiple-comparisons` en el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/multiple-comparisons):

```bash
python3 -m unittest discover -s tests -v
python3 family.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación del visor con Python para cien tamaños y dos modelos de dependencia, y una prueba en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/multiple-comparisons/README.md) documenta las versiones, los comandos y las limitaciones.

## Ejercicio: definir la familia antes de mirar

Un experimento tiene una métrica principal, tres guardrails y cinco segmentos exploratorios. Escribe qué comparaciones usarías para tomar la decisión principal y cuáles presentarías como exploratorias. Para una familia de cuatro contrastes confirmatorios y $\alpha=0{,}05$, calcula el umbral Bonferroni. Explica qué información adicional necesitarías antes de elegir ese ajuste.

La serie continúa con [entropía y pérdidas para predicciones probabilísticas](/posts/entropia-cross-entropy-kl-logits).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [NIST: método de Bonferroni](https://www.itl.nist.gov/div898/handbook/prc/section4/prc463.htm).
- [statsmodels: corrección de pruebas múltiples](https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html).
- [ASA: principios sobre p-values](https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf).
