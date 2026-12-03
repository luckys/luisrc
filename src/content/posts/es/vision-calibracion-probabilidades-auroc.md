---
id: "P145-CALIBRATION"
title: "Calibración en visión artificial: una puntuación alta no siempre es una probabilidad fiable"
published: "2026-11-28T22:00:00Z"
locale: "es"
translationKey: "vision-calibration-probabilities-auroc"
slug: "vision-calibracion-probabilidades-auroc"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P093", "P145-SHIFT"]
description: "Compara AUROC, average precision y diagramas de fiabilidad para entender qué nos dicen las puntuaciones de un modelo visual."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["vision-artificial", "calibracion", "evaluacion", "probabilidades"]
---

Un modelo asigna una puntuación de `0,9` a una región de una imagen. ¿Significa que hay un 90 % de probabilidad de que sea correcta? No necesariamente. Para interpretar una puntuación de esa manera necesitamos comprobar cómo se relaciona con los resultados observados, y esa relación puede cambiar cuando cambian los datos.

En el [experimento anterior](/posts/robustez-vision-desenfoque-cambios-brillo) vimos que una red de segmentación producía muchas falsas alarmas cuando aumentábamos el brillo de imágenes sintéticas. Ahora examinaremos sus puntuaciones antes de aplicar el umbral. Compararemos el orden que establece el modelo con la fiabilidad de los valores que devuelve.

## Qué significa estar calibrado

Imagina un gran grupo de predicciones a las que un modelo asigna valores próximos a `0,8`. Si, bajo las condiciones que estamos evaluando, alrededor del 80 % de ellas corresponde al evento positivo, esa zona de puntuaciones muestra una buena concordancia entre lo predicho y lo observado. Un **diagrama de fiabilidad** agrupa predicciones y compara ambas cantidades.

Para una segmentación binaria, podemos hacer esa comparación **por píxel**: la puntuación se refiere a si un píxel pertenece o no a la máscara positiva. Esto es distinto de la probabilidad de que una imagen completa contenga un defecto o de que un objeto detectado sea correcto. Cada pregunta necesita una unidad de evaluación y una etiqueta adecuadas.

Estar bien calibrado en una población tampoco garantiza que cada predicción individual sea correcta, ni que la calibración se mantenga en todos los subgrupos o después de un cambio de distribución. Además, una curva cercana a la diagonal con pocos ejemplos puede ocultar mucha incertidumbre.

## AUROC y calibración responden a preguntas diferentes

**AUROC** resume la curva de tasa de verdaderos positivos frente a tasa de falsos positivos al recorrer los umbrales. También puede interpretarse, con la convención habitual para empates, como la capacidad de ordenar un positivo por encima de un negativo elegidos de la distribución evaluada.

Esa pregunta trata del **orden**. Una transformación estrictamente creciente puede cambiar los valores de las puntuaciones sin cambiar ese orden ni el AUROC. Por eso un AUROC alto no demuestra que `0,9` corresponda a una frecuencia observada del 90 % ni que un umbral concreto produzca pocas falsas alarmas.

**Average precision** (**AP**) resume información de la curva precision-recall y también depende del orden de las puntuaciones, de la definición de la métrica y de la población evaluada. En este artículo se trata de AP para **clasificación binaria de píxeles**, no del AP de detección de objetos que requiere emparejar cajas. La prevalencia de positivos influye en la interpretación de precision y AP: hay que comunicarla junto al resultado.

## El mismo modelo bajo dos condiciones

Reentrenamos la red sintética de la entrega anterior con las mismas semillas y parámetros. Después calculamos su salida tras la función sigmoide para las mismas 48 imágenes de test, primero sin cambios y después sumando `0,15` al brillo y recortando los valores al intervalo `[0, 1]`. No volvemos a entrenar ni recalibramos el modelo entre condiciones.

Cada imagen tiene `32 × 32` píxeles: el análisis agrupa **49.152 píxeles**, de los que **1.112** son positivos según las máscaras de referencia, alrededor del **2,26 %**. Los píxeles vecinos pertenecen a las mismas imágenes y están relacionados; no son 49.152 ejemplos independientes para estimar incertidumbre.

| Condición | AUROC por píxel | AP por píxel | Brier por píxel |
| --- | ---: | ---: | ---: |
| Original | 0,99996 | 0,99842 | 0,00118 |
| Brillo +0,15 | 0,99955 | 0,98533 | 0,07648 |

El AUROC sigue siendo alto en ambas condiciones: las puntuaciones todavía tienden a ordenar los píxeles positivos por encima de los negativos. Sin embargo, con el umbral fijo `0,5`, el caso de mayor brillo produjo **4.849 falsos positivos** en este mismo test. Esa combinación no es contradictoria: una buena ordenación global y un punto de corte operativo son cosas distintas.

El **Brier score** binario promedia el error cuadrático entre cada puntuación y su etiqueta `0` o `1`:

```text
Brier = media de (puntuación - etiqueta)²
```

Un valor menor indica menor error cuadrático en la muestra evaluada. No mide solo calibración: también está influido por otros aspectos, incluida la capacidad de distinguir casos. En un conjunto con muchos negativos, además, un promedio global puede ocultar errores relevantes en la clase minoritaria.

## Construir un diagrama de fiabilidad

Dividimos el intervalo `[0, 1]` en diez grupos de igual anchura. Dentro de cada grupo calculamos la puntuación media y la proporción de píxeles realmente positivos. Los grupos vacíos se omiten; el último incluye la puntuación `1`. La diagonal indica dónde coincidirían ambas cantidades para cada punto representado.

![Diagrama de fiabilidad y número de píxeles por intervalo para imágenes originales y con brillo aumentado](/assets/visuals/visual-calibration/reliability.png)

En el intervalo `[0,9; 1]` de la condición con brillo aumentado hay **1.953 píxeles**. Su puntuación media es aproximadamente `0,991`, pero la proporción positiva observada es `0,569`. En esa agrupación concreta, interpretar la puntuación media como frecuencia de positivos sobrestimaría considerablemente lo observado.

La gráfica de la derecha muestra el tamaño de los intervalos en escala logarítmica. Es necesaria porque los grupos no tienen el mismo número de píxeles. Por ejemplo, con las imágenes originales el intervalo `[0,5; 0,6)` contiene solo 26 píxeles, mientras que el primero contiene 47.720. Un punto calculado con pocos píxeles y procedente de unas pocas imágenes no merece la misma confianza que una observación amplia y representativa.

El agrupamiento también afecta a la lectura: los intervalos de igual anchura son una decisión del análisis. Otras particiones pueden revelar u ocultar patrones diferentes. En un estudio real sería útil revisar tamaños, incertidumbre, subgrupos y una distribución de puntuaciones, además del diagrama.

<iframe src="/assets/visuals/visual-calibration-explorer/reliability-demo.html" title="Explorar los intervalos de calibración visual" loading="lazy" width="100%" height="1600" style="border:0;border-radius:12px"></iframe>

[Abre el visor de calibración](/assets/visuals/visual-calibration-explorer/reliability-demo.html) para cambiar de condición y consultar la puntuación media, la proporción positiva y el número de píxeles de cada intervalo. El visor lee el informe archivado del experimento: no vuelve a entrenar el modelo ni genera nuevas observaciones.

## Cómo se calculan los grupos

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-calibration) conserva el informe, la gráfica y las pruebas. Esta es la parte que asigna cada puntuación a un grupo, incluyendo `1` en el último:

```python
groups = np.minimum((probabilities * bins).astype(int), bins - 1)
for index in range(bins):
    selected = groups == index
    if selected.any():
        mean_score = probabilities[selected].mean()
        positive_rate = labels[selected].mean()
```

La función completa valida que las etiquetas sean binarias, que las puntuaciones estén entre `0` y `1` y que ambas listas tengan el mismo tamaño. El experimento calcula **AUROC**, **average precision** y **Brier** con scikit-learn; no ajusta ningún calibrador. Para ejecutar las pruebas con el contenedor fijado por digest, desde el repositorio de ejemplos:

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" -v "$PWD/packages:/work" \
  -w /work/visual-calibration --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_calibration.py
```

## ¿Cómo se mejora la calibración?

Una posibilidad es ajustar una transformación de las puntuaciones mediante un conjunto de calibración separado del entrenamiento y del test final. **Temperature scaling** es una técnica estudiada para redes neuronales: ajusta una temperatura sobre los logits. Su utilidad depende del modelo, la tarea y los datos disponibles; no garantiza que la calibración se mantenga tras cualquier cambio de distribución.

Antes de adoptar una transformación hay que decidir qué probabilidad necesitamos, con qué datos la ajustaremos y cómo la evaluaremos. Si ajustamos un calibrador o elegimos un umbral mirando el test, ese mismo test deja de ser una comprobación final independiente. En imágenes relacionadas, la división debe respetar grupos como paciente, pieza o sesión de captura.

El ejemplo de este artículo utiliza imágenes muy simples y una sola red. Sus cifras explican un fenómeno medido en el laboratorio, pero no estiman el comportamiento de un sistema real. Una evaluación posterior debe incluir datos representativos, condiciones nuevas y el coste de los errores relevantes para la aplicación.

## Para seguir aprendiendo

- [Scikit-learn: curvas de calibración](https://scikit-learn.org/stable/modules/calibration.html), con definiciones y límites de las métricas.
- [On Calibration of Modern Neural Networks](https://proceedings.mlr.press/v70/guo17a.html), estudio sobre calibración y temperature scaling.
- [Código y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-calibration).
