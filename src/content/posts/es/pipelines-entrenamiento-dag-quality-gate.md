---
id: "P160-PIPELINE"
title: "Pipelines de entrenamiento: dependencias, checkpoints y puertas de calidad"
published: "2026-11-30T11:00:00Z"
locale: "es"
translationKey: "training-pipelines-dag-quality-gates"
slug: "pipelines-entrenamiento-dag-quality-gate"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P159-MLFLOW"]
description: "Ejecuta un pipeline local que detiene el empaquetado si la validación no alcanza el umbral y reanuda desde un checkpoint comprobado."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "pipelines", "quality-gates", "checkpoints"]
---

Un entrenamiento termina sin errores y deja un archivo de modelo. Eso no implica que el modelo cumpla los criterios para pasar a la siguiente etapa. Si el empaquetado y el registro se ejecutan sin comprobar la evaluación, un resultado insuficiente puede terminar tratado como candidato.

Vamos a construir un pipeline local que prepara datos, entrena, evalúa y aplica una **puerta de calidad** antes de empaquetar. También interrumpiremos una ejecución de forma controlada para comprobar qué puede reutilizarse al reanudar. El ejemplo es una secuencia didáctica, no un orquestador distribuido ni un despliegue.

## Las dependencias forman un DAG

Un **directed acyclic graph** o **DAG** expresa tareas y dependencias sin ciclos. En nuestro caso el grafo es lineal:

```text
preparar datos → entrenar → evaluar → puerta de calidad
                                           ├─ no supera → detener
                                           └─ supera → empaquetar → registrar candidato local
```

En un pipeline mayor, varias tareas pueden ejecutarse en paralelo y converger antes de una evaluación. El grafo describe el orden permitido, pero hacen falta además contratos para sus entradas y salidas, manejo de errores y una política clara de reintentos.

La [entrega de MLflow](/posts/mlflow-experimentos-registro-modelos) registró experimentos y versiones reales en un registro local. El ejemplo de hoy usa un archivo `registry.json` propio para representar un registro didáctico: **no se conecta a MLflow ni publica un modelo**.

## Una puerta antes del empaquetado

Usamos el conjunto Iris incluido en scikit-learn y el mismo tipo de partición estratificada del ejemplo anterior: `90` filas para entrenamiento, `30` para validación y `30` de test reservado que este pipeline no utiliza. Una regresión logística con escalado ajustado solo sobre entrenamiento obtiene `28/30` aciertos en validación, aproximadamente `0,9333`.

Ejecutamos el mismo flujo con dos umbrales elegidos para observar ambos caminos:

| Umbral de accuracy de validación | Resultado | ¿Paquete? | ¿Registro local? |
| ---: | --- | --- | --- |
| `0,99` | Rechazado | No | No |
| `0,90` | Supera la puerta | Sí | Sí, como candidato |

El segundo resultado **no demuestra que el modelo sea apto para producción**. El umbral es ilustrativo, la validación contiene solo 30 ejemplos y no hemos evaluado test, subgrupos, latencia ni otros requisitos. Una puerta útil en un sistema real debe expresar criterios justificados antes de observar el resultado y puede necesitar varias métricas y comprobaciones.

El rechazo devuelve el código de salida `2` y conserva los artefactos previos para diagnóstico. No crea el directorio de paquete ni el archivo de registro. En el caso aceptado se copia el modelo al paquete, se comprueba su hash y se escribe un registro local con estado `candidate` y `deployment: none`.

## Qué guarda un checkpoint

Cada etapa completada añade al archivo `checkpoint.json` su nombre, el artefacto producido y su SHA-256. El checkpoint también registra el umbral y el hash del código del pipeline. Al reanudar, el programa comprueba esos valores y los artefactos antes de continuar.

En la prueba paramos voluntariamente después de evaluar. Al reanudar con el mismo código y umbral, el entrenamiento ya completado no se repite y la puerta puede ejecutar la siguiente etapa. Si modificamos el archivo de evaluación antes de reanudar, la comprobación falla en lugar de aceptar el resultado alterado.

```text
checkpoint válido + mismos parámetros → continuar desde la etapa siguiente
archivo o código diferente             → detener y revisar
```

Esta prueba simula una **parada controlada**; no demuestra recuperación frente a todos los fallos de disco, procesos simultáneos o interrupciones durante cada escritura. El ejemplo escribe algunos archivos JSON mediante sustitución atómica en el mismo directorio, pero no ofrece una transacción distribuida. Tampoco verifica de forma completa que todas las bibliotecas o el hardware sean idénticos al reanudar.

## Reintentos e idempotencia

Un reintento puede ser razonable ante un fallo temporal de red. Repetir una tarea que falla siempre por datos inválidos o por un umbral incumplido no soluciona el problema. Antes de reintentar conviene distinguir errores transitorios de fallos de validación y limitar el número de intentos.

La **idempotencia** importa cuando una tarea puede ejecutarse más de una vez: no debería crear registros duplicados o publicar un artefacto parcial como si fuera completo. En este laboratorio, una ejecución nueva se niega a usar un directorio existente; `--resume` solo continúa tras verificar el checkpoint. No hay reintentos automáticos ni control de concurrencia entre varios procesos.

En producción, una operación de registro remoto necesitaría sus propias claves de idempotencia, estados y garantías frente a fallos parciales. La [documentación de Airflow sobre reintentos](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) recomienda diseñar tareas que puedan repetirse de forma segura. La herramienta concreta no elimina esa responsabilidad.

## Los contratos entre etapas

Un artefacto intermedio no debería ser solo un nombre de archivo. Para la siguiente etapa importa conocer su formato, esquema, versión, origen y comprobaciones. Aquí `data.json` registra los índices de las particiones y un hash de los arrays de datos y etiquetas; `evaluation.json` registra la métrica y su denominador; el manifiesto del paquete apunta al hash del modelo y del dataset.

Podemos revisar la coherencia entre esas salidas sin volver a entrenar. En las dos ejecuciones archivadas, la evaluación informa `28/30` y la puerta debe comparar ese valor con el umbral guardado en el checkpoint. La ejecución con `0,99` debe terminar rechazada y carecer de paquete y registro; la de `0,90` debe completar las seis etapas y apuntar desde el registro al mismo identificador de modelo que el manifiesto del paquete.

```bash
python3 packages/ml-training-pipeline/verify.py
python3 packages/ml-training-pipeline/audit_contracts.py
python3 -m unittest discover -s packages/ml-training-pipeline -p test_audit_contracts.py -v
```

`verify.py` contrasta los hashes archivados y los invariantes generales de la puerta. La auditoría adicional comprueba que la métrica y el umbral coincidan entre archivos, que la decisión corresponda a esa comparación y que el paquete y el registro referencien el mismo modelo. En copias temporales, las pruebas detectan una métrica de puerta distinta, un identificador de modelo incoherente y un paquete presente tras un rechazo. Las dos ejecuciones archivadas superan esta revisión.

Estas comprobaciones son complementarias: la auditoría semántica no recalcula la accuracy, no carga el modelo ni verifica por sí misma sus bytes; la comparación de hashes no demuestra que la métrica o el criterio fueran adecuados. Tampoco simulan la caída de un proceso entre cada par de escrituras ni una publicación remota. La [guía de Airflow](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) recomienda evitar resultados incompletos y diseñar las tareas pensando en reejecuciones; un sistema real necesita mecanismos acordes con su almacenamiento y su política de recuperación.

El modelo se serializa con **joblib**, basado en pickle. Cargar un archivo de este tipo puede ejecutar código: el laboratorio solo carga el artefacto generado en su propio directorio controlado. Un hash guardado junto al archivo detecta cambios frente a ese checkpoint, pero no autentica un directorio si un atacante puede modificar ambos.

## Reproducir y probar

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-training-pipeline) conserva una ejecución rechazada y otra aceptada. Para ejecutar las pruebas desde la raíz del repositorio de ejemplos, con la imagen fijada disponible:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$PWD/packages:/work" -w /work/ml-training-pipeline --entrypoint python \
  ghcr.io/mlflow/mlflow@sha256:752d6d7e9fae6c321a67632fdc835b42b2d39f6dd6d684e483f4de0772743e81 \
  -m unittest -v test_pipeline.py
```

Las pruebas ejecutan ambos umbrales en directorios temporales, comprueban que el rechazo no empaqueta ni registra, prueban la reanudación y modifican un artefacto para verificar que se detecta el cambio. El README incluye ejemplos para ejecutar el pipeline manualmente sin sobrescribir los resultados archivados.

## Para seguir aprendiendo

- [MLflow: validación de métricas](https://mlflow.org/docs/latest/ml/evaluation/), para consultar mecanismos de evaluación de modelos.
- [Airflow: buenas prácticas de tareas](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html), sobre tareas repetibles y fallos.
- [Código, checkpoints y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-training-pipeline).
