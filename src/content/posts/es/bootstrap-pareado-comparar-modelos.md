---
id: ML-PAIRED-BOOTSTRAP
title: 'Bootstrap pareado: comparar dos modelos sin romper la relación entre casos'
published: 2026-10-18T01:09:30Z
locale: es
translationKey: ml-paired-bootstrap-models
slug: bootstrap-pareado-comparar-modelos
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P095]
description: 'Compara distribuciones bootstrap pareadas e independientes para entender qué incertidumbre conserva cada remuestreo.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, estadistica, bootstrap, experimentos]
---

Dos modelos clasifican los mismos casos y uno comete menos errores. Queremos saber cuánto podría variar esa diferencia si hubiéramos observado otra muestra. Al aplicar bootstrap, surge una decisión fácil de pasar por alto: ¿remuestreamos las predicciones de cada modelo por separado o mantenemos juntas las dos predicciones de cada caso?

Cuando ambos modelos se evaluaron sobre las mismas observaciones, cada caso aporta un **par de resultados**. En [el artículo sobre experimentos reproducibles](/posts/experimentos-ml-reproducibles-baselines) usamos un *paired bootstrap* sin desarrollar el remuestreo. Ahora lo veremos con cuatro casos inventados y enumeraremos todas las muestras posibles.

## La comparación es caso a caso

Asignamos pérdida `0` a una clasificación correcta y `1` a una incorrecta:

| Caso | Pérdida A | Pérdida B | Diferencia A − B |
| --- | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 |
| 2 | 0 | 0 | 0 |
| 3 | 1 | 0 | 1 |
| 4 | 1 | 1 | 0 |

A se equivoca en dos casos y B en uno. La diferencia de pérdidas medias es $0,5-0,25=0,25$. También podemos obtenerla promediando las cuatro diferencias individuales: $(0+0+1+0)/4=0,25$. Un valor positivo favorece a B según esta pérdida.

No se trata de cuatro casos independientes para A y otros cuatro para B: ambos han respondido a las **mismas cuatro observaciones**. El cuarto caso, por ejemplo, es difícil para ambos. Esa relación puede influir en la variabilidad de la diferencia.

## Remuestrear parejas conserva esa relación

El bootstrap toma muestras con reemplazo del mismo tamaño que la muestra observada. Para una réplica pareada elegimos cuatro índices y usamos esos mismos índices para ambos modelos:

```text
Índices elegidos:       4    3    3    1
Pérdidas de A:          1    1    1    0
Pérdidas de B:          1    0    0    0
Diferencias A − B:      0    1    1    0
Media de la réplica:              0,5
```

El caso 3 puede aparecer dos veces y el caso 2 ninguna. En cada aparición del caso 3 mantenemos juntos sus dos resultados. Como hay cuatro opciones para cada una de las cuatro posiciones, existen $4^4=256$ secuencias posibles, todas con la misma probabilidad bajo este esquema.

Nuestro [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paired-bootstrap-models) las enumera en lugar de generar una muestra aleatoria. Así obtenemos la distribución exacta del **remuestreo de este pequeño conjunto**, no la distribución real de modelos en producción.

| Diferencia remuestreada | Secuencias pareadas |
| ---: | ---: |
| 0 | 81 |
| 0,25 | 108 |
| 0,50 | 54 |
| 0,75 | 12 |
| 1 | 1 |

La diferencia nunca es negativa en estas réplicas: ninguno de los cuatro casos observados tiene una pérdida de B mayor que la de A. Eso es una propiedad del conjunto inventado; el bootstrap no puede crear un tipo de pareja que no hayamos observado.

## Qué cambia si remuestreamos por separado

En el esquema independiente elegimos cuatro índices para A y, por separado, otros cuatro para B. Hay $256\times256=65.536$ combinaciones. Ese procedimiento conserva las pérdidas marginales de cada modelo, pero ya no conserva qué resultados pertenecían al mismo caso.

En este ejemplo aparecen diferencias negativas que no existían al remuestrear las parejas. Por ejemplo, podríamos seleccionar para A cuatro veces un caso sin error y para B cuatro veces el caso con error. No es una réplica de cuatro parejas observadas: mezcla resultados de casos distintos.

<iframe src="/assets/visuals/paired-bootstrap-models/" title="Comparar distribuciones bootstrap" loading="lazy" width="100%" height="1320" style="border:0;border-radius:12px"></iframe>

[Abre el gráfico interactivo](/assets/visuals/paired-bootstrap-models/) para comparar las distribuciones exactas. Las barras expresan la proporción dentro de cada esquema; la tabla también muestra los recuentos.

Cuando los datos proceden realmente de muestras independientes, remuestrearlas por separado puede ser apropiado. Aquí comparamos modelos **sobre los mismos casos**, de modo que el remuestreo pareado respeta esa estructura. La [documentación de SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.bootstrap.html) describe cómo `paired=True` utiliza los mismos índices para las muestras.

## Un intervalo no es una garantía sobre el futuro

Para ilustrar el método percentil, tomamos los percentiles 2,5 y 97,5 de cada distribución exacta. El laboratorio utiliza **rango más cercano**: ordena las réplicas y elige la primera posición acumulada que alcanza cada porcentaje.

| Esquema | Intervalo percentil ilustrativo al 95 % |
| --- | --- |
| Pareado | [0; 0,75] |
| Independiente | [−0,5; 0,75] |

Con solo cuatro casos estos intervalos son muy discretos y no permiten afirmar que tengamos una cobertura fiable para una población real. Otras convenciones de cuantiles, métodos de intervalo y muestras pueden dar extremos diferentes. Tampoco podemos afirmar que un intervalo pareado sea siempre más estrecho: depende de cómo se relacionen los resultados de ambos modelos.

Un intervalo de confianza al 95 % describe el comportamiento de un **procedimiento** bajo sus supuestos a través de muestras repetidas; no significa que exista un 95 % de probabilidad de que el valor fijo esté dentro de este intervalo concreto. El ejercicio de [intervalos de confianza mediante bootstrap](/posts/inferencia-bootstrap-intervalos-confianza) profundiza en esta interpretación.

## Qué incertidumbre queda fuera

Aquí remuestreamos las pérdidas de dos modelos que ya están ajustados. No repetimos el entrenamiento, la búsqueda de hiperparámetros ni la selección entre experimentos. Por tanto, este cálculo no incorpora toda la variabilidad de construir el modelo de nuevo.

También hemos tratado los cuatro casos como unidades intercambiables. Si varias filas pertenecen a la misma persona, máquina o documento, puede ser más apropiado remuestrear **grupos**; con dependencia temporal podría necesitarse un diseño por bloques u otra estrategia justificada. La elección depende de cómo se obtuvieron los datos y de la población a la que queremos generalizar.

Por último, usar el mismo conjunto una y otra vez para elegir modelos puede sobreajustar la selección, aunque después calculemos un intervalo. Conviene mantener una evaluación final apropiada para el procedimiento ya fijado.

## Reproduce la enumeración

El [código y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paired-bootstrap-models) utilizan solo la biblioteca estándar de Python. La diferencia clave es qué índices recibe el segundo modelo:

```python
for first in indices:
    for second in ([first] if paired else indices):
        difference = (sum(a[i] for i in first) - sum(b[i] for i in second)) / n
        counts[difference] += 1
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/paired-bootstrap-models
python3 bootstrap.py
python3 -m unittest -v
```

Las pruebas comprueban los 256 y 65.536 resultados, sus recuentos y los percentiles indicados. La implementación limita el ejemplo a cuatro parejas porque la enumeración crece rápidamente; en problemas mayores se suelen generar muchas réplicas aleatorias con una semilla registrada.

Como ejercicio, cambia la pérdida de B en el caso 1 a `1` y vuelve a ejecutar el programa. ¿Aparecen diferencias pareadas negativas? Explica qué pareja observada permite ahora ese resultado y por qué seguiría siendo necesario disponer de más casos para evaluar un sistema real.

## Referencias

- [SciPy: bootstrap, remuestreo pareado y métodos de intervalo](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.bootstrap.html).
- [scikit-learn: evaluación y selección de modelos](https://scikit-learn.org/stable/modules/cross_validation.html).
