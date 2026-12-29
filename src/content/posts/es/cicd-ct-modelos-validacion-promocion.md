---
id: "P167-ML-CICD"
title: "CI/CD y entrenamiento continuo para modelos: cuándo promover una versión"
published: "2026-12-05T13:00:00Z"
locale: "es"
translationKey: "ml-cicd-continuous-training-promotion"
slug: "cicd-ct-modelos-validacion-promocion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P063", "P159", "P160", "P161-SERVING", "P162-DRIFT"]
description: "Diseña pruebas y puertas de promoción para modelos, desde los datos hasta el canary y el rollback."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "ci-cd", "modelos", "automatizacion"]
---

Un entrenamiento ha terminado sin errores y ha generado un nuevo modelo. ¿Es suficiente para sustituir el que responde a las peticiones? Todavía no sabemos si el candidato recibe los datos correctos, si funciona en el entorno de serving o si ha empeorado respecto a la versión actual.

Una pipeline puede reunir esas comprobaciones y detener la promoción cuando falta evidencia. En el laboratorio construiremos una puerta sencilla que rechaza un candidato deliberadamente malo, sin modificar el registro ni desplegar un servicio.

## Qué automatizan CI, CD y CT

La **integración continua** (**CI**) comprueba cambios en código y componentes: pruebas unitarias, contratos, dependencias y construcción de artefactos. La **entrega continua** (**CD**) prepara versiones verificadas para desplegarlas; el despliegue puede requerir una decisión adicional según el riesgo.

El **entrenamiento continuo** (**CT**) automatiza la ejecución de una pipeline de entrenamiento cuando se cumplen condiciones definidas, por ejemplo una programación o la llegada de datos revisados. No significa que cada modelo entrenado deba ir directamente a producción. También necesita validación de datos, evaluación, trazabilidad y criterios de promoción. La [guía de MLOps de Google Cloud](https://docs.cloud.google.com/architecture/mlops-continuous-delivery-and-automation-pipelines-in-machine-learning) describe esta separación.

```text
código y datos → validar → entrenar → evaluar candidato frente al baseline
                                             │
                        falla ──→ registrar y detener
                                             │ pasa
                                             ↓
                           registrar → canary → observar → ampliar o revertir
```

Cada flecha representa una responsabilidad que hay que implementar. El ejemplo de este artículo solo ejecuta la evaluación y devuelve una decisión local; las demás etapas son un diseño de referencia.

## Pruebas para datos y modelos

Un cambio en los datos puede romper el sistema sin cambiar una línea de código. Antes de entrenar o evaluar, comprueba el esquema, tipos, unidades, valores ausentes, rangos razonables, etiquetas y duplicados según el dominio. También interesa verificar que las particiones no mezclen información futura o registros relacionados entre entrenamiento y evaluación.

El modelo necesita otras pruebas: forma de entrada y salida, valores finitos, compatibilidad con el preprocesamiento de serving y calidad sobre un conjunto apropiado. Una prueba de integración debe cargar el artefacto real en el runtime previsto. Para evaluar regresiones, compara candidato y referencia sobre los mismos ejemplos y registra su versión, procedencia y configuración.

Una regla global de accuracy no detecta todos los fallos. Según el caso, añade métricas por segmentos, costes de distintos errores, calibración, latencia y memoria. La [model card](/posts/ia-responsable-model-card-riesgos) ayuda a registrar qué se ha evaluado y qué queda pendiente.

## Qué hace una puerta de promoción

Una **promotion gate** reúne condiciones que deben cumplirse antes de una acción posterior. Por ejemplo: datos válidos, artefacto verificable, latencia dentro del presupuesto y ninguna caída de calidad superior a un límite acordado. Si una prueba falla o no produce una medida válida, la pipeline debe detenerse y comunicar el motivo, en lugar de interpretar la ausencia de datos como éxito.

El umbral depende del impacto del sistema y de la incertidumbre. En una muestra pequeña, un caso puede cambiar mucho la métrica. Además, elegir modelos repetidamente con el mismo test acaba adaptando decisiones a ese conjunto; reserva datos representativos para una evaluación final y define cómo renovar la evidencia.

## Laboratorio: bloquear una regresión

Usamos como referencia la versión 3 del clasificador Iris del [registro de MLflow](/posts/mlflow-experimentos-registro-modelos). Para crear un fallo evidente, entrenamos un `DummyClassifier` que siempre predice la primera de las tres clases. Ambos se comparan con las mismas 30 etiquetas de test del experimento anterior.

La regla ilustrativa permite perder como máximo **5 puntos porcentuales** de accuracy absoluta respecto a la referencia. La regla central es:

```python
baseline_correct = sum(actual == predicted for actual, predicted in zip(y, baseline))
candidate_correct = sum(actual == predicted for actual, predicted in zip(y, candidate))
drop = (baseline_correct - candidate_correct) / len(y)
accepted = drop <= 0.05
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/model-promotion) comprueba antes que las listas sean no vacías, tengan la misma longitud y contengan clases válidas. La implementación usa NumPy y calcula la diferencia a partir de recuentos. El valor del límite es didáctico, no una política recomendada para cualquier modelo.

| Resultado | Referencia | Candidato deliberadamente malo |
| --- | ---: | ---: |
| Aciertos | 28/30 | 10/30 |
| Accuracy | 93,3 % | 33,3 % |

La caída observada es de **60 puntos porcentuales**, superior al límite de cinco. El programa escribe el resultado y sale con código `1`, que una pipeline podría interpretar como fallo. Las pruebas cubren una regresión, el límite permitido, una mejora y entradas inválidas.

Este test ya se había usado en otros artículos y contiene solo diez ejemplos por clase. Sirve para demostrar el mecanismo, no para certificar la calidad de un modelo ni estimar con precisión una diferencia pequeña. El programa no cambia alias en MLflow, no ejecuta una pipeline CI y no despliega el candidato.

### El mismo número de filas no demuestra que estén alineadas

La puerta compara las listas por posición. Comprueba su longitud y sus clases, pero no puede saber si una predicción pertenece realmente a la etiqueta de esa posición. La [función de comprobación de longitudes de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.utils.check_consistent_length.html) también valida dimensiones; la correspondencia semántica entre filas necesita un contrato adicional.

Podemos verlo con las 30 etiquetas y predicciones de referencia archivadas en el laboratorio de ONNX. Creamos registros con un identificador didáctico para cada fila y después invertimos el orden de los registros de predicción, conservando cada identificador junto a su resultado:

| Comparación | Aciertos |
| --- | ---: |
| Emparejar por posición después de invertir | 12/30 |
| Reunir por identificador antes de comparar | 28/30 |

Las predicciones son las mismas; solo cambia el orden en que llegan los registros. Si se tratara la lista invertida como candidato y se comparara por posición con la referencia original, parecería haber una caída de `16/30`, unos **53,3 puntos porcentuales**, y la puerta rechazaría una supuesta regresión causada por la desalineación.

```bash
python3 packages/model-promotion/align_predictions.py
python3 -m unittest discover -s packages/model-promotion -p test_align_predictions.py -v
```

La función auxiliar exige identificadores únicos y el mismo conjunto de claves en ambos lados; rechaza duplicados, ausencias y claves inesperadas. Los identificadores de esta demostración se construyen a partir del orden de una copia fija de la muestra: no son identificadores originales del dataset. En un flujo real conviene conservar una clave estable desde la selección del conjunto hasta la salida de cada modelo y registrar la versión del dataset. **La puerta original sigue recibiendo listas**: el ejercicio muestra un contrato previo que habría que integrar, no afirma que el laboratorio ya lo aplique en producción. La unión por clave tampoco demuestra que las etiquetas sean correctas o que la muestra sea independiente.

## Registro y cadena de suministro

Un registro de modelos relaciona versiones con sus artefactos y metadatos. La decisión de promoción debe referirse a una versión inmutable o verificable: código, datos, configuración, dependencias, métricas y artefacto evaluado deben poder relacionarse con lo que se desplegará.

Controla quién puede publicar o cambiar alias, separa permisos de entrenamiento y despliegue cuando corresponda y conserva trazabilidad de la decisión. Las huellas criptográficas detectan cambios frente a una referencia confiable; las attestations pueden aportar información verificable sobre la procedencia, pero necesitan una política de verificación. GitHub explica su propósito en la [documentación de attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations).

El modelo del laboratorio es un pickle cargado desde el artefacto local conocido después de comprobar su hash. No cargues archivos pickle de fuentes no confiables: la deserialización puede ejecutar código. El hash por sí solo no demuestra que el origen sea seguro.

## Canary y rollback después de la puerta

Pasar pruebas offline reduce incertidumbre, pero no reproduce todas las condiciones de producción. Un **canary** envía una fracción controlada del tráfico a la nueva versión y compara métricas operativas y de calidad cuando estén disponibles. Hay que decidir de antemano qué observar, durante cuánto tiempo, quién puede detener el despliegue y qué diferencias justifican revertirlo.

Las etiquetas pueden llegar tarde. Mientras no estén disponibles, latencia, errores y cambios en entradas o predicciones sirven para investigar, pero no sustituyen una medida de calidad. El artículo sobre [drift](/posts/monitorizacion-ml-drift-etiquetas-tardias) desarrolla esta distinción.

Un **rollback** debe restaurar una combinación compatible de imagen, modelo, configuración y preprocesamiento, no solo cambiar una etiqueta. Conviene conservar la versión anterior y ensayar la reversión: por ejemplo, la [documentación de Kubernetes](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) explica el historial de revisiones de un Deployment y sus límites. Revertir la aplicación tampoco deshace automáticamente cambios en datos o sistemas externos.

## Una automatización que se pueda revisar

Antes de habilitar una promoción automática, define responsables, conjuntos de evaluación, umbrales y costes de error. Ejecuta una prueba con un candidato que sabes que debe fallar y comprueba que ninguna etapa posterior lo despliegue. Registra la decisión, la evidencia y el motivo; después verifica también el camino de canary y rollback en un entorno controlado.

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/model-promotion) incluye el candidato degradado, las pruebas y el resultado registrado. Es un punto de partida para construir una puerta verificable, no un sistema de promoción de producción.
