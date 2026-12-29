---
id: "P159-MLFLOW"
title: "MLflow: registrar experimentos y elegir una versión candidata"
published: "2026-11-30T10:00:00Z"
locale: "es"
translationKey: "mlflow-experiment-tracking-model-registry"
slug: "mlflow-experimentos-registro-modelos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P095", "P158-VERSION"]
description: "Registra tres entrenamientos en MLflow, compara sus métricas de validación y asigna un alias local a la versión elegida."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "mlflow", "experimentos", "model-registry"]
---

Tres entrenamientos producen modelos distintos, pero en una carpeta solo queda `modelo_final.pkl`. ¿Qué datos usó cada uno? ¿Cuál obtuvo la mejor validación y qué se evaluó realmente en test? Sin un registro de las ejecuciones, esas respuestas dependen de la memoria del equipo.

En la [entrega sobre versionado](/posts/ml-versionado-datasets-features-modelos) reconstruimos dos modelos a partir de datos sintéticos. Ahora usaremos **MLflow** para registrar tres entrenamientos reales, comparar una métrica de validación y asignar un alias local a la versión elegida. La selección es didáctica: no despliega ningún modelo ni constituye una aprobación para producción.

## Experimentos, runs y artefactos

En **MLflow Tracking**, un **experimento** agrupa ejecuciones o **runs**. Un run puede registrar parámetros, métricas, etiquetas y artefactos asociados a un entrenamiento:

```text
experimento
  ├─ run 1 → parámetros + métricas + artefacto del modelo
  ├─ run 2 → parámetros + métricas + artefacto del modelo
  └─ run 3 → parámetros + métricas + artefacto del modelo
                         ↓
                 Model Registry: versiones y alias
```

Un parámetro puede ser el valor de regularización; una métrica, la accuracy calculada en validación; un artefacto, el modelo serializado o un informe. Las etiquetas añaden contexto, como el origen del dataset. Registrar un número no garantiza que se haya calculado correctamente: también necesitamos definir particiones, denominadores y código.

El **Model Registry** organiza versiones bajo un nombre y permite asignar **aliases**, como `candidate`, a una versión concreta. El alias puede cambiar de destino con el tiempo; por eso es útil conservar también el número de versión y el run de origen. Asignar un alias no despliega automáticamente el modelo ni demuestra que haya superado controles operativos.

## Tres entrenamientos con el mismo conjunto

Usamos el dataset **Iris** incluido en scikit-learn: 150 ejemplos, cuatro características numéricas y tres clases de flores. Lo dividimos de forma estratificada y con semilla fija en `90` ejemplos de entrenamiento, `30` de validación y `30` de test. Es un conjunto clásico y pequeño, adecuado para explicar el flujo, no para extrapolar decisiones de un producto.

Cada run entrena una regresión logística con un valor diferente de `C`: `0,01`, `1` o `100`. El escalador se ajusta dentro de un **pipeline** de scikit-learn usando solo el entrenamiento. Registramos el hash de los arrays de datos y etiquetas, el hash del código, la configuración, las métricas de validación y el artefacto del modelo con su firma y ejemplo de entrada.

| Versión registrada | C | Accuracy de validación | Log loss de validación |
| --- | ---: | ---: | ---: |
| 1 | 0,01 | 0,800 | 0,711 |
| 2 | 1 | 0,933 | 0,215 |
| 3 | 100 | 0,933 | 0,192 |

![Gráfica con accuracy y log loss de validación para tres versiones de un clasificador Iris](/assets/visuals/mlflow-registry/validation.png)

Las versiones 2 y 3 empatan con `28` aciertos de `30` ejemplos de validación. El criterio fijado para el laboratorio elige primero la mayor accuracy, después el menor log loss y, si siguiera el empate, el menor valor de `C`. Por ese desempate seleccionamos la **versión 3** y le asignamos el alias `candidate`.

Solo después de elegirla calculamos su accuracy en el test reservado: también fue `28/30`, aproximadamente `0,933`. Es una observación sobre una partición pequeña, no una garantía de rendimiento futuro. Si usamos ese test para seguir ajustando la selección, deja de ser una comprobación final independiente.

## Registrar un run y una versión

El núcleo del registro se parece a esto:

```python
with mlflow.start_run(experiment_id=experiment_id) as run:
    model.fit(X_train, y_train)
    mlflow.log_param("C", c)
    mlflow.log_metric("validation_accuracy", accuracy)
    mlflow.sklearn.log_model(model, "model")

version = mlflow.register_model(f"runs:/{run.info.run_id}/model", model_name)
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/mlflow-registry) añade el hash del dataset, el hash del código, la semilla, el log loss, una firma y las dependencias declaradas. Después registra las tres versiones y usa el cliente para apuntar `candidate` a la seleccionada. El test se registra únicamente en el run elegido.

Tracking y Registry guardan metadatos; los **artefactos** se almacenan en una ubicación configurada aparte. En este laboratorio ambos están en el mismo directorio local: SQLite conserva el registro y el sistema de archivos contiene los modelos. La base de datos referencia rutas absolutas bajo `/work`, por lo que los comandos de reproducción montan el repositorio en esa misma ruta dentro del contenedor. En un entorno compartido habría que diseñar almacenamiento accesible, permisos, copias y acceso seguro.

### ¿Sigue existiendo el artefacto al que apunta el alias?

Una copia de la base de datos puede conservar el alias y, aun así, no contener el modelo. En esta ejecución la ruta de recuperación atraviesa varias referencias:

```text
alias candidate → versión 3 → run de origen → URI del modelo → archivos
                    SQLite                     ruta del contenedor   sistema de archivos
```

La [arquitectura de MLflow](https://mlflow.org/docs/latest/self-hosting/architecture/artifact-store/) distingue el almacenamiento de metadatos del almacenamiento de artefactos. En nuestro ejemplo, las URI empiezan por `file:///work/mlflow-registry/results/tracking/`; fuera del contenedor esa ruta no tiene por qué existir, aunque hayamos copiado los archivos a otro directorio.

Para inspeccionar esta copia sin ejecutar MLflow ni deserializar el modelo, el laboratorio incluye una comprobación específica del esquema SQLite archivado:

```bash
python3 packages/mlflow-registry/inspect_registry.py
python3 -m unittest discover -s packages/mlflow-registry -p test_inspect_registry.py -v
```

La inspección abre la base en modo de solo lectura, compara el alias y las versiones con `summary.json`, comprueba que existen sus runs y traduce las URI esperadas de `/work` a la copia local. En esta copia encuentra las tres versiones y los archivos `MLmodel`, `model.pkl` y `requirements.txt` de cada una. En copias temporales, las pruebas también detectan un alias cambiado, un modelo ausente y rutas que salen del directorio esperado.

Esta comprobación **solo verifica referencias y presencia**: no abre el pickle, no compara el contenido de los archivos ni demuestra su autenticidad, accesibilidad desde otro equipo o capacidad para predecir. Consulta tablas internas concretas de MLflow `2.22.1`; para integrar un servicio o una versión diferente conviene usar las API correspondientes y comprobar permisos, almacenamiento y restauración en su entorno real.

## Verificar lo registrado

El laboratorio conserva una copia local del registro y un resumen de la ejecución. `verify.py` consulta MLflow y comprueba que existen los tres runs y versiones, que el alias apunta al run elegido, que las métricas coinciden y que solo ese run tiene la métrica de test. También compara los hashes de datos y código, carga el modelo registrado y ejecuta una predicción de comprobación.

Los modelos de scikit-learn archivados utilizan serialización basada en **pickle**. Cargar un pickle puede ejecutar código, por lo que el verificador debe usarse solo con los artefactos de confianza generados para este laboratorio, nunca con archivos recibidos de una fuente desconocida.

Desde la raíz del repositorio de ejemplos, con la imagen oficial fijada disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$PWD/packages:/work" -w /work/mlflow-registry --entrypoint python \
  ghcr.io/mlflow/mlflow@sha256:752d6d7e9fae6c321a67632fdc835b42b2d39f6dd6d684e483f4de0772743e81 \
  verify.py
```

`run.py` puede crear otra ejecución en un directorio vacío indicado mediante `MLFLOW_LAB_DIR`. Se niega a sobrescribir un registro existente; una prueba comprueba esa protección. Repetir el experimento genera IDs y fechas nuevos, así que no esperamos una base SQLite idéntica byte por byte. El README detalla los comandos y las limitaciones.

## Un alias es el comienzo de una decisión

Para un servicio real, la elección de una versión también puede depender de pruebas por subgrupo, latencia, tamaño, licencia, seguridad y compatibilidad con las características disponibles en inferencia. Esas comprobaciones deben registrarse junto a la decisión y a la persona o proceso responsable de aprobarla.

El alias `candidate` de este ejemplo identifica una versión para seguir revisando. No hemos construido un pipeline de despliegue, una evaluación de equidad ni una aprobación de producción. MLflow ayuda a conservar y consultar evidencias; no sustituye el criterio ni las comprobaciones necesarias para cada sistema.

## Para seguir aprendiendo

- [MLflow Tracking](https://mlflow.org/docs/latest/tracking/), sobre runs, métricas y artefactos.
- [MLflow Model Registry](https://mlflow.org/docs/latest/ml/model-registry/), sobre versiones y aliases.
- [Código y registro local del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/mlflow-registry).
