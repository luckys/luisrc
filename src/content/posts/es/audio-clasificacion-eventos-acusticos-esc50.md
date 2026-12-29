---
id: "P149-ESC50"
title: "Clasificar eventos acústicos: de un espectrograma a una predicción"
published: "2026-11-29T14:00:00Z"
locale: "es"
translationKey: "audio-event-classification-esc50"
slug: "audio-clasificacion-eventos-acusticos-esc50"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P093", "P147-MFCC"]
description: "Entrena una CNN pequeña sobre sonidos ambientales y aprende a leer sus errores y las limitaciones del experimento."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "clasificacion", "esc50", "cnn"]
---

Una grabación de cinco segundos puede contener un ladrido, lluvia, una alarma o varios sonidos a la vez. Un clasificador de eventos acústicos recibe una señal y asigna una o varias etiquetas según la tarea. Antes de usar su predicción para tomar una decisión necesitamos saber con qué sonidos se entrenó y qué pasa cuando se equivoca.

En este laboratorio entrenamos una CNN pequeña con **ESC-50**, un conjunto público de sonidos ambientales. El objetivo es recorrer una evaluación reproducible, no construir un detector listo para producción. Los audios del conjunto tienen licencia de uso no comercial; no se incluyen en el repositorio de ejemplos.

## Del audio a una clase

Una opción es convertir cada grabación en un **espectrograma** o en bandas **Mel**, como vimos en la [entrega sobre Mel y MFCC](/posts/audio-mel-mfcc-filtros-caracteristicas). Una CNN puede procesar esa matriz para aprender patrones locales en tiempo y frecuencia, antes de producir una puntuación por clase.

```text
WAV → remuestreo → STFT → potencia → bandas Mel → logaritmo → CNN → 50 puntuaciones
```

También hay modelos que trabajan con formas de onda y otros basados en **audio transformers**, que procesan secuencias de representaciones o fragmentos. Su comportamiento depende del entrenamiento, los datos y la arquitectura. Una representación Mel no convierte el sonido en una fotografía: la geometría de tiempo y frecuencia tiene un significado propio y las transformaciones deben respetar la tarea.

ESC-50 plantea una etiqueta principal por fragmento. Eso no significa que todos los sonidos reales tengan una sola fuente: una aplicación que deba detectar una alarma mientras alguien habla puede necesitar un planteamiento multietiqueta o detecciones con límites temporales.

## Qué contiene ESC-50 y qué permite su licencia

El [repositorio oficial de ESC-50](https://github.com/karoldvl/ESC-50) describe `2.000` grabaciones mono de cinco segundos, `50` clases y `40` ejemplos por clase. El audio está a `44,1 kHz` y los metadatos incluyen clase, fold e identificador del archivo de origen.

El conjunto completo se distribuye bajo **CC BY-NC 3.0**, con atribuciones individuales en su archivo `LICENSE`. La restricción no comercial importa para cualquier reutilización del dataset o sus derivados: hay que revisar las condiciones concretas y obtener los derechos necesarios antes de un uso comercial. El subconjunto ESC-10 tiene condiciones de atribución diferentes según el repositorio oficial; no hay que asumir que cubren todo ESC-50.

## Separar las fuentes antes de entrenar

El conjunto ofrece cinco folds para facilitar la evaluación. La intención es mantener agrupados los fragmentos del mismo archivo original. En la revisión `33c8ce9…` del laboratorio comprobamos los metadatos y encontramos cuatro identificadores `src_file` presentes en más de un fold: `131943`, `134049`, `209698` y `234879`.

Para evitar que una misma fuente aparezca en distintas particiones, excluimos los **nueve fragmentos** asociados a esos identificadores. Después usamos los folds 1–3 para entrenamiento, el 4 para validación y el 5 para test. Esta decisión cambia el protocolo publicado y afecta a algunas clases: las cifras resultantes no se deben comparar directamente con un resultado estándar obtenido con todos los archivos.

La comprobación por identificador reduce una vía concreta de **data leakage**. No garantiza que no haya grabaciones relacionadas con identificadores distintos ni que el test represente cámaras, lugares o condiciones futuras. Es importante definir qué constituye una fuente independiente en cada proyecto.

## El modelo del laboratorio

Convertimos cada archivo de `44,1 kHz` a `8 kHz` mediante remuestreo con filtrado y calculamos 40 bandas Mel HTK entre `0` y `4 kHz`. La STFT utiliza ventana Hann de 512 muestras y hop de 256; aplicamos un logaritmo con suelo `10⁻¹⁰`. El remuestreo descarta información por encima de la nueva frecuencia de Nyquist, una limitación relevante si un sonido depende de esas frecuencias.

La red tiene tres capas convolucionales, funciones ReLU, pooling y una salida de 50 clases. Se entrena desde cero con entropía cruzada. El experimento fija semillas, diez épocas y el optimizador antes de evaluar el test. La validación se registra por época; para mantener el protocolo sencillo se evalúa el modelo de la última época, sin elegir el mejor checkpoint a partir de ella.

## Resultados y matriz de confusión

Tras las exclusiones quedan `1.196` fragmentos de entrenamiento, `398` de validación y `397` de test. El modelo de la última época acertó **74 de 397** ejemplos de test, aproximadamente un **18,6 %**. La accuracy de validación de esa época fue `24,9 %`; son particiones distintas y el resultado de una sola división no demuestra cuál sería la diferencia general entre ellas.

![Matriz de confusión de 50 clases de ESC-50: filas con etiquetas reales y columnas con predicciones](/assets/visuals/esc50/confusion.png)

[Ampliar la matriz de confusión](/assets/visuals/esc50/confusion.png).

Cada fila representa la clase real y cada columna la clase predicha. Los valores de la diagonal son aciertos. Entre las confusiones más frecuentes de esta ejecución, `hen` se predijo como `pig` en 7 fragmentos y `hand_saw` también se predijo como `pig` en otros 7; `helicopter` se predijo como `airplane` en 6. Estos recuentos son pequeños y describen este test y este modelo, no la similitud general entre esas fuentes de sonido.

El resultado es una línea de base limitada. Reducimos el sample rate, utilizamos una red pequeña y diez épocas, no aplicamos aumentos de datos y no usamos modelos preentrenados. No hemos medido incertidumbre, calidad en grabaciones largas ni rendimiento por dispositivo. Tampoco hemos realizado las cinco rotaciones completas del benchmark.

## Leer una clase por filas y columnas

La accuracy global no indica con qué frecuencia utiliza el modelo cada etiqueta. En esta matriz, una **fila** suma los ejemplos reales de una clase y una **columna** suma las veces que el modelo la predijo. La diagonal es el número de aciertos de esa clase. Para estas tres clases, los recuentos archivados son:

| Clase | Ejemplos reales | Veces predicha | Aciertos | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| `pig` | 8 | 33 | 2 | `2/33 ≈ 6,1 %` | `2/8 = 25 %` |
| `hen` | 8 | 2 | 1 | `1/2 = 50 %` | `1/8 = 12,5 %` |
| `hand_saw` | 8 | 6 | 1 | `1/6 ≈ 16,7 %` | `1/8 = 12,5 %` |

Por ejemplo, de las 33 predicciones `pig`, solo dos corresponden a esa clase según las etiquetas de test. Las confusiones `hen → pig` y `hand_saw → pig` citadas antes contribuyen a esa columna. En cambio, que `hen` tenga una precision del 50 % se basa en solo **dos predicciones**: no conviene tratar esa cifra como una estimación estable.

En esta ejecución hay ocho clases que el modelo nunca predijo: `dog`, `cow`, `water_drops`, `toilet_flush`, `laughing`, `brushing_teeth`, `mouse_click` y `washing_machine`. Como sí hay ejemplos reales de cada una en este test, su recall es cero. Su precision, definida como aciertos divididos entre veces predicha, tiene denominador cero y el ejercicio la devuelve como `null`; otras herramientas pueden aplicar una convención distinta.

El script [class_metrics.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/esc50-classifier/class_metrics.py) calcula estas cifras a partir de la matriz guardada, comprueba su orientación declarada y valida su forma. No descarga ni reproduce grabaciones y no vuelve a ejecutar la red:

```bash
PYTHONPATH=packages/esc50-classifier python3 packages/esc50-classifier/class_metrics.py
PYTHONPATH=packages/esc50-classifier python3 -m unittest discover -s packages/esc50-classifier -p 'test_class_metrics.py' -v
```

Las pruebas verifican los 397 ejemplos, los 74 aciertos y los casos sin denominador. Estas cifras siguen describiendo una sola partición y un único entrenamiento. Tampoco explican por qué el modelo prefiere ciertas clases: para estudiar causas hacen falta más controles y ejemplos representativos. La [definición de matriz de confusión de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.confusion_matrix.html) documenta la convención de filas reales y columnas predichas que usamos aquí.

## Aumentos, ruido y clases desequilibradas

El **data augmentation** puede crear variaciones de entrenamiento mediante cambios de nivel, recortes o mezcla con ruido. Debe aplicarse solo en entrenamiento y con cuidado: un recorte podría eliminar el evento que justifica la etiqueta, y una mezcla podría añadir otro evento audible. Los niveles, la relación señal-ruido y las etiquetas deben seguir siendo coherentes con la tarea. En este experimento no se aplicó aumento, de modo que no afirmamos que mejore sus resultados.

ESC-50 se diseñó con 40 ejemplos por clase, aunque nuestras exclusiones modifican algunos recuentos de los folds. En aplicaciones reales puede haber clases mucho más raras que otras. Además de accuracy conviene revisar los errores por clase, la cantidad de ejemplos y métricas como **recall** o **precision** según el coste de cada fallo. Una matriz de confusión ayuda a formular preguntas, pero no explica por sí sola por qué el modelo confundió dos sonidos.

Si se emplean los errores del test para cambiar el modelo o elegir hiperparámetros, ese test deja de ser una evaluación final independiente. Para una nueva iteración harían falta datos reservados adicionales o un protocolo de validación apropiado, siempre separando fuentes relacionadas.

## Reproducir la prueba

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/esc50-classifier) conserva el informe, los nombres de las clases, la matriz y el código, pero no distribuye las grabaciones. Consulta primero la licencia y las atribuciones del conjunto original. La documentación del laboratorio indica cómo descargar y verificar la revisión fijada y ejecutar el contenedor sin red.

En cada lote, el entrenamiento calcula la pérdida a partir de las puntuaciones y las etiquetas, obtiene los gradientes y actualiza los parámetros:

```python
optimizer.zero_grad(set_to_none=True)
logits = model(features)
loss = F.cross_entropy(logits, labels)
loss.backward()
optimizer.step()
```

La llamada a `zero_grad` limpia los gradientes del lote anterior antes de calcular los del siguiente. Sin ella, PyTorch los acumula: eso puede ser útil si se busca deliberadamente acumular varios lotes, pero cambiaría el entrenamiento descrito aquí.

El informe recoge las semillas, las particiones, las fuentes excluidas, la configuración de características y el historial de entrenamiento. Las pruebas verifican la exclusión de una fuente compartida entre folds y la forma de la salida del modelo. El experimento conserva las dependencias de preprocesado en el repositorio de ejemplos; cambiar versiones o hardware puede cambiar las cifras.

## Para seguir aprendiendo

- [ESC-50: descripción, licencia y atribuciones](https://github.com/karoldvl/ESC-50).
- [Piczak: ESC, dataset for environmental sound classification](https://doi.org/10.1145/2733373.2806390), publicación asociada al conjunto.
- [Código, protocolo y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/esc50-classifier).
