---
id: P160-CACHE-IDENTITY
title: 'Una etapa en caché puede pasar las pruebas y devolver datos antiguos'
published: 2026-12-21T13:00:00Z
locale: es
translationKey: ml-pipeline-cache-stage-identity
slug: ml-pipeline-cache-identidad-etapas
draft: true
status: draft
level: avanzado
prerequisites: [P160-PIPELINE]
description: 'Investiga cuándo reutilizar un artefacto de una etapa y qué sucede si su clave no incluye las entradas que cambiaron.'
author: 'Luis Ramírez Calle'
series: 'MLOps e inferencia'
tags: [mlops, pipelines, cache, reproducibilidad]
---

Un pipeline vuelve a ejecutar una etapa de preparación de datos. El archivo sigue llamándose `data.csv`, así que la caché devuelve el resultado anterior. La etapa termina correctamente, pero el archivo ya contiene otros registros.

El problema no es reutilizar trabajo: es considerar equivalentes dos ejecuciones que producen resultados distintos. Para tomar esa decisión necesitamos identificar las entradas que determinan la salida, no solo el nombre de la ruta.

![La ruta data.csv es la misma después de cambiar los datos; una clave basada en ruta no cambia, pero otra basada en datos, parámetros y versión sí](/assets/visuals/ml-cache-etapas/clave.svg)

## Una ruta puede apuntar a contenidos distintos

Nuestro laboratorio no entrena un modelo. Aísla la etapa que multiplica una lista de números por un factor:

```text
Primera ejecución:  [1, 2] × 2 → [2, 4]
Contenido nuevo:    [1, 3] × 2 → [2, 6]
```

La ruta sigue siendo `data.csv`. Con una clave basada solo en la ruta, la segunda ejecución encuentra la primera entrada en caché y devuelve `[2, 4]`. Con una clave que incluye la instantánea, el factor y una versión de la transformación, la segunda ejecución calcula `[2, 6]`.

| Política de identidad | Tras cambiar los datos | Resultado |
| --- | --- | --- |
| Solo ruta | Reutiliza | `[2, 4]`, desactualizado |
| Datos, factor y versión | Recalcula | `[2, 6]` |

<iframe src="/assets/interactive/ml-cache-etapas/explorer.html" title="Explorar cómo afectan los datos, el factor y la versión a la reutilización de una etapa" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/ml-cache-etapas/explorer.html). Es una simulación de igualdad entre entradas: no ejecuta el pipeline ni calcula hashes. La opción de versión supone un cambio identificado como `v2`, pero no modifica la operación matemática del ejemplo.

## Diseñar la identidad alrededor del contrato

El [código del laboratorio](https://github.com/luckys/luisrc/blob/posts-series/examples/ml-cache-etapas/cache.py) construye una representación serializada de las entradas declaradas y calcula una huella para usarla como clave:

```python
identity = {
    'snapshot': snapshot,
    'factor': factor,
    'code_version': code_version,
}
key = hashlib.sha256(canonical(identity)).hexdigest()
```

`canonical` fija el orden de las claves y los separadores para este conjunto de tipos. La versión `code_version` es una etiqueta proporcionada al ejemplo: **no se calcula automáticamente a partir del código**. Si el código cambia sin actualizarla, esta clave puede volver a ser incorrecta. Las pruebas verifican la invalidación cuando se cambia explícitamente la etiqueta.

En una etapa real, la identidad puede necesitar también el contrato de esquema, la versión del código y de sus dependencias, parámetros, semilla, partición temporal y versiones de fuentes externas. Cuáles incluir depende de qué pueda cambiar la salida. Un archivo leído indirectamente, una variable de entorno o un servicio mutable son dependencias ocultas si la clave no los representa.

La huella compara una representación de entradas; no demuestra que los datos sean correctos, que el modelo sea apto ni que el origen sea confiable. Si se espera reutilizar una salida en otro entorno, también hay que decidir qué diferencias de bibliotecas, hardware y no determinismo son aceptables y cómo comprobar el artefacto recuperado.

## Reutilizar no equivale a publicar una salida completa

El ejemplo guarda el resultado en un diccionario **solo después** de completar la transformación. La prueba que provoca un error antes de esa escritura comprueba que la caché sigue vacía. Esto ilustra una propiedad local; no simula un fallo a mitad de una escritura en disco ni dos procesos compitiendo.

En un pipeline real, una etapa puede necesitar un archivo temporal y una publicación atómica en el mismo sistema de archivos, o un protocolo propio del almacenamiento remoto. También conviene comprobar que el manifiesto y los artefactos coinciden antes de marcarlos como completos. Si hay escrituras concurrentes, la exclusión o coordinación requieren garantías adicionales; una función de caché no las proporciona por sí sola.

Una tarea que envía una notificación o registra un candidato introduce otra frontera: repetirla puede producir un segundo efecto externo. Una clave de caché local no hace idempotente ese servicio. La [documentación de Airflow](https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html) recomienda diseñar tareas repetibles y evitar que el reintento lea una fuente «última» que puede haber cambiado.

## Qué comprueba cada herramienta

Las herramientas de orquestación tienen políticas concretas. Por ejemplo, la [documentación de caché de Prefect](https://www.prefect.io/docs/v3/concepts/caching) describe claves configurables basadas en entradas y código, además de la necesidad de persistir resultados. La [documentación de pipelines de DVC](https://doc.dvc.org/user-guide/pipelines/defining-pipelines) explica cómo declarar dependencias y salidas de etapas.

Declarar una dependencia es una responsabilidad del diseño: ninguna herramienta puede inferir con seguridad todas las fuentes externas, su semántica y los efectos del código. Antes de activar la reutilización, prueba cambios en datos, parámetros y código; después prueba qué sucede ante una interrupción y cuando la salida previa falta o está dañada.

## Reproduce los controles

Desde la raíz del proyecto, con Python y Node.js:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/ml-cache-etapas/cache.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/ml-cache-etapas -v
node --test tests/ml-cache-etapas.test.mjs
```

Las pruebas comprueban el resultado obsoleto con la clave incompleta, la invalidación de entradas declaradas, la ausencia de publicación tras un fallo simulado y que modificar la copia devuelta no cambie la entrada guardada. El visor se contrasta con el control de cambio de datos del laboratorio.

Esta práctica usa una caché en memoria, una transformación determinista y un solo proceso. No ejecuta Prefect ni DVC, no reanuda entrenamientos reales y no demuestra recuperación distribuida. Para el flujo con checkpoint y puerta de calidad, vuelve a [pipelines de entrenamiento](/posts/pipelines-entrenamiento-dag-quality-gate).
