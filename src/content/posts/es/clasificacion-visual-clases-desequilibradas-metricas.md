---
id: "P138-IMBALANCE"
title: "Clases desequilibradas: por qué un 99 % de accuracy puede ocultar un mal detector"
published: "2026-11-28T00:00:00Z"
locale: "es"
translationKey: "visual-classification-imbalanced-classes-metrics"
slug: "clasificacion-visual-clases-desequilibradas-metricas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P137-SPLITS", "P138-TEST-COMPARISON"]
description: "Compara accuracy, precision, recall y balanced accuracy con una matriz de confusión de imágenes defectuosas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "classification", "metrics", "machine-learning"]
---

Un clasificador visual obtiene un 99 % de aciertos al revisar imágenes de piezas. Parece un resultado excelente, hasta que miramos sus errores: ha marcado todas las piezas como correctas y no ha encontrado ninguna de las defectuosas.

Este caso puede ocurrir cuando una clase aparece mucho menos que otra. Para saber si el modelo sirve, necesitamos mirar qué acierta y qué falla en cada clase, no solo el porcentaje global.

## Una clase rara cambia la lectura de accuracy

Imaginemos un conjunto de evaluación de **1.000 imágenes**: 990 muestran piezas correctas y 10 muestran defectos. Llamaremos **positiva** a la clase defectuosa, porque es la que queremos detectar.

Un clasificador que siempre responde «correcta» acierta en 990 imágenes:

```text
accuracy = aciertos / total = 990 / 1000 = 0,99
```

Su accuracy es del 99 %, pero deja pasar los diez defectos. No estamos afirmando que un modelo real haga exactamente eso: es un baseline hipotético que ayuda a interpretar cualquier resultado posterior.

## Leer la matriz de confusión

La matriz compara la etiqueta real con la predicción. Para este ejemplo, las filas son la realidad y las columnas la respuesta del clasificador:

| | Predice defecto | Predice correcta |
| --- | ---: | ---: |
| **Defecto real** | 0: verdadero positivo (TP) | 10: falso negativo (FN) |
| **Correcta real** | 0: falso positivo (FP) | 990: verdadero negativo (TN) |

Una falsa alarma es un **falso positivo**; un defecto que se escapa es un **falso negativo**. Qué error cuesta más depende del proceso: no es lo mismo pedir una revisión manual que dejar pasar una pieza peligrosa. Definir esos costes con quienes usan el sistema ayuda a elegir las métricas y el umbral.

## Recall, precision y specificity responden a preguntas distintas

Para la clase positiva:

```text
recall      = TP / (TP + FN)   ¿qué proporción de defectos reales detectamos?
precision   = TP / (TP + FP)   ¿qué proporción de avisos eran defectos reales?
specificity = TN / (TN + FP)   ¿qué proporción de piezas correctas reconocimos?
```

En el clasificador que siempre dice «correcta», el recall es `0/10 = 0` y la specificity es `990/990 = 1`. La precision no está definida con esta fórmula: no hay ninguna predicción positiva y el denominador es cero. Algunas bibliotecas permiten fijar una convención para ese caso; hay que documentarla en lugar de interpretar automáticamente ese valor como un buen resultado. La [guía de métricas de Google](https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall) desarrolla estas medidas.

La **balanced accuracy** promedia el recall de las clases. En este problema binario equivale a `(recall + specificity) / 2`. Para el clasificador que ignora los defectos es `(0 + 1) / 2 = 0,5`, aunque su accuracy sea `0,99`. [scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.balanced_accuracy_score.html) define esta métrica como la media de los recalls por clase.

## Dos modelos, dos tipos de error

Supongamos que un segundo clasificador detecta 8 de los 10 defectos, pero genera 20 falsas alarmas:

| Medida o resultado | Siempre «correcta» | Segundo clasificador |
| --- | ---: | ---: |
| TP / FN | 0 / 10 | 8 / 2 |
| TN / FP | 990 / 0 | 970 / 20 |
| Accuracy | 99 % | 97,8 % |
| Recall de defectos | 0 % | 80 % |
| Precision de defectos | No definida | 28,6 % |
| Balanced accuracy | 50 % | 89,0 % aprox. |

El segundo obtiene menor accuracy, pero encuentra ocho defectos que el primero pierde. De sus 28 avisos, ocho son defectos reales: una precision de `8/28 ≈ 28,6 %`. Elegirlo requiere saber si las 20 revisiones adicionales son aceptables y si perder dos defectos es tolerable. Ninguna métrica aislada responde a esas preguntas.

Estas cifras son una comparación construida a mano, no resultados de una CNN entrenada. Con solo diez positivos, cada defecto cambia el recall en diez puntos porcentuales: necesitamos más ejemplos y, según la aplicación, intervalos de incertidumbre para entender la variabilidad.

## Laboratorio: calcular las métricas sin ocultar divisiones por cero

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye esta función. Recibe los cuatro recuentos y devuelve `null` cuando una razón no tiene denominador:

```javascript
export function binaryMetrics({tp, fp, tn, fn}) {
  const values = [tp, fp, tn, fn];
  if (!values.every(n => Number.isSafeInteger(n) && n >= 0)
      || values.reduce((sum, n) => sum + n, 0) === 0) {
    throw new TypeError('counts must be nonnegative integers with a positive total');
  }
  const divide = (numerator, denominator) => denominator === 0 ? null : numerator / denominator;
  const accuracy = (tp + tn) / (tp + fp + tn + fn);
  const precision = divide(tp, tp + fp);
  const recall = divide(tp, tp + fn);
  const specificity = divide(tn, tn + fp);
  const balancedAccuracy = recall === null || specificity === null ? null : (recall + specificity) / 2;
  return {accuracy, precision, recall, specificity, balancedAccuracy};
}
```

Puedes reproducir ambos casos:

```javascript
binaryMetrics({tp: 0, fp: 0, tn: 990, fn: 10});
// accuracy: 0.99, precision: null, recall: 0, balancedAccuracy: 0.5

binaryMetrics({tp: 8, fp: 20, tn: 970, fn: 2});
// accuracy: 0.978, precision: 0.2857..., recall: 0.8, balancedAccuracy: 0.8898...
```

Las pruebas también cubren la ausencia de una clase y rechazan recuentos negativos, fraccionarios o un conjunto vacío:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

El código parte de recuentos ya calculados; no entrena un modelo ni comprueba que las etiquetas de origen sean correctas.

## El umbral cambia los avisos

Muchos clasificadores devuelven una puntuación y luego aplican un **umbral** para decidir si avisar. Al bajar el umbral, una puntuación que antes quedaba por debajo puede pasar a considerarse positiva: normalmente aumentan o se mantienen tanto los positivos detectados como las falsas alarmas. El efecto concreto en precision depende de las puntuaciones y de la distribución de los datos.

Podemos comparar varios umbrales en validación, teniendo en cuenta la capacidad de revisión y el coste de los errores. Después fijamos la regla y la evaluamos en un test reservado. Elegir y modificar el umbral repetidamente mirando test hace que el test participe en el ajuste.

La prevalencia también importa: si la proporción de defectos cambia en producción, la precision puede cambiar aunque las tasas condicionadas de detección y falsa alarma permanezcan iguales. Por eso conviene evaluar con una muestra representativa del uso esperado y vigilar cambios posteriores.

## Opciones para entrenar con clases desequilibradas

Recoger y etiquetar más ejemplos de la clase minoritaria puede ser útil si representan la variedad real de defectos. Otras opciones incluyen ponderar la pérdida, muestrear clases con distinta frecuencia o usar aumentos apropiados para la tarea. Son decisiones experimentales: duplicar siempre las mismas imágenes puede favorecer sobreajuste y una transformación puede eliminar o alterar el defecto que queremos detectar.

Cualquier remuestreo o aumento derivado debe mantenerse dentro de la partición de entrenamiento correspondiente. Validation y test necesitan reflejar la pregunta de evaluación y evitar que versiones relacionadas de una misma imagen se repartan entre conjuntos. El artículo sobre [duplicados y fugas](/posts/datasets-visuales-duplicados-splits-fugas) muestra por qué.

En la práctica revisaría primero una matriz de confusión, métricas por clase y ejemplos de errores. Después escogería un umbral con validation y lo mediría una vez con el test reservado, junto con los costes operativos de los avisos y de los defectos que se escapan.
