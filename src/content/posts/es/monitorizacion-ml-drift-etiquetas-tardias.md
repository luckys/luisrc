---
id: "P162-DRIFT"
title: "Monitorizar modelos: detectar drift sin confundirlo con pérdida de calidad"
published: "2026-11-30T13:00:00Z"
locale: "es"
translationKey: "ml-monitoring-drift-delayed-labels"
slug: "monitorizacion-ml-drift-etiquetas-tardias"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P093", "P095", "P161-SERVING"]
description: "Inyecta cambios sintéticos en un modelo Iris y compara señales de drift con la accuracy cuando llegan las etiquetas."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "drift", "monitorizacion", "incertidumbre"]
---

La distribución de una característica ha cambiado y salta una alerta. ¿Significa que el modelo predice peor? No necesariamente. También puede ocurrir lo contrario: las entradas parecen similares a las de antes, pero la relación entre esas entradas y la respuesta correcta ha cambiado.

Vamos a observar ambos casos con el clasificador Iris de la [entrega sobre serving](/posts/serving-modelos-api-validacion-carga). Inyectaremos un cambio numérico y una permutación artificial de etiquetas. Son experimentos controlados, no observaciones de un servicio real.

## Qué podemos observar sin etiquetas

En una aplicación de inferencia es posible registrar señales disponibles al recibir una solicitud: distribución de entradas, valores ausentes, errores de esquema, latencia y distribución de predicciones. Estas métricas ayudan a detectar cambios, pero no nos dicen directamente cuántas predicciones son correctas.

**Data drift** suele referirse a un cambio en la distribución de los datos observados. **Covariate drift** se usa para cambios en las entradas; según el contexto, algunas definiciones añaden hipótesis sobre la relación entre entradas y etiquetas. Aquí usaremos el término de forma descriptiva y diremos exactamente qué variable cambia.

El **concept drift** se refiere a un cambio en la relación entre las entradas y el objetivo. Comprobarlo requiere información sobre ese objetivo o hipótesis adicionales. Una métrica de entrada que permanece estable no demuestra que la calidad siga siendo la misma.

```text
solicitudes → entradas y predicciones → señales disponibles ahora
                   │
                   └→ etiquetas posteriores → métricas de calidad
```

La etiqueta puede tardar horas, días o más en conocerse. Mientras tanto, una alerta de drift es una señal para investigar, no una medición de accuracy.

## Un cambio sintético sobre Iris

Reutilizamos la versión `3` del modelo del laboratorio de MLflow y la misma partición Iris que ya se había utilizado allí. Tomamos `90` ejemplos de entrenamiento como referencia y `30` de test como muestra reciente. Esos 30 ejemplos ya participaron en la evaluación anterior, así que **no constituyen un test nuevo e independiente**.

Comparamos tres condiciones:

1. **Sin cambio:** los 30 ejemplos recientes tal como están.
2. **Entrada desplazada:** sumamos `1,5 cm` a la longitud del sépalo y conservamos las etiquetas originales.
3. **Etiquetas permutadas:** conservamos las entradas y predicciones de la primera condición, pero rotamos artificialmente las tres etiquetas.

La tercera condición es un experimento extremo que cambia la correspondencia de etiquetas por construcción. Puede ilustrar una diferencia en la relación entre entrada y objetivo, pero también se parece a un error de codificación de etiquetas. No demuestra que un sistema real haya sufrido concept drift ni identifica su causa.

## Comparar distribuciones con PSI

Para una sola característica dividimos los valores en cuatro intervalos fijos: menores que `5`, de `5` a menos de `6`, de `6` a menos de `7` y desde `7 cm`. El **population stability index** (**PSI**) compara las proporciones de referencia `p` y recientes `q`:

```text
PSI = suma de (q − p) × ln(q / p) para cada intervalo
```

En este laboratorio sumamos `0,5` a cada recuento antes de normalizar para evitar divisiones entre cero. Los intervalos, el suavizado y el tamaño de muestra afectan al resultado. No hay que trasladar un umbral sin más entre variables o aplicaciones.

Así calculamos el PSI con **NumPy** a partir de los valores de ambas muestras:

```python
import numpy as np

edges = [-np.inf, 5, 6, 7, np.inf]
reference_counts = np.histogram(reference, bins=edges)[0]
current_counts = np.histogram(current, bins=edges)[0]

# Sumamos el mismo pseudoconteo a cada intervalo y normalizamos.
p = (reference_counts + 0.5) / (len(reference) + 0.5 * len(reference_counts))
q = (current_counts + 0.5) / (len(current) + 0.5 * len(current_counts))
psi = np.sum((q - p) * np.log(q / p))
```

`reference` y `current` contienen observaciones numéricas no vacías y finitas. El resultado resume el cambio entre intervalos; no indica por sí solo qué ha causado ese cambio ni cómo afecta a cada predicción.

![Distribuciones de longitud del sépalo y PSI para tres condiciones sintéticas](/assets/visuals/ml-drift/drift.png)

| Condición | PSI | Alerta con umbral ilustrativo `0,2` | Valores recientes fuera del rango observado en entrenamiento |
| --- | ---: | --- | ---: |
| Sin cambio | 0,121 | No | 0 de 30 |
| Entrada desplazada | 1,783 | Sí | 9 de 30 |
| Etiquetas permutadas | 0,121 | No | 0 de 30 |

Contar valores fuera del mínimo y máximo observados en una sola variable es una señal simple, **no un detector completo de out-of-distribution** (**OOD**). Un punto puede estar dentro de todos los rangos individuales y, aun así, presentar una combinación poco habitual; uno fuera de rango tampoco implica automáticamente que la predicción sea errónea.

El umbral `0,2` se fijó para ilustrar una alerta. No lo hemos calibrado con datos históricos ni optimizado sus falsas alarmas. El hecho de que el PSI sea distinto de cero incluso sin intervención refleja, entre otras cosas, que comparamos muestras diferentes de 90 y 30 elementos.

## Cuando llegan las etiquetas

Con las etiquetas disponibles podemos calcular la accuracy de cada condición:

| Condición | Aciertos | Accuracy | Intervalo Wilson aproximado del 95 % |
| --- | ---: | ---: | --- |
| Sin cambio | 28/30 | 93,3 % | 78,7–98,2 % |
| Entrada desplazada | 23/30 | 76,7 % | 59,1–88,2 % |
| Etiquetas permutadas | 1/30 | 3,3 % | 0,6–16,7 % |

En este ejemplo el desplazamiento de entrada coincide con una caída de accuracy. La permutación mantiene exactamente las mismas entradas y predicciones que la condición sin cambio, por lo que las señales de entrada no detectan la alteración; solo al comparar con las nuevas etiquetas observamos que cambia el resultado medido.

Los intervalos Wilson ilustran la incertidumbre de una proporción con muestra pequeña bajo un modelo binomial. La partición es estratificada por clase, de modo que sus hipótesis no describen perfectamente este diseño; no debemos leerlos como garantías exactas. Tampoco hemos calculado un intervalo para la diferencia emparejada entre condiciones.

### La diferencia es conocida; los cambios por caso no

El descenso observado es `23/30 − 28/30 = −5/30`, unos **−16,7 puntos porcentuales** en esta muestra. Las dos condiciones usan los mismos 30 ejemplos, así que las comparaciones de acierto están emparejadas. Para estudiar esa relación necesitaríamos saber, para cada ejemplo, si fue correcto en ambas condiciones, solo en una o en ninguna.

El informe archivado conserva los dos recuentos agregados, pero no esa tabla por caso. Los datos publicados son compatibles con tres tablas distintas:

| Correcto en ambas | Solo sin cambio | Solo desplazada | Incorrecto en ambas |
| ---: | ---: | ---: | ---: |
| 21 | 7 | 2 | 0 |
| 22 | 6 | 1 | 1 |
| 23 | 5 | 0 | 2 |

En todas, la primera condición acierta `28` veces y la segunda `23`. Sin embargo, los casos cuyo resultado cambia pueden ser `9`, `7` o `5`. Por ejemplo, en la primera fila siete ejemplos pasan de correcto a incorrecto y dos pasan de incorrecto a correcto; el balance sigue siendo cinco aciertos menos. **No sabemos cuál de las tres filas ocurrió** a partir del informe agregado.

```bash
python3 packages/ml-drift/paired_bounds.py
python3 -m unittest discover -s packages/ml-drift -p test_paired_bounds.py -v
```

El script enumera las tablas compatibles con los recuentos archivados; no calcula un intervalo de confianza ni reconstruye predicciones individuales. Para una comparación emparejada de verdad habría que conservar identificadores estables y el resultado de cada condición, respetando la política de datos. Algunas técnicas para diferencias de proporciones emparejadas utilizan explícitamente esas celdas, como muestra la [documentación de statsmodels](https://www.statsmodels.org/dev/generated/statsmodels.stats.proportion.confint_proportions_paired.html). Incluso disponiendo de ellas, habría que tener en cuenta el muestreo estratificado y la falta de independencia respecto al test usado anteriormente.

## La incertidumbre también afecta al drift

El laboratorio calcula un intervalo bootstrap percentil aproximado del 95 % para el PSI, remuestreando por separado referencia y muestra reciente mil veces con semilla fija. Para la condición sin cambio obtuvo aproximadamente `0,023–0,656`; para la entrada desplazada, `1,028–3,178`.

Son intervalos descriptivos de este procedimiento, con bins fijos y una muestra muy pequeña. El bootstrap de una estadística como PSI puede tener sesgo y no sustituye una calibración de alertas. Por ejemplo, el intervalo de la condición sin cambio atraviesa el umbral ilustrativo: conviene investigar la variabilidad y el coste de falsas alarmas antes de automatizar decisiones.

Si las observaciones proceden de los mismos usuarios, dispositivos o sesiones, además puede haber dependencia. Remuestrear filas como si fueran independientes no representaría bien esa estructura; habría que diseñar la evaluación y el remuestreo considerando la unidad adecuada.

## Diseñar alertas útiles

Una alerta debe indicar qué cambió, qué ventana temporal y población se comparan, el volumen de datos y qué acción se espera. Es útil separar fallos de contrato o disponibilidad del servicio de cambios estadísticos y de métricas de calidad con etiquetas tardías.

Antes de reentrenar automáticamente, conviene comprobar si hubo cambios de esquema, unidades, instrumentación o mezcla de usuarios. También hay que revisar cómo se obtienen las etiquetas y si llegan para todos los casos o solo para una parte. Sin esas comprobaciones, reentrenar puede incorporar un error de datos en lugar de resolverlo.

## Reproducir el laboratorio

El [código y el informe](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-drift) conservan bins, suavizado, semillas, predicciones agregadas e intervalos. La prueba valida que una distribución comparada consigo misma tenga PSI cero, que el suavizado evite divisiones por cero y que el remuestreo con la misma semilla sea reproducible.

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" -e MPLCONFIGDIR=/tmp/mpl -e OPENBLAS_NUM_THREADS=1 \
  -v "$PWD/packages:/work" -w /work/ml-drift --entrypoint python \
  ghcr.io/mlflow/mlflow@sha256:752d6d7e9fae6c321a67632fdc835b42b2d39f6dd6d684e483f4de0772743e81 \
  -m unittest -v test_monitor.py
```

La ejecución completa carga el artefacto local de confianza de la versión 3 tras comprobar su hash. Ese artefacto usa pickle y no debe sustituirse por archivos no fiables. El ejemplo no conecta una fuente de métricas en vivo ni espera etiquetas reales: ambas fases se simulan sobre datos conocidos.

## Para seguir aprendiendo

- [Evidently: data drift](https://docs.evidentlyai.com/metrics/explainer_drift), para revisar opciones de comparación y sus límites.
- [Google: The ML Test Score](https://research.google.com/pubs/pub45742.html), sobre pruebas y monitorización de sistemas de ML.
- [Código, gráfica e informe](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-drift).
- [Etiquetas tardías y cohortes](/posts/ml-etiquetas-tardias-cohortes-sesgo), para ver cómo cambia una métrica cuando los resultados llegan en momentos distintos.
