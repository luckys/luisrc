---
id: P081-AGREGACION
title: 'Por qué promediar dos p95 no da el p95 global'
published: 2026-10-18T00:05:30Z
locale: es
translationKey: aggregate-percentiles-histograms
slug: percentiles-locales-globales-histogramas
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P081]
description: 'Dos ejemplos con idénticos percentiles locales muestran qué información se pierde y cómo un histograma permite acotar el percentil combinado.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, estadistica, percentiles, observabilidad]
---

Dos instancias informan de p95 de 10 y 100 milisegundos. Una atiende tantas peticiones como la otra. ¿Podemos concluir que el p95 global es 55 milisegundos?

No: esos dos números no conservan cómo se reparten las observaciones. En la [introducción a distribuciones y percentiles](/posts/distribuciones-media-percentiles-latencia) señalamos este límite. Aquí construiremos dos conjuntos que tienen **los mismos p95 locales y el mismo número de muestras**, pero distintos p95 globales.

## Primero hay que fijar cómo se calcula el percentil

Usaremos **nearest-rank**: ordenamos $n$ valores y tomamos la posición $\lceil0{,}95n\rceil$, contando desde uno. Con 20 observaciones, el p95 es la número 19; con 40, es la número 38.

Hay otras convenciones. El artículo anterior utilizó interpolación lineal sobre $(n-1)p$; por eso dos herramientas pueden dar resultados diferentes para la misma muestra sin que una haya cometido necesariamente un error. Antes de comparar, hay que fijar método, ventana y población. [NIST describe varias definiciones de percentil](https://www.itl.nist.gov/div898/handbook/prc/section2/prc262.htm).

## Dos escenarios con los mismos resúmenes

Las latencias son ficticias y están en milisegundos. La instancia B conserva siempre esta muestra ordenada: dieciocho valores de 10, uno de 100 y uno de 1000. Su valor número 19 es 100, así que su p95 es 100 ms.

La muestra de A cambia entre dos escenarios:

| Muestra de A | p95 de A | p95 de B | Promedio de p95 locales | p95 de las 40 muestras |
| --- | ---: | ---: | ---: | ---: |
| Veinte valores de 10 ms | 10 ms | 100 ms | 55 ms | **10 ms** |
| Diecinueve valores de 10 ms y uno de 1000 ms | 10 ms | 100 ms | 55 ms | **100 ms** |

En el primer escenario hay 38 valores de 10 ms al juntar ambas muestras: el número 38 es 10. En el segundo hay 37 valores de 10 ms y después uno de 100: el número 38 es 100.

<img src="/assets/visuals/percentile-aggregation/agregacion.svg" alt="Dos escenarios tienen p95 locales de 10 y 100 milisegundos, pero su p95 global es 10 en uno y 100 en el otro." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba el visor interactivo](/assets/interactive/percentile-aggregation/index.html). Cambia el último valor de A y observa el resultado global y los conteos de los intervalos.

Como las instancias tienen el mismo número de observaciones, el promedio ponderado por cantidad también es 55 ms en ambos escenarios. No puede distinguirlos: la información necesaria ya no está en los dos p95 locales.

## Por qué una media sí se combina de otra manera

Para obtener una media global, podemos sumar las sumas y dividir entre el total de observaciones. Si solo tenemos medias locales y cantidades, podemos ponderar cada media por su cantidad. La suma es una operación que conserva la información necesaria para esa pregunta.

Un percentil depende de una **posición en el orden combinado**. Conocer una posición de cada muestra no nos dice dónde quedarán todas las demás al mezclarlas. Guardar solo p95 y cantidad no permite reconstruir el p95 global en general.

Eso no significa que debamos guardar siempre cada latencia individual. Un **histograma** o una estructura de resumen agregable puede ser una alternativa, con compromisos de precisión y almacenamiento.

## Agregar buckets conserva intervalos, no valores exactos

El laboratorio usa tres buckets **no acumulativos**, con límites superiores inclusivos:

1. Latencias de 0 hasta 10 ms.
2. Latencias mayores de 10 y hasta 100 ms.
3. Latencias mayores de 100 ms.

En el primer escenario, los conteos combinados son `[38, 1, 1]`. La observación número 38 está en el primer bucket. En el segundo son `[37, 1, 2]`, por lo que la observación número 38 está en el segundo.

Eso permite acotar el p95: en el primer caso está entre 0 y 10 ms; en el segundo, en el intervalo $(10,100]$ ms. Como además conservamos las muestras originales, sabemos que en estos datos concretos son 10 y 100. **El histograma por sí solo no conserva esos valores exactos.**

Para sumar histogramas, sus límites y significado deben ser compatibles. También hay que comparar el mismo tipo de operación, unidades, población y ventana. El helper del laboratorio rechaza límites distintos y conteos mal formados; no implementa interpolación.

Los histogramas clásicos de Prometheus suelen exponer buckets acumulativos y sus herramientas calculan estimaciones con sus propias reglas. Nuestro formato no acumulativo es didáctico: no se puede copiar una fórmula entre ambos sin adaptar la representación. La [documentación de Prometheus sobre histogramas](https://prometheus.io/docs/practices/histograms/) explica por qué las distribuciones agregables permiten calcular cuantiles de un conjunto de instancias y cuáles son sus límites.

## Reproducir la cuenta

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/percentile-aggregation/percentiles.py) incluye ambas muestras, el cálculo nearest-rank y la agregación de buckets. Esta es la función completa del percentil; `_validate` comprueba que las latencias sean finitas y no negativas:

```python
def nearest_rank(values, probability):
    if not values or not math.isfinite(probability) or not 0 < probability <= 1:
        raise ValueError('muestra vacía o probabilidad fuera de (0, 1]')
    _validate(values)
    ordered = sorted(values)
    return ordered[math.ceil(probability * len(ordered)) - 1]
```

Con Python 3.12+ y Node.js 24+, desde `packages/percentile-aggregation` en el repositorio de ejemplos:

```bash
python3 -m unittest discover -s tests -v
python3 percentiles.py
node --test tests/*.test.mjs
```

Pasan cinco pruebas Python, una comparación del visor con Python en ambos escenarios y una prueba en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/percentile-aggregation/README.md) documenta las versiones y los comandos del navegador.

Estas 40 latencias no proceden de una red ni permiten estimar la incertidumbre de un servicio real. El ejemplo demuestra una pérdida de información, no una recomendación universal de límites para histogramas.

## Ejercicio: estrechar un bucket

Añade un límite de 50 ms a ambos histogramas. Vuelve a agregarlos y determina en qué intervalo cae la observación número 38 en cada escenario. Comprueba que sigues sin conocer necesariamente el valor exacto a partir del bucket. Después cambia el límite solo en uno de los histogramas: la función debe rechazar la combinación.

La siguiente entrega trata de [inferir a partir de muestras y expresar incertidumbre](/posts/inferencia-bootstrap-intervalos-confianza).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [NIST: definiciones y estimación de percentiles](https://www.itl.nist.gov/div898/handbook/prc/section2/prc262.htm).
- [Prometheus: histogramas y summaries](https://prometheus.io/docs/practices/histograms/).
- [Prometheus: funciones para histogramas](https://prometheus.io/docs/prometheus/latest/querying/functions/).
