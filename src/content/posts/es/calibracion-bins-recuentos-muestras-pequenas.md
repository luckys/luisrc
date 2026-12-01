---
id: ML-CALIBRATION-BIN-COUNTS
title: 'Una curva de calibración con solo dos casos por punto: cómo leerla'
published: 2026-10-18T01:08:30Z
locale: es
translationKey: ml-calibration-bin-counts
slug: calibracion-bins-recuentos-muestras-pequenas
draft: true
status: draft
math: false
level: intermedio
prerequisites: [P094]
description: 'Compara cinco y diez grupos de las mismas predicciones para entender por qué una curva de calibración necesita recuentos y contexto.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, calibracion, estadistica, evaluacion]
---

Un punto de una curva de calibración indica que el modelo asignó una probabilidad media del 95 % y que el 100 % de los casos fue positivo. ¿Es una prueba de buena calibración? La respuesta cambia si ese punto representa dos casos o dos mil.

En [calibración, interpretabilidad y equidad](/posts/calibracion-interpretabilidad-equidad-modelos) dejamos como ejercicio contar los ejemplos de cada **bin**. Vamos a ilustrar esa comparación con otro conjunto de veinte predicciones ficticias, agrupadas primero en cinco intervalos y después en diez.

## Qué representa cada punto

Una **calibration curve** agrupa probabilidades predichas y compara dos promedios en cada grupo: la probabilidad media anunciada por el modelo y la proporción de resultados positivos observados. Una diagonal sirve de referencia para esos dos valores.

Por ejemplo, si un bin contiene probabilidades 0,91 y 0,99, su media es 0,95. Si ambos resultados son positivos, la frecuencia observada es 2/2, es decir, 1,00. Ese punto usa **dos observaciones**. Si una hubiera resultado negativa, la frecuencia sería 1/2, o 0,50. La predicción media no habría cambiado.

Esa sensibilidad no demuestra que el modelo esté bien o mal calibrado en la población. Nos indica que, con tan pocos datos, el punto aislado dice poco sobre lo que ocurriría con más casos comparables.

## Cinco bins y diez bins sobre la misma muestra

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/calibration-bin-counts) utiliza intervalos de ancho uniforme entre 0 y 1. Incluye el límite izquierdo de cada intervalo y excluye el derecho, salvo el último, que incluye 1. Por ejemplo, con diez bins, 0,90 pertenece a `[0,9, 1,0]`. Otras herramientas pueden usar una convención distinta en los límites: compruébala antes de comparar resultados.

<img src="/assets/visuals/calibration-bin-counts/counts.svg" alt="Cinco bins contienen cuatro casos cada uno; al dividirlos en diez, los recuentos son dos, dos, cuatro, cero, dos, dos, dos, dos, dos y dos." width="920" height="470" loading="lazy" style="width:100%;height:auto" />

[Ampliar la gráfica](/assets/visuals/calibration-bin-counts/counts.svg).

El último grupo cambia así:

| División | Intervalo | Casos | Probabilidad media | Proporción positiva |
| --- | --- | ---: | ---: | ---: |
| Cinco bins | 0,8 a 1,0 | 4 | 0,89 | 3/4 = 0,75 |
| Diez bins | 0,9 a 1,0 | 2 | 0,95 | 2/2 = 1,00 |

No han cambiado las predicciones ni las etiquetas. Cambiaron los límites que deciden qué casos se agrupan. Con diez bins también hay un intervalo **vacío**, de 0,3 a menos de 0,4: no tiene una frecuencia positiva de cero, sino que no hay datos para calcularla.

Más bins pueden mostrar diferencias que quedan ocultas al agrupar, pero reparten la misma muestra entre más grupos. La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.calibration_curve.html) señala que bins más numerosos requieren más datos y que los vacíos no aparecen en los arrays que devuelve su función.

## Los recuentos del artículo anterior

El laboratorio también carga las **180 predicciones de validation** archivadas en el ejemplo anterior. Estas son algunas filas del cálculo, redondeadas a tres decimales:

| División | Intervalo | Casos | Probabilidad media | Proporción positiva |
| --- | --- | ---: | ---: | ---: |
| Cinco bins | 0,8 a 1,0 | 15 | 0,913 | 1,000 |
| Diez bins | 0,8 a menos de 0,9 | 3 | 0,842 | 1,000 |
| Diez bins | 0,9 a 1,0 | 12 | 0,930 | 1,000 |

Por tanto, el punto superior de la curva de cinco bins resume quince casos, pero al dividirlo aparece un grupo con solo tres. La coincidencia del 100 % observado en este conjunto sintético no garantiza que el siguiente caso sea positivo ni que la calibración se mantenga fuera de validation.

La división en diez bins produce recuentos `94, 29, 11, 5, 9, 9, 4, 4, 3, 12`, que suman 180. La gráfica anterior representa el ejemplo de veinte casos; esta tabla utiliza el archivo de resultados del laboratorio original.

## Cómo se calcula el recuento

En [bins.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/calibration-bin-counts/bins.py) asignamos cada par de probabilidad y etiqueta a un grupo. Este fragmento utiliza la convención del ejemplo e incluye 1 en el último bin:

```python
groups = [[] for _ in range(bins)]
for score, label in zip(scores, labels):
    groups[min(int(score * bins), bins - 1)].append((score, label))
```

La función completa devuelve el recuento, la probabilidad media y la proporción positiva. Para un grupo vacío devuelve `None` en las dos últimas cantidades. Es una implementación educativa de intervalos uniformes, no una API estadística general; los límites de coma flotante merecen especial cuidado si se necesitan comparaciones exactas entre herramientas.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/calibration-bin-counts
python3 bins.py
python3 -m unittest -v
```

Las pruebas comprueban los recuentos, el grupo vacío, las medias y los extremos 0, 0,5 y 1. Los datos se construyeron para enseñar el efecto del binning: no proceden de un clasificador entrenado.

## Qué revisar antes de sacar conclusiones

Acompaña la curva con recuentos o un histograma de probabilidades, y describe cómo construiste los bins. Los intervalos uniformes mantienen el mismo ancho; los basados en cuantiles intentan agrupar cantidades similares de predicciones y pueden tener anchos distintos. Los empates y las fronteras requieren revisar la implementación.

Incluso con bins más grandes puede haber incertidumbre y diferencias entre subgrupos o periodos. Si los casos están relacionados entre sí, tampoco podemos tratar automáticamente cada fila como una observación independiente. Un análisis útil necesita datos de evaluación adecuados, separación respecto al ajuste y atención a esas dependencias.

Como ejercicio, cambia una de las dos etiquetas del último bin de 1 a 0 y ejecuta el laboratorio de nuevo. Observa el punto con diez bins y el grupo más amplio con cinco. Después pregúntate cuántos casos necesitarías y cómo los seleccionarías antes de tomar una decisión real.

## Referencias

- [scikit-learn: calibration_curve y bins vacíos](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.calibration_curve.html).
- [scikit-learn: calibración e histogramas de predicciones](https://scikit-learn.org/stable/modules/calibration.html).
