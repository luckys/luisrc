---
id: "P158-VERSION"
title: "Versionar datos y modelos: reconstruir un experimento de ML"
published: "2026-11-30T09:00:00Z"
locale: "es"
translationKey: "ml-version-datasets-features-models"
slug: "ml-versionado-datasets-features-modelos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P095", "P157-DATA"]
description: "Reconstruye dos modelos didácticos a partir de snapshots de datos y compara sus hashes, características y artefactos."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "datasets", "versionado", "reproducibilidad"]
---

Un equipo quiere explicar por qué una nueva versión de un modelo produce una predicción distinta. Conserva el archivo del modelo, pero los datos de entrenamiento se han actualizado y nadie sabe qué transformación se utilizó. Tener el código actual no basta para reconstruir lo que ocurrió en el pasado.

En la [entrega anterior](/posts/datos-ml-pipelines-calidad-linaje) construimos una tabla sintética respetando el momento de disponibilidad de cada evento. Ahora guardaremos dos versiones de los datos, entrenaremos un modelo didáctico con cada una y comprobaremos si podemos reconstruir sus artefactos.

## Qué hay que poder relacionar

Una ejecución de entrenamiento depende de más piezas que los pesos:

```text
snapshot de origen + código de características + parámetros
                       ↓
                 tabla versionada
                       ↓
       código de entrenamiento + entorno + configuración
                       ↓
              modelo + evaluación + manifiesto
```

Para investigar una diferencia necesitamos saber qué instantánea, código, parámetros y entorno se utilizaron. También importa la **procedencia**: de dónde venían los datos, qué permisos y licencia tenían, qué correcciones se aplicaron y durante cuánto tiempo pueden conservarse. Un hash ayuda a identificar unos bytes; no concede derechos de uso ni demuestra que una fuente sea correcta.

El manifiesto de nuestro ejercicio registra hashes SHA-256 de la entrada, el código de características, el código de entrenamiento y orquestación, la tabla, el modelo y la evaluación. También registra la versión de Python y el identificador de imagen de contenedor **declarado** para la ejecución. Ese identificador anotado no es una prueba independiente de que el proceso se haya ejecutado realmente dentro de esa imagen.

## Dos snapshots, una corrección

La primera versión contiene los seis eventos ficticios de la entrega anterior. En la segunda cambiamos el importe de E1 de `1.000` a `1.100` céntimos, como si se hubiera corregido la fuente. Conservamos las dos copias; no sobrescribimos la primera.

La operación E2 consulta el historial de las 24 horas anteriores. Por eso su característica `previous_24h_amount_cents` pasa de `1.000` en la tabla v1 a `1.100` en v2. La corrección se propaga siguiendo la misma regla implementada; no editamos directamente la característica derivada. Sin embargo, v2 conserva la fecha de disponibilidad original de E1 y **no registra cuándo se conoció la corrección**. Por tanto, no podemos asegurar que el valor corregido estuviera disponible al decidir E2: v2 demuestra el efecto de cambiar una instantánea, no una reconstrucción histórica fiel de esa corrección.

| Versión | SHA-256 de la tabla, abreviado | SHA-256 del modelo, abreviado |
| --- | --- | --- |
| v1 | `445f48f1ab92…` | `4f036d517dda…` |
| v2 | `2b1d481bdfc3…` | `c7e7cce8971f…` |

Los hashes completos están en los manifiestos del [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-versioned-experiment). Una diferencia en el hash indica que los bytes no son iguales; no explica por sí sola qué campo cambió ni si la nueva versión es mejor.

## Entrenar y reconstruir

Entrenamos una regresión logística didáctica desde cero con las dos características del historial. La media y la escala se calculan únicamente con las tres filas de `train`; el descenso de gradiente usa `500` pasos, una tasa fija y regularización L2. Los parámetros, las medias, las escalas y los nombres de las características se guardan como JSON. La evaluación sobre las dos filas de `test` se guarda en un archivo separado.

Las dos versiones producen coeficientes distintos. En este ejemplo, los pesos pasan aproximadamente de `[1,0912, 0,9584]` a `[1,0641, 0,9824]`. No debemos interpretar ese cambio como una mejora: solo hay tres filas de entrenamiento y dos de test, ambas con el mismo objetivo. El modelo existe para demostrar trazabilidad, no para resolver un problema real.

Además, en ambas versiones las tres etiquetas de entrenamiento maduraron después del instante que marca el inicio de test. Tal como explicamos en la [auditoría temporal de la entrega anterior](/posts/datos-ml-pipelines-calidad-linaje), esta partición no permite simular un entrenamiento realizado antes de esas predicciones. La evaluación archivada es una salida técnica reproducible, no una estimación válida de rendimiento histórico.

```bash
python3 packages/ml-versioned-experiment/audit_history.py
python3 -m unittest discover -s packages/ml-versioned-experiment -p test_audit_history.py -v
```

La auditoría encuentra E1, E2 y E4 sin etiqueta disponible en el instante de ajuste supuesto, en los dos snapshots. También detecta que el importe de E1 cambia y que no existe un campo para la fecha de disponibilidad de esa revisión. Lee los CSV y las tablas archivadas sin modificarlos; no puede inferir cuándo ocurrió realmente la corrección.

El verificador vuelve a leer cada snapshot, reconstruye la tabla con el código versionado, vuelve a entrenar y compara los bytes del modelo y de la evaluación con los artefactos archivados. En el contenedor utilizado, ambas versiones se reprodujeron byte por byte. Una prueba adicional cambia una etiqueta de test y comprueba que no modifica las medias, escalas ni coeficientes ajustados con entrenamiento; el hash del dataset completo sí cambia, como debe hacerlo.

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$PWD/packages:/work" -w /work/ml-versioned-experiment --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  verify.py
```

El README incluye también los comandos de generación y pruebas. La igualdad exacta observada está limitada a esta implementación y al entorno usado. Diferentes versiones, bibliotecas, arquitecturas o ejecución paralela pueden producir variaciones numéricas incluso con los mismos datos. El verificador comprueba la versión de Python registrada, pero no verifica criptográficamente la identidad del contenedor ni certifica el hardware.

## Hashes, snapshots y DVC

Una **instantánea** o *snapshot* fija una versión de los datos. Para conjuntos grandes, guardarlos completos en cada commit de Git puede resultar poco práctico. Herramientas como **DVC** permiten versionar metadatos y referencias en Git mientras los archivos se gestionan mediante una caché y, si se configura, almacenamiento remoto. Su [documentación](https://doc.dvc.org/start) muestra ese flujo.

El laboratorio no utiliza DVC: conserva CSV pequeños dentro del repositorio para que sean fáciles de inspeccionar. En un proyecto real también habría que comprobar que la versión referenciada sigue disponible, que existen copias y que los permisos permiten recuperarla. Un hash sin el archivo correspondiente no permite reconstruir el experimento.

Del mismo modo, un hash calculado junto al archivo sirve para detectar cambios accidentales frente al manifiesto guardado, pero no autentica el origen si alguien puede modificar ambos. Para establecer confianza pueden hacer falta controles de acceso, firmas o mecanismos de integridad apropiados al sistema.

## Feature store y train/serve skew

Una **feature store** puede ayudar a definir, almacenar y recuperar características para entrenamiento y para inferencia. Algunas herramientas ofrecen *point-in-time joins* para recuperar valores históricos sin usar información posterior a cada decisión. La utilidad depende de su configuración y de la calidad temporal de las fuentes; utilizar una feature store no elimina automáticamente el leakage. La [documentación de Feast sobre point-in-time joins](https://docs.feast.dev/getting-started/concepts/point-in-time-joins) describe ese problema.

Una reconstrucción de revisiones necesita conservar tanto la fecha a la que se refiere cada valor como cuándo estuvo disponible cada versión. Una consulta que solo limite la fecha del evento puede seleccionar una corrección incorporada después de la decisión histórica. Por ejemplo, la documentación citada de Feast advierte que su comportamiento predeterminado filtra el tiempo del evento y que el tiempo de creación usado para desduplicar no se filtra de forma general contra el instante consultado. Hay que comprobar las opciones y la semántica de la versión y fuente utilizadas; guardar el snapshot actual no recupera mágicamente revisiones que ya se han perdido.

El **train/serve skew** aparece cuando una característica se calcula o se interpreta de forma distinta al entrenar y al servir predicciones. Por ejemplo, el entrenamiento podría usar una ventana abierta de 24 horas mientras el servicio incluye el límite, o una parte podría expresar importes en euros y otra en céntimos. Versionar la definición, compartir código cuando sea posible y comparar ejemplos concretos entre ambos caminos ayuda a detectar esas diferencias.

Nuestro ejercicio reconstruye datos históricos; no implementa una feature store ni un servicio online. Por tanto, todavía no demuestra equivalencia entre entrenamiento e inferencia en producción.

## Para seguir aprendiendo

- [DVC: primeros pasos](https://doc.dvc.org/start), sobre archivos, hashes y metadatos versionados.
- [Feast: point-in-time joins](https://docs.feast.dev/getting-started/concepts/point-in-time-joins).
- [Código, snapshots y manifiestos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-versioned-experiment).
- [Training-serving skew con ejemplos de ventanas y unidades](/posts/ml-training-serving-skew-caracteristicas), para comprobar cómo una diferencia en las características afecta a la inferencia.
