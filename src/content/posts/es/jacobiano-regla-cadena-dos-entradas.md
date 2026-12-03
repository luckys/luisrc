---
id: P078-JACOBIANO
title: 'Jacobianos y regla de la cadena: seguir las dimensiones paso a paso'
published: 2026-10-18T00:02:30Z
locale: es
translationKey: jacobian-chain-rule-two-inputs
slug: jacobiano-regla-cadena-dos-entradas
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P078]
description: 'Calcula el Jacobiano de una función con dos entradas y dos salidas y comprueba el gradiente de una composición mediante diferencias finitas.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, calculo, gradientes, python]
---

Una función recibe dos parámetros y produce dos valores intermedios. Otra combina esos valores en un único objetivo. ¿Cómo sabemos cuánto cambia el resultado si movemos solo el primer parámetro?

En la [introducción a derivadas y regla de la cadena](/posts/derivadas-gradientes-regla-cadena) seguimos una cadena de escalares. Ahora añadiremos una salida intermedia con dos componentes. El objetivo es que cada fila, columna y multiplicación tenga un significado.

## De dos entradas a dos valores intermedios

Definimos una función $f:\mathbb{R}^2\to\mathbb{R}^2$:

$$
f(x,y)=(u_1,u_2)=(x^2+y,\;xy).
$$

Después aplicamos $g:\mathbb{R}^2\to\mathbb{R}$:

$$
L(x,y)=g(f(x,y))=u_1^2+3u_2.
$$

$L$ es una función objetivo sintética elegida para practicar. Puede tomar valores negativos; no representa por sí sola un error cuadrático ni un modelo entrenado.

En el punto $(x,y)=(2,3)$, obtenemos $u_1=7$, $u_2=6$ y $L=7^2+3\times6=67$. Conocer el valor de $L$ todavía no nos dice cómo cambiará al mover cada entrada.

<img src="/assets/visuals/jacobian-chain/regla.svg" alt="Dos entradas pasan por f, que produce dos salidas; g produce un escalar. La regla de la cadena multiplica un Jacobiano de 1 por 2 por otro de 2 por 2." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba el visor interactivo](/assets/interactive/jacobian-chain/index.html). Cambia $x$ e $y$ y observa cómo se recalculan las salidas, el Jacobiano y el gradiente. Los controles están acotados entre −3 y 3; no se entrena ningún modelo.

## El Jacobiano ordena las derivadas parciales

Usaremos la convención **filas para salidas y columnas para entradas**. La primera fila describe cómo cambia $u_1$ al variar $x$ e $y$; la segunda hace lo mismo para $u_2$:

$$
J_f(x,y)=
\begin{bmatrix}
\frac{\partial u_1}{\partial x} & \frac{\partial u_1}{\partial y} \\
\frac{\partial u_2}{\partial x} & \frac{\partial u_2}{\partial y}
\end{bmatrix}
=
\begin{bmatrix}
2x & 1 \\
y & x
\end{bmatrix}.
$$

Por ejemplo, $\partial u_2/\partial x=y$: al derivar respecto a $x$, mantenemos $y$ fija. En $(2,3)$, el Jacobiano es $\begin{bmatrix}4&1\\3&2\end{bmatrix}$ y tiene forma $2\times2$.

Para $g(u_1,u_2)=u_1^2+3u_2$, su Jacobiano es una fila:

$$
J_g(u_1,u_2)=\begin{bmatrix}2u_1 & 3\end{bmatrix}.
$$

En $(u_1,u_2)=(7,6)$ vale $\begin{bmatrix}14&3\end{bmatrix}$ y tiene forma $1\times2$.

## La regla de la cadena combina ambos efectos

La composición aplica primero $f$ y después $g$. Con esta convención, multiplicamos en el orden inverso al recorrido de los datos:

$$
J_L=J_gJ_f
=\begin{bmatrix}14&3\end{bmatrix}
\begin{bmatrix}4&1\\3&2\end{bmatrix}
=\begin{bmatrix}65&20\end{bmatrix}.
$$

Las dimensiones encajan: $(1\times2)(2\times2)=(1\times2)$. El primer resultado suma las dos rutas por las que $x$ afecta a $L$: $14\times4+3\times3=65$. El segundo hace lo mismo para $y$: $14\times1+3\times2=20$.

Si escribimos el gradiente como vector columna, $\nabla L=(65,20)^T$: es la transpuesta de esa fila. Algunas referencias usan otras convenciones de orientación; lo importante es declararla y mantener compatibles las formas. Los [apuntes de cálculo matricial de MIT](https://ocw.mit.edu/courses/18-s096-matrix-calculus-for-machine-learning-and-beyond-january-iap-2023/pages/lecture-notes-and-readings/) presentan el Jacobiano como una transformación lineal y explican la composición.

## Qué nos dice ese gradiente

Para un desplazamiento pequeño $(\Delta x,\Delta y)$, el cambio de primer orden se aproxima por:

$$
\Delta L\approx65\Delta x+20\Delta y.
$$

Si avanzamos en la dirección unitaria $v=(0{,}6,0{,}8)$, la derivada direccional es $\nabla L\cdot v=65(0{,}6)+20(0{,}8)=55$. La dirección tiene norma uno; sin esa condición, el tamaño del vector también escalaría el resultado.

La aproximación es local. No garantiza que un paso grande siga esa predicción ni que una actualización concreta mejore el objetivo. La elección del tamaño de paso se estudia en [descenso de gradiente](/posts/gradiente-descendente-learning-rate-convergencia).

## Comprobar la cuenta con diferencias centrales

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/jacobian-chain/chain.py) implementa las fórmulas analíticas y aproxima cada parcial moviendo una entrada mientras mantiene la otra fija. En $(2,3)$, con $h=10^{-5}$, una ejecución produjo aproximadamente $(65{,}0000000007,\;19{,}9999999992)$.

Archivo: `packages/jacobian-chain/chain.py`, cálculo numérico:

```python
def central_gradient(x: float, y: float, h: float = 1e-5) -> tuple[float, float]:
    if not math.isfinite(h) or h <= 0:
        raise ValueError('h debe ser positivo y finito')
    dx = (evaluate(x + h, y)['loss'] - evaluate(x - h, y)['loss']) / (2 * h)
    dy = (evaluate(x, y + h)['loss'] - evaluate(x, y - h)['loss']) / (2 * h)
    return dx, dy
```

El archivo completo importa `math` y define `evaluate`. Las pequeñas diferencias respecto a $(65,20)$ son esperables con coma flotante. Las pruebas comparan con tolerancia en varios puntos y comprueban también la derivada direccional.

Una coincidencia numérica en unos puntos ayuda a detectar errores, pero no demuestra la fórmula en todo el dominio. Tampoco resuelve automáticamente puntos no diferenciables: en una esquina, las diferencias centrales pueden devolver un número aunque no exista una derivada ordinaria. La [documentación de autograd de PyTorch](https://docs.pytorch.org/docs/stable/notes/autograd.html#gradients-for-non-differentiable-functions) describe cómo trata operaciones no diferenciables; este laboratorio no ejecuta autograd.

## Ejecutar el ejemplo

Con Python 3.12+ y Node.js 24+, desde `packages/jacobian-chain` en el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/jacobian-chain):

```bash
python3 -m unittest discover -s tests -v
python3 chain.py
node --test tests/*.test.mjs
```

Pasan seis pruebas Python, una comparación del cálculo del visor con Python en 49 puntos y una prueba de navegador en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/jacobian-chain/README.md) documenta las versiones, los comandos del navegador y los límites. Los resultados son cálculos locales, no medidas de rendimiento.

## Ejercicio: cambiar el punto

Calcula a mano $u$, $J_f$, $J_g$ y $\nabla L$ en $(1,1)$. Después usa el visor y compara. Para comprobar la primera componente numéricamente, mantén $y=1$ fija y aplica diferencias centrales a $x$. Explica qué resultado cambia si en lugar de fijar $y$ también la desplazas.

A continuación veremos [cómo usar un gradiente para actualizar parámetros](/posts/gradiente-descendente-learning-rate-convergencia).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [MIT OpenCourseWare: cálculo matricial y regla de la cadena](https://ocw.mit.edu/courses/18-s096-matrix-calculus-for-machine-learning-and-beyond-january-iap-2023/pages/lecture-notes-and-readings/).
- [PyTorch: gradientes de funciones no diferenciables](https://docs.pytorch.org/docs/stable/notes/autograd.html#gradients-for-non-differentiable-functions).
- [Python: representación de coma flotante](https://docs.python.org/3/tutorial/floatingpoint.html).
