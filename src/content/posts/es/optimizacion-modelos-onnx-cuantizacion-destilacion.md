---
id: "P163-OPTIMIZATION"
title: "Optimizar modelos de ML: ONNX, cuantización y destilación"
published: "2026-12-01T13:00:00Z"
locale: "es"
translationKey: "model-optimization-onnx-quantization-distillation"
slug: "optimizacion-modelos-onnx-cuantizacion-destilacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P099", "P105", "P161-SERVING"]
description: "Aprende a comparar tamaño, latencia y calidad al optimizar un modelo para inferencia."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "inferencia", "onnx", "cuantizacion"]
---

Un modelo funciona bien en pruebas, pero al desplegarlo ocupa demasiada memoria o tarda más de lo que permite el servicio. ¿Conviene convertirlo a otro formato, reducir la precisión de sus números o entrenar uno más pequeño?

Cada opción modifica una parte distinta del problema. En este artículo veremos cómo funcionan y mediremos una cuantización real en CPU. El resultado será una advertencia útil: un archivo más pequeño no garantiza una inferencia más rápida.

## Antes de optimizar, decide qué vas a medir

Una mejora tiene sentido en relación con un objetivo. Por ejemplo, reducir el tamaño del modelo para distribuirlo a un dispositivo, bajar el percentil 95 de latencia de una petición o aumentar las predicciones por segundo sin perder más de cierta calidad.

Conviene fijar el hardware, el runtime, el tamaño de batch, la concurrencia, el preprocesamiento y el conjunto de evaluación antes de comparar. La latencia de una función local no incluye necesariamente la red, las colas o la serialización de un servicio como el de la [entrega sobre serving](/posts/serving-modelos-api-validacion-carga).

```text
modelo original ──→ medir calidad, tamaño y latencia
       │
       ├──→ exportar ──→ comparar salidas y compatibilidad
       ├──→ cuantizar ─→ comparar calidad, tamaño y latencia
       └──→ entrenar alumno / podar ─→ volver a evaluar
```

## ONNX es un formato; el runtime ejecuta el modelo

**ONNX** (*Open Neural Network Exchange*) representa un modelo mediante un grafo de operadores, entradas, salidas y parámetros. Un convertidor traduce un modelo desde su framework a ese formato. Después, un runtime compatible, como **ONNX Runtime**, carga y ejecuta el grafo.

La conversión facilita separar el entorno de entrenamiento del de inferencia, pero no garantiza que todos los operadores estén soportados ni que los resultados sean idénticos. El **opset**, las formas de entrada, los tipos y el proveedor de ejecución importan. Comprueba la validez del archivo y compara sus salidas con las del modelo original dentro de una tolerancia adecuada antes de medirlo. Una diferencia grande puede deberse a operadores, preprocesamiento o precisión distinta.

Cambiar de runtime también puede cambiar las optimizaciones disponibles y el tiempo de ejecución. Por eso no podemos atribuir una mejora a ONNX solo por cambiar varias piezas a la vez. La [introducción oficial de ONNX](https://onnx.ai/onnx/intro/) explica el formato y sus operadores.

## Una exportación ONNX comprobada

Para observar la diferencia entre formato y runtime, trasladamos a ONNX el clasificador Iris registrado en la [entrega de MLflow](/posts/mlflow-experimentos-registro-modelos). Su pipeline estandariza cuatro medidas y calcula tres puntuaciones lineales. En el [ejemplo reproducible](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/onnx-export) construimos **manualmente** un grafo FP32 con cuatro operaciones:

```text
medidas → Sub(media) → Div(escala) → MatMul(pesos) → Add(sesgo) → puntuaciones
```

Los parámetros proceden del modelo de scikit-learn; el grafo usa opset 13 y se ejecuta con **ONNX Runtime** en CPU. Sobre las mismas 30 filas de test usadas anteriormente, las 30 clases predichas coinciden con el original y el modelo ONNX acierta 28. La mayor diferencia absoluta entre puntuaciones fue aproximadamente `0,00000291`, por debajo de la tolerancia `0,0001` fijada para el ejemplo.

```js
const session = await ort.InferenceSession.create(modelBytes, {
  executionProviders: ['cpu'],
});
const input = new ort.Tensor('float32', features, [30, 4]);
const { logits } = await session.run({ features: input });
```

`features` contiene las cuatro medidas de cada fila; `logits` contiene tres puntuaciones por fila. El laboratorio verifica las 90 puntuaciones y las clases, además de comprobar los hashes de los datos y del artefacto original al regenerar los parámetros. El artefacto de scikit-learn usa pickle y solo debe cargarse si su procedencia es confiable.

Esta es una traducción manual para entender el grafo, no una prueba de un conversor automático ni del checker oficial de ONNX. Comprobar 30 filas conocidas no demuestra equivalencia para cualquier entrada; tampoco hemos cuantizado este archivo ONNX ni medido su latencia. La cuantización y el benchmark que vienen a continuación usan otro modelo y PyTorch.

### Por qué importa el margen entre clases

Una diferencia numérica pequeña en las puntuaciones puede cambiar la clase si las dos mayores están muy próximas. Llamemos **margen** a la diferencia entre la puntuación ganadora y la segunda. Si cada puntuación de la versión convertida difiere de su referencia como máximo en `ε`, la ganadora podría bajar `ε` y una competidora subir `ε`. Por tanto, si el margen de referencia es **estrictamente mayor que `2ε`**, la clase ganadora se conserva bajo esa cota.

```text
referencia:       ganadora ───── margen ───── segunda
peor variación:   ganadora baja ε            segunda sube ε
garantía:         margen > 2ε → la ganadora sigue delante
```

En las 30 filas archivadas, el margen de referencia más pequeño es aproximadamente `0,461466`. La tolerancia del experimento es `0,0001` por puntuación, así que `2ε = 0,0002` queda por debajo de ese margen. **Si se cumple la cota registrada**, las 30 clases se conservan; el informe también indica que se compararon directamente y coincidieron. Esta garantía es solo para esas filas y esa cota de error: no certifica entradas nuevas, calidad de clasificación ni probabilidades calibradas. Dos de las 30 clases coincidentes son incorrectas respecto a la etiqueta, como muestra la accuracy de `28/30`.

Por contraste, con puntuaciones hipotéticas `1,0000` y `0,9999`, el margen es `0,0001`: variaciones de hasta `0,0001` en cada puntuación podrían invertir el orden. No superar la condición de margen no demuestra que vaya a cambiar la clase; significa que esta cota, por sí sola, no garantiza que permanezca igual.

```bash
python3 packages/onnx-export/margin_audit.py
python3 -m unittest discover -s packages/onnx-export -p test_margin_audit.py -v
```

La auditoría lee las puntuaciones de referencia y la tolerancia archivadas; no vuelve a ejecutar ONNX ni verifica por sí misma el error medido. Para validar una nueva conversión hay que ejecutar ambos modelos sobre las mismas entradas y comparar sus salidas; las tolerancias deben elegirse según el uso. La [guía de depuración numérica de ONNX-MLIR](https://onnx.ai/onnx-mlir/DebuggingNumericalError.html) muestra cómo contrastar salidas con tolerancias configurables.

## FP32, FP16 e INT8: qué cambia al representar números

**FP32** y **FP16** representan números en coma flotante con 32 y 16 bits, respectivamente. FP16 ocupa menos por valor, pero tiene menos precisión y rango. **INT8** representa enteros de 8 bits; en cuantización se usa una escala y, según el esquema, un punto cero para aproximar los valores originales.

Una versión simplificada de cuantización afín es:

```text
entero ≈ redondear(valor_real / escala) + punto_cero
valor_aproximado ≈ escala × (entero − punto_cero)
```

El entero se limita al rango disponible. El redondeo y los valores fuera de rango introducen error. Además, una implementación puede mantener algunas operaciones o acumulaciones en otros tipos: decir «modelo INT8» no significa que cada paso de ejecución use ocho bits.

La **post-training quantization** se aplica después del entrenamiento. En la modalidad estática se usa un conjunto de calibración representativo para estimar los rangos de activaciones. En la dinámica, algunos parámetros de activación se calculan durante la inferencia. Esta última evita preparar esa calibración, pero añade trabajo a cada ejecución. Si la pérdida de calidad es inaceptable, existen alternativas como ajustar qué capas se cuantizan o entrenar teniendo en cuenta la cuantización. La documentación de [ONNX Runtime](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) describe ambas modalidades y sus costes.

El hardware y sus kernels son decisivos: convertir y reconvertir datos tiene un coste, y no todos los dispositivos aceleran las mismas operaciones. Con un modelo pequeño, ese coste puede superar el ahorro.

## Pruning y distillation resuelven problemas diferentes

**Pruning** elimina o anula parámetros o estructuras del modelo. El pruning no estructurado puede producir matrices dispersas, pero guardar muchos ceros en una matriz densa no reduce por sí solo el coste de ejecución. Para aprovechar la dispersión se necesitan formatos y operaciones compatibles. El pruning estructurado, por ejemplo retirar canales, cambia dimensiones y puede resultar más fácil de acelerar, aunque requiere comprobar la calidad y, a menudo, ajustar de nuevo el modelo.

**Knowledge distillation** entrena un modelo alumno para que aprenda de un modelo profesor, por ejemplo usando sus distribuciones de salida además de las etiquetas originales. El alumno puede tener menos parámetros y resultar más barato de ejecutar. No hereda automáticamente toda la capacidad del profesor: hay que evaluar sus errores, también por subgrupos o casos difíciles. El [tutorial de PyTorch](https://docs.pytorch.org/tutorials/beginner/knowledge_distillation_tutorial.html) muestra un procedimiento de entrenamiento.

Estas técnicas pueden combinarse, pero conviene medir cada paso. Si al final cae la calidad o empeora la latencia, una comparación por etapas facilita identificar la causa.

## Laboratorio: cuantizar un clasificador en CPU

Entrenamos un modelo pequeño para reconocer dígitos del conjunto **digits** de scikit-learn. Dividimos sus ejemplos de forma estratificada, con semilla 42, y reservamos 450 para test. Entrenamos una red con dos capas lineales y después cuantizamos dinámicamente esas capas. Las dos versiones predicen sobre los mismos ejemplos.

Este es el paso central del [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/model-quantization):

```python
from torch import nn
import torch

model.eval()
quantized = torch.ao.quantization.quantize_dynamic(
    model, {nn.Linear}, dtype=torch.qint8
)

with torch.inference_mode():
    original_predictions = model(x_test).argmax(dim=1)
    quantized_predictions = quantized(x_test).argmax(dim=1)
```

La API usada en esta medición pertenece a `torch.ao.quantization` y está marcada como obsoleta por PyTorch, que recomienda migrar a TorchAO. La mantenemos para que el ejemplo reproduzca lo medido con esa versión, no como elección para un proyecto nuevo. Este clasificador de dígitos no se exportó a ONNX ni se comparó con ONNX Runtime; la exportación de Iris anterior es un experimento separado.

Medimos llamadas locales y secuenciales al modelo con **batch 1**, un hilo de PyTorch, 40 llamadas de calentamiento y 400 llamadas cronometradas por variante. La precisión se calcula sobre todo el test; los tiempos no incluyen cargar el modelo ni una petición HTTP. El tamaño es solo el `state_dict` serializado, no el paquete de despliegue completo.

| Medida | FP32 | Cuantización dinámica INT8 |
| --- | ---: | ---: |
| Aciertos en test | 438/450 | 438/450 |
| Predicciones diferentes entre variantes | 0/450 | 0/450 |
| Estado serializado | 40.669 bytes | 13.581 bytes |
| Latencia p50 local | 14,31 µs | 38,55 µs |
| Latencia p95 local | 15,01 µs | 40,26 µs |

En esta ejecución, el estado ocupa aproximadamente un tercio y la latencia local aumenta. Es compatible con que el coste adicional de cuantizar activaciones y ejecutar operaciones para una red pequeña domine el ahorro, pero **no hemos perfilado cada operación para demostrar la causa**. No se puede extrapolar la proporción a otro modelo o procesador.

Las dos variantes aciertan los mismos casos en este test; eso no demuestra equivalencia en datos nuevos o en todos los subgrupos. Tampoco hay un intervalo de confianza ni hemos seleccionado la arquitectura con un conjunto de validación. Las mediciones de tiempo dependen de la máquina y su carga; conviene repetirlas con el tráfico, las entradas y las restricciones del despliegue real.

## Qué haría antes de desplegar

Primero comprobaría que el modelo convertido acepta las mismas entradas y produce salidas compatibles. Después mediría calidad por segmentos y latencia de extremo a extremo, con la concurrencia y el hardware previstos. Compararía también memoria, tamaño del artefacto y coste operativo, no solo el tiempo de una llamada aislada.

Si una versión no cumple el presupuesto de calidad, se puede probar otra configuración, mantener algunas capas en mayor precisión o volver a la versión anterior. Tras el despliegue, las señales de [monitorización y drift](/posts/monitorizacion-ml-drift-etiquetas-tardias) ayudan a detectar cambios de datos, aunque por sí solas no miden la calidad del modelo.

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/model-quantization) incluye el código, los resultados observados y las instrucciones para ejecutar las pruebas. La imagen utilizada debe estar disponible localmente; los valores de latencia no son una promesa de rendimiento. La siguiente entrega desarrolla [la escala, el redondeo y la saturación de INT8](/posts/cuantizacion-int8-escala-redondeo-saturacion) con ejemplos numéricos.
