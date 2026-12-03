---
id: P079-CURVATURA
title: 'Descenso de gradiente en dos dimensiones: un learning rate, dos curvaturas'
published: 2026-10-18T00:03:30Z
locale: es
translationKey: gradient-descent-two-curvatures
slug: descenso-gradiente-curvatura-dos-direcciones
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P079, P078-JACOBIANO]
description: 'Deduce cómo un mismo learning rate afecta a dos direcciones con curvaturas distintas y explora trayectorias estables, oscilantes e inestables.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, optimizacion, gradientes, machine-learning]
---

Un paso parece demasiado pequeño en una dirección y demasiado grande en otra. El optimizador avanza lentamente por el fondo de un valle mientras cruza una y otra vez sus paredes. Esa diferencia puede aparecer aunque la función tenga un único mínimo y podamos calcular su gradiente exactamente.

En la [entrega anterior](/posts/gradiente-descendente-learning-rate-convergencia) estudiamos una parábola de una variable. Ahora añadiremos una segunda dirección con una curvatura distinta y usaremos el mismo **learning rate** para ambas.

## Una cuadrática con dos escalas

Consideremos esta función, con mínimo en $(0,0)$:

$$
L(x,y)=\frac{x^2+100y^2}{2}.
$$

Su gradiente y su Hessiana son:

$$
\nabla L=\begin{bmatrix}x\\100y\end{bmatrix},\qquad
H=\begin{bmatrix}1&0\\0&100\end{bmatrix}.
$$

La Hessiana recoge segundas derivadas. En este ejemplo diagonal, la curvatura en la dirección Y es 100 veces la de X. Las curvas de nivel son elipses alargadas: alejarnos una cantidad dada en Y aumenta $L$ mucho más que alejarnos la misma cantidad en X.

Partiremos de $(2,2)$ y aplicaremos descenso con gradiente exacto y paso constante. No hay minibatches, ruido ni datos de entrenamiento.

## El mismo paso produce dos factores distintos

La actualización $\theta_{t+1}=\theta_t-\eta\nabla L(\theta_t)$ se separa aquí por coordenadas:

$$
x_{t+1}=(1-\eta)x_t,\qquad
y_{t+1}=(1-100\eta)y_t.
$$

Para que una coordenada inicialmente distinta de cero se contraiga en magnitud, el módulo de su factor debe ser menor que uno. X exige $0<\eta<2$; Y exige $0<\eta<0{,}02$. Para contraer **ambas** desde nuestro punto inicial, necesitamos la intersección:

$$
0<\eta<0{,}02.
$$

<img src="/assets/visuals/gradient-curvature/ejes.svg" alt="X se multiplica por uno menos eta e Y por uno menos cien eta. Para contraer ambas coordenadas, eta debe estar entre cero y 0,02 en esta función." width="900" height="430" loading="lazy" style="width:100%;height:auto" />

Esta condición pertenece a la función, la regla de actualización y el punto estudiados. Si la coordenada Y empezara exactamente en cero, permanecería en cero incluso con un paso que sería inestable para una Y no nula. Esa excepción no convierte el paso en estable para todas las posiciones iniciales.

## Contracción, oscilación y divergencia

Con inicio $(2,2)$, las cuatro tasas del laboratorio producen estos factores:

| $\eta$ | Factor de X | Factor de Y | Qué ocurre con Y |
| ---: | ---: | ---: | --- |
| 0,005 | 0,995 | 0,5 | Se acerca a cero sin cambiar de signo. |
| 0,019 | 0,981 | −0,9 | Alterna de signo y reduce su magnitud. |
| 0,020 | 0,980 | −1 | Alterna de signo sin reducir su magnitud en aritmética exacta. |
| 0,021 | 0,979 | −1,1 | Alterna de signo y su magnitud crece. |

Con $\eta=0{,}019$, X se multiplica por 0,981 en cada paso: avanza hacia cero, pero despacio. Y cambia de lado con un factor −0,9. Con $\eta=0{,}021$, X sigue contrayéndose mientras Y se aleja; observar solo una coordenada ocultaría la inestabilidad de la otra.

[Abre el gráfico interactivo](/assets/interactive/gradient-curvature/index.html) para comparar las cuatro trayectorias. La curva representa el **valor del objetivo frente a la iteración**, no la posición en el plano. El eje vertical se adapta a cada trayectoria y muestra su máximo; abre también la tabla para comparar valores sin depender de la altura visual de las líneas.

Tras 20 actualizaciones calculadas, $\eta=0{,}005$ deja $L\approx1{,}637$ y $\eta=0{,}019$ deja $L\approx3{,}885$. La tasa mayor no produce aquí el menor valor a ese horizonte: Y tarda más en amortiguar sus oscilaciones. Esto no establece cuál será mejor para cualquier número de pasos o cualquier función.

## Por qué importa el condicionamiento

En esta cuadrática, la razón entre la mayor y la menor curvatura es $100/1=100$. Esa diferencia restringe el paso común por la dirección más empinada, mientras la dirección más plana puede avanzar lentamente.

En problemas generales, hablar de condicionamiento exige concretar qué matriz, punto y geometría estamos considerando. Una Hessiana puede cambiar con la posición y no ser positiva definida. La discusión de [optimización de Deep Learning](https://www.deeplearningbook.org/contents/optimization.html) describe cómo una curvatura desigual puede dificultar el entrenamiento; nuestro ejemplo solo ilustra una cuadrática sencilla.

Reescalar variables o usar un método que trate las direcciones de forma diferente puede cambiar el problema numérico. También cambia las decisiones que debemos validar: una transformación debe aplicarse de forma coherente a los datos y al modelo. Momentum o un optimizador adaptativo no eliminan automáticamente toda inestabilidad.

## Reproducir la trayectoria

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/gradient-curvature/descent.py) calcula cada actualización con Python y biblioteca estándar. El núcleo de la iteración es:

```python
x, y = x - rate * x, y - rate * 100 * y
```

La función completa valida el paso y el número de iteraciones, conserva la posición y calcula $L$ en cada punto. Con Python 3.12+ y Node.js 24+, desde `packages/gradient-curvature` en el repositorio de ejemplos:

```bash
python3 -m unittest discover -s tests -v
python3 descent.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación de las cuatro trayectorias del visor con Python y una prueba de navegador en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/gradient-curvature/README.md) documenta versiones y comandos. No se miden tiempos de ejecución ni se entrena una red neuronal.

## Ejercicio: probar una condición inicial distinta

Deduce qué ocurre con $\eta=0{,}021$ si empezamos en $(2,0)$. Añade a una copia del laboratorio la posibilidad de elegir ese punto inicial y comprueba la trayectoria. Después inicia con una Y pequeña pero distinta de cero: explica por qué el comportamiento de esa coordenada cambia la conclusión a largo plazo.

La serie continúa con [probabilidad y Bayes](/posts/probabilidad-bayes-prior-alertas), donde cambiaremos de una trayectoria determinista a la interpretación de información incierta.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [Deep Learning: optimización para modelos profundos](https://www.deeplearningbook.org/contents/optimization.html).
- [Deep Learning: cálculo numérico y condicionamiento](https://www.deeplearningbook.org/contents/numerical.html).
- [MIT OpenCourseWare: cálculo matricial](https://ocw.mit.edu/courses/18-s096-matrix-calculus-for-machine-learning-and-beyond-january-iap-2023/pages/lecture-notes-and-readings/).
