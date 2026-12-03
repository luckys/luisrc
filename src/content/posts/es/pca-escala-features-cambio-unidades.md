---
id: P077-ESCALA
title: 'PCA y escala de features: cuándo cambiar de unidades cambia el resultado'
published: 2026-10-18T00:01:30Z
locale: es
translationKey: pca-feature-scaling-units
slug: pca-escala-features-cambio-unidades
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P077]
description: 'Cuatro puntos muestran cómo la escala modifica la dirección de máxima varianza y por qué un empate no tiene un único componente principal.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, pca, algebra-lineal, machine-learning]
---

Una tabla contiene dos features. Cambias la unidad de una de ellas y el primer componente de PCA apunta en otra dirección. Los datos no han cambiado de significado, pero sus valores numéricos sí, y PCA busca varianza en esas coordenadas.

En la [introducción a transformaciones y PCA](/posts/transformaciones-lineales-pca-perdida-informacion) vimos que centrar y escalar son decisiones distintas. Vamos a calcular un ejemplo pequeño para entender qué cambia y qué no podemos concluir de ese cambio.

## Cuatro puntos con dos direcciones sencillas

Usaremos estas observaciones ficticias, con filas como puntos y columnas como features:

$$
X=\begin{bmatrix}
2 & 0 \\
-2 & 0 \\
0 & 1 \\
0 & -1
\end{bmatrix}.
$$

La media de cada columna es cero, así que centrar no cambia estos datos. La covarianza cruzada también es cero. Con $n=4$ y covarianza **muestral**, dividimos las sumas de productos por $n-1=3$:

$$
C=\frac{X^T X}{3}=\begin{bmatrix}
8/3 & 0 \\
0 & 2/3
\end{bmatrix}.
$$

En esta matriz diagonal, los ejes son autovectores. La varianza en X es mayor que en Y, por lo que la primera dirección principal es el eje X, salvo por el signo: apuntar hacia la izquierda o hacia la derecha describe la misma recta.

<img src="/assets/visuals/pca-scaling/covarianza.svg" alt="Con factor uno domina la varianza de X, con factor dos hay empate y con factor tres domina la varianza de Y." width="900" height="450" loading="lazy" style="width:100%;height:auto" />

[Abre el gráfico interactivo](/assets/interactive/pca-scaling/index.html) y cambia el factor de escala de Y. Los ejes mantienen la misma escala visual; la línea discontinua muestra una primera dirección cuando es única.

## Multiplicar una columna cambia su varianza al cuadrado

Multipliquemos la segunda columna por un factor positivo $s$. Los puntos de Y pasan de $1$ y $-1$ a $s$ y $-s$. Por tanto:

$$
C_s=\begin{bmatrix}
8/3 & 0 \\
0 & 2s^2/3
\end{bmatrix}.
$$

| Factor $s$ | Varianza X | Varianza Y | Primera dirección | Varianza retenida con un componente |
| ---: | ---: | ---: | --- | ---: |
| 1 | $8/3$ | $2/3$ | X | 80 % |
| 2 | $8/3$ | $8/3$ | No es única | 50 % |
| 3 | $8/3$ | $6$ | Y | Aproximadamente 69,23 % |

Con factor tres, Y domina porque su varianza numérica es mayor. Si ese factor representa un cambio de unidades, no hemos descubierto que la propiedad física sea ahora más importante: hemos cambiado la geometría con la que comparamos las columnas.

Los porcentajes se calculan sobre la varianza total **de cada representación escalada**. Comparar 80 % con 69,23 % como si evaluaran exactamente la misma geometría llevaría a una conclusión engañosa. Para decidir qué transformación sirve mejor, necesitamos una tarea y una evaluación adecuadas.

## Qué significa el empate

Cuando $s=2$, ambas varianzas son iguales y la covarianza cruzada sigue siendo cero. La matriz es un múltiplo de la identidad: cualquier dirección unitaria explica la misma varianza. No existe una única primera recta principal.

Una biblioteca puede devolver una base concreta entre las posibles; pequeñas perturbaciones numéricas o de los datos también pueden cambiarla. El visor no dibuja una dirección en el empate para no sugerir que X o Y sea la única respuesta correcta. Fuera de este empate exacto, una matriz con covarianza cruzada distinta de cero puede tener componentes inclinados: no basta con comparar sus elementos diagonales.

## Centrar y estandarizar responden a decisiones distintas

**Centrar** resta la media de cada columna. **Estandarizar** suele restar la media y dividir por una medida de dispersión de esa columna. En estos cuatro puntos, escalar cada columna por su propia desviación hace que sus varianzas sean iguales; como la covarianza cruzada es cero, aparece de nuevo un empate de direcciones.

Estandarizar no es una mejora automática. Puede impedir que una unidad numéricamente grande domine, pero también dar más peso a una feature ruidosa o descartar una escala que era relevante para el problema. Una columna constante necesita un tratamiento definido porque su desviación es cero.

Por ejemplo, la [documentación de scikit-learn](https://scikit-learn.org/stable/modules/decomposition.html#pca) indica que `PCA` centra las features, pero no las escala automáticamente. Su [ejemplo sobre escalado](https://scikit-learn.org/stable/auto_examples/preprocessing/plot_scaling_importance.html) muestra cómo esa decisión puede modificar los componentes y los resultados de un modelo posterior.

Si evaluamos un modelo, las medias, escalas y componentes deben ajustarse con el **conjunto de entrenamiento** y aplicarse después a validación o test. Calcularlos con todos los datos antes de separar introduce información de evaluación en la preparación. Esta regla no decide por sí sola cuál es el mejor escalado: esa elección también debe evaluarse sin utilizar el test final para ajustar decisiones repetidamente.

## Reproducir la cuenta y el gráfico

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/pca-scaling) calcula las covarianzas directamente en Python con biblioteca estándar. No implementa un PCA general: comprueba que la covarianza cruzada sea cero y compara las dos varianzas del ejemplo.

Archivo: `packages/pca-scaling/scaling.py`, ejecución de los tres factores:

```python
from scaling import analyze

for factor in (1, 2, 3):
    result = analyze(factor)
    print(factor, result['direction'], result['retained'])
```

Con Python 3.12+ y Node.js 24+, desde `packages/pca-scaling`:

```bash
python3 -m unittest discover -s tests -v
python3 scaling.py
node --test tests/*.test.mjs
```

Pasan cuatro pruebas Python y una prueba que compara los cálculos del visor con Python para los 36 valores del selector. Una prueba adicional en Chromium comprueba la dirección, el empate y los cuatro puntos. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/pca-scaling/README.md) incluye sus comandos y versiones.

No hemos entrenado un modelo, ejecutado SVD ni medido rendimiento. Los puntos y resultados sirven para estudiar este mecanismo, no para recomendar una escala universal.

## Ejercicio: predecir antes de mover el selector

Con factor $s=1{,}5$, calcula $2s^2/3$ y decide qué eje tiene mayor varianza. Comprueba después el resultado en el visor. Ahora prueba $s=2{,}5$: ¿qué eje conserva el primer componente y qué proporción de la varianza total representa? Explica por qué esas respuestas no bastan para saber si una representación será útil para clasificar datos.

La serie continúa con [derivadas, gradientes y regla de la cadena](/posts/derivadas-gradientes-regla-cadena).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [scikit-learn: PCA](https://scikit-learn.org/stable/modules/decomposition.html#pca).
- [scikit-learn: importancia del escalado de features](https://scikit-learn.org/stable/auto_examples/preprocessing/plot_scaling_importance.html).
- [MIT: álgebra lineal](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/).
