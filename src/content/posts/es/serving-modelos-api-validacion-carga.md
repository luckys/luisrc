---
id: "P161-SERVING"
title: "Servir un modelo de ML: API, validación y una prueba de carga local"
published: "2026-11-30T12:00:00Z"
locale: "es"
translationKey: "ml-model-serving-api-validation-load"
slug: "serving-modelos-api-validacion-carga"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P022", "P055", "P099", "P159-MLFLOW"]
description: "Expón un modelo didáctico mediante FastAPI, valida sus entradas y mide una carga local sin confundirla con un SLA."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "inferencia", "fastapi", "latencia"]
---

Un modelo funciona en un notebook y obtiene una buena métrica de validación. Al conectarlo a una aplicación aparecen otras preguntas: ¿qué pasa si falta una característica?, ¿cuándo se carga el modelo?, ¿cuántas solicitudes puede atender y cómo responde cuando está ocupado?

Vamos a exponer localmente el clasificador Iris registrado en la [entrega de MLflow](/posts/mlflow-experimentos-registro-modelos). Construiremos una API pequeña, probaremos sus entradas y ejecutaremos una carga acotada. Es un laboratorio aislado, no un servicio público ni una recomendación para tomar decisiones reales.

## Online, batch y trabajos asíncronos

La **inferencia online** devuelve una respuesta a una solicitud individual mientras el cliente espera. Puede ser útil cuando una interfaz necesita una predicción inmediata, aunque debe manejar límites de tiempo y capacidad.

La **inferencia batch** agrupa muchos elementos y los procesa como lote; puede aprovechar mejor recursos cuando no hace falta una respuesta por elemento en el momento. Una tercera opción es aceptar un **trabajo asíncrono**, ponerlo en una cola y permitir que el cliente consulte su estado o reciba una notificación posterior. Cada opción cambia el contrato, el tratamiento de errores y la experiencia del cliente.

El ejemplo de este artículo implementa solo la primera opción: una solicitud HTTP con cuatro números devuelve una clase. No incluye cola ni procesamiento batch.

## Cargar un modelo antes de aceptar tráfico

La API usa el artefacto de la versión `3` del laboratorio anterior. Durante el arranque comprueba el SHA-256 fijado en el código, carga el modelo local de confianza y realiza una predicción de calentamiento. Solo después termina el arranque de la aplicación y queda disponible `/ready`.

```text
arranque → verificar artefacto → cargar → warm-up → ready
                                                     ↓
solicitud → validar esquema → reservar capacidad → predecir → respuesta
```

El hash detecta cambios respecto al valor esperado, pero no autentica el modelo si alguien puede modificar tanto el archivo como el código que contiene ese valor. El artefacto usa serialización basada en **pickle**, que puede ejecutar código al cargarse. El ejemplo carga únicamente los bytes verificados del laboratorio; nunca debe adaptarse para aceptar modelos de fuentes desconocidas sin un proceso de confianza adecuado.

Cargar el modelo una sola vez por proceso evita hacerlo para cada solicitud. Si añadimos varios **workers**, cada proceso puede mantener su propia copia y consumir memoria adicional. El warm-up usado aquí es una sola predicción y no demuestra que se hayan eliminado todos los costes de arranque en otros modelos o dispositivos.

## Un contrato explícito para la entrada

La API recibe medidas en centímetros con nombres definidos. El esquema rechaza campos adicionales, datos ausentes, cadenas donde se esperan números y valores fuera del intervalo `0–20` que fijamos para el ejercicio:

```json
{
  "sepal_length_cm": 5.1,
  "sepal_width_cm": 3.5,
  "petal_length_cm": 1.4,
  "petal_width_cm": 0.2
}
```

Una respuesta de ejemplo es:

```json
{"model_version": 3, "class_id": 0, "class_name": "setosa"}
```

El límite numérico es una validación básica del contrato, no una prueba de que todas las combinaciones aceptadas sean biológicamente plausibles o estén dentro de la distribución de entrenamiento. FastAPI devuelve `422` para los ejemplos inválidos probados. La [documentación de FastAPI](https://fastapi.tiangolo.com/tutorial/body/) explica cómo se validan cuerpos de petición con modelos Pydantic.

## Capacidad y concurrencia

La función de predicción es síncrona; FastAPI la ejecuta mediante su mecanismo de trabajo para endpoints síncronos. Dentro del proceso usamos un semáforo con cuatro permisos. Si los cuatro están ocupados cuando una solicitud llega a la función de inferencia, el ejemplo devuelve `503` en vez de esperar dentro de ese semáforo.

El límite es **por proceso**, no global. Además, puede haber espera en otras partes, como la aceptación de conexiones o el pool de threads, antes de llegar al semáforo. La prueba de saturación ocupa los cuatro permisos y comprueba directamente la excepción `503`; la prueba de carga descrita a continuación no produjo respuestas `503` y, por tanto, no mide cómo se comportaría el sistema bajo una saturación sostenida.

En producción habría que definir límites, colas y comportamiento de rechazo en toda la cadena, además de tiempos máximos y presupuestos de recursos. El bloqueo de un thread, el tamaño del modelo y el número de procesos cambian la capacidad real.

## Una prueba de carga local

Ejecutamos el servidor y el cliente en el mismo contenedor, sin red externa, con un proceso Uvicorn, límite de dos CPU y 2 GiB de memoria. Después de `10` solicitudes de calentamiento, un cliente de hasta `8` threads envió `200` solicitudes válidas en un esquema **closed-loop**: cada thread espera su respuesta antes de iniciar otra.

| Medida de una ejecución | Resultado |
| --- | ---: |
| Respuestas `200` | 200 de 200 |
| Respuestas `503` u otros errores | 0 |
| Duración total | 0,770 s |
| Solicitudes intentadas por segundo | 259,6 |
| Latencia p50 de respuestas exitosas | 25,48 ms |
| Latencia p95 de respuestas exitosas | 47,80 ms |

Las latencias se miden en el cliente desde antes de abrir la solicitud hasta leer la respuesta JSON. Los percentiles usan *nearest rank* y solo incluyen respuestas `200`; el throughput divide todas las solicitudes intentadas entre el tiempo total. No incluye arranque ni warm-up y sí incluye el recorrido HTTP local y la planificación del cliente. Los resultados cambian entre ejecuciones y equipos.

Una prueba cerrada como esta no reproduce necesariamente llegadas independientes de usuarios ni redes reales. Con solo 200 solicitudes, el p95 también es una estimación limitada. Los números muestran cómo registrar un protocolo y sus errores; **no son un SLA ni una capacidad garantizada**.

## Cache, latencia y SLA

Una caché puede ayudar cuando se repiten entradas y el resultado es válido durante un tiempo, pero su clave debe incluir la versión del modelo y todos los parámetros que afectan a la predicción. También hay que decidir caducidad, invalidación y tratamiento de datos sensibles. El laboratorio no implementa caché.

Un **SLO** define un objetivo interno medible, por ejemplo una proporción de solicitudes válidas por debajo de una latencia en una ventana concreta. Un **SLA** es un compromiso acordado con consumidores que suele incluir condiciones y consecuencias. Antes de fijar cualquiera de ellos necesitamos medir el sistema representativo, definir qué errores y percentiles cuentan y observarlo durante suficiente tiempo.

### Qué podemos deducir de los percentiles guardados

Supongamos una regla ilustrativa: una solicitud válida es «buena» si responde `200` y termina en **50 ms o menos**. La proporción sería `solicitudes buenas / solicitudes válidas`; los errores formarían parte del denominador. La [guía de Google sobre SLI y SLO](https://sre.google/sre-book/service-level-objectives/) explica por qué las medidas y sus objetivos deben definirse antes de interpretar el servicio.

En la ejecución archivada todas las `200` solicitudes recibieron `200`. El p95 de las respuestas exitosas fue `47,80 ms`. Con *nearest rank*, el p95 de 200 valores es el valor ordenado en la posición `ceil(0,95 × 200) = 190`. Por tanto, sabemos que **al menos 190 de 200** respuestas duraron 50 ms o menos. La cifra exacta puede estar entre 190 y 200: no conservamos los tiempos individuales.

Si cambiamos el límite hipotético a **40 ms**, el p50 de `25,48 ms` garantiza al menos `100` respuestas dentro del límite, pero el p95 de `47,80 ms` implica que como máximo hubo `189`. El porcentaje está entre `50 %` y `94,5 %`; la muestra no alcanzaría un objetivo hipotético del `95 %` con ese límite. Estos intervalos son consecuencias de los percentiles guardados, no intervalos estadísticos de confianza.

```bash
python3 packages/ml-serving/slo_bounds.py
python3 -m unittest discover -s packages/ml-serving -p test_slo_bounds.py -v
```

El cálculo trata como válidas las solicitudes de esta prueba y como buenas solo las respuestas `200` dentro del límite. Si hubiese errores, permanecerían en el denominador aunque los percentiles se calcularan solo con éxitos. Es una elección de ejemplo: un SLI real necesita definir qué tráfico es válido, cómo cuenta rechazos y timeouts, el periodo y dónde empieza y termina la medición. Una ejecución local cerrada de 200 solicitudes no establece el cumplimiento de un SLO de producción.

## Reproducir el laboratorio

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-serving) contiene la API, las pruebas y el informe de esta ejecución. Se apoya en el artefacto local del laboratorio de MLflow y en la imagen fijada:

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" \
  -e OMP_NUM_THREADS=1 -e OPENBLAS_NUM_THREADS=1 -e MKL_NUM_THREADS=1 \
  -v "$PWD/packages:/work" -w /work/ml-serving --entrypoint bash \
  ghcr.io/mlflow/mlflow@sha256:752d6d7e9fae6c321a67632fdc835b42b2d39f6dd6d684e483f4de0772743e81 \
  run_checks.sh
```

El script levanta Uvicorn en `127.0.0.1` dentro del contenedor, ejecuta las pruebas y la carga, y detiene el servidor al salir. El contenedor usa `--network none`; no publica puertos. Por defecto, el informe nuevo queda en `/tmp` dentro del contenedor y las cifras variarán; `LOAD_REPORT` permite guardarlo en una ruta montada. No incluye autenticación, TLS, observabilidad completa ni una política de despliegue: esas piezas se deben diseñar antes de ofrecer una API real a terceros.

## Para seguir aprendiendo

- [FastAPI: cuerpos de petición](https://fastapi.tiangolo.com/tutorial/body/) y [conceptos de despliegue](https://fastapi.tiangolo.com/deployment/concepts/).
- [Código, pruebas e informe de carga](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-serving).
