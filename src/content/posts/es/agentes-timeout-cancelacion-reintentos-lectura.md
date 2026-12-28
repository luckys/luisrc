---
id: "AGENT-READ-TIMEOUT"
title: "Timeouts y reintentos en agentes: qué sabemos cuando una herramienta no responde"
published: "2026-11-09T13:00:00Z"
locale: "es"
translationKey: "agent-timeout-cancellation-read-retries"
slug: "agentes-timeout-cancelacion-reintentos-lectura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["AGENT-LOOP-STATE"]
description: "Limita intentos de lectura, propaga cancelaciones y distingue un timeout local de la certeza sobre una operación remota."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "timeouts", "retries", "asyncio"]
---

Un agente consulta una factura, pero la herramienta tarda demasiado. La aplicación deja de esperar y el modelo vuelve a pedir la misma consulta. Si nadie limita los intentos, cada solicitud del usuario puede multiplicar la carga sobre un servicio que ya está teniendo problemas.

El [bucle anterior](/posts/agente-bucle-historial-resultados-limite-turnos) limita el número de turnos del modelo. Eso no basta para detener una herramienta que no responde. Necesitamos decidir cuánto esperar, cuándo volver a intentar y cómo comunicar que no conocemos el resultado.

En esta entrega construiremos un helper asíncrono para una **lectura simulada sin efectos**. El ejemplo es independiente del bucle anterior: todavía no conecta un agente con una API remota. También veremos por qué la misma política no debe aplicarse automáticamente a una escritura.

## Un timeout describe la espera del cliente

Imagina que la herramienta envía una solicitud a un servicio y la aplicación deja de esperar antes de recibir respuesta:

```text
Aplicación                  Servicio remoto
    │                              │
    ├──── solicitud ──────────────►│
    │                              │ procesa o espera
    │ vence el tiempo local        │
    ├── deja de esperar            │
    │                              ├── podría terminar después
    ▼                              ▼
resultado desconocido       respuesta tardía o perdida
```

Para una consulta sin efectos, repetir puede ser una opción si el servicio y el presupuesto lo permiten. La segunda lectura podría devolver datos distintos porque el estado cambió entre intentos; «se puede repetir» no implica «siempre devuelve lo mismo».

Para una escritura, un timeout **no demuestra que la operación haya fallado**. El servicio podría haber realizado el cambio y perdido la respuesta. Repetir sin un protocolo adecuado puede duplicar el efecto. Las claves de idempotencia, la consulta del estado remoto y la reconciliación son posibles piezas de solución, pero sus garantías dependen del servicio y del diseño completo. La [guía de AWS sobre timeouts y reintentos](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explica esta incertidumbre y el coste de aumentar la carga con reintentos.

## Qué límites vamos a aplicar

El helper del laboratorio recibe una función asíncrona `read`, un máximo de intentos y un timeout **por intento**. Reintenta únicamente dos situaciones definidas para el ejemplo: `TransientReadError` y `asyncio.TimeoutError`. Otros errores se propagan.

| Situación | Resultado del ejemplo |
| --- | --- |
| La lectura devuelve un valor | `ok`, con el valor y número de intentos. |
| Se agotan intentos por fallo transitorio | `unavailable`. |
| Se agotan intentos por timeout | `timeout`. |
| La tarea exterior se cancela | Se propaga `CancelledError`. |
| Ocurre otro error | Se propaga para que otra capa lo gestione. |

Si los intentos fallan por motivos distintos, la etiqueta final describe **el último intento**, no todo el historial. En una aplicación real convendría registrar cada intento con su motivo y tiempo, sin incluir datos sensibles innecesarios.

El laboratorio incluye una [variante con historial](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/read_retry_trace.py). Para un fallo transitorio seguido de timeout devuelve `status: "timeout"`, `attempts: 2` e `history: ["unavailable", "timeout"]`. Si el segundo intento tiene éxito, el historial termina en `"ok"`; el valor de la factura se devuelve aparte y no se copia en esa lista.

La variante sigue tratando del mismo modo un timeout lanzado por la lectura y el impuesto por `wait_for`. Si se cancela la tarea exterior, propaga `CancelledError` y no devuelve el historial parcial. Una aplicación que necesite conservarlo durante una cancelación tendría que diseñar un registro externo apropiado; esta lista en memoria no es una auditoría durable.

El ejemplo **no comprueba** que `read` sea realmente una lectura. Esa es una precondición del llamador. Tampoco limita el tiempo total del bucle: tres intentos de un segundo pueden consumir más de un segundo en conjunto, además del tiempo necesario para cancelar y limpiar recursos.

## Implementar una lectura con intentos acotados

El archivo [read_retry.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/read_retry.py) utiliza la biblioteca estándar de Python:

```python
import asyncio
import math


class TransientReadError(Exception):
    pass


async def read_with_retry(read, *, max_attempts, timeout_seconds):
    if (type(max_attempts) is not int or max_attempts < 1
            or isinstance(timeout_seconds, bool)
            or not isinstance(timeout_seconds, (int, float))
            or not math.isfinite(timeout_seconds) or timeout_seconds <= 0):
        raise ValueError('invalid retry settings')
    for attempt in range(1, max_attempts + 1):
        try:
            value = await asyncio.wait_for(read(), timeout=timeout_seconds)
            return {'status': 'ok', 'value': value, 'attempts': attempt}
        except asyncio.TimeoutError:
            if attempt == max_attempts:
                return {'status': 'timeout', 'attempts': attempt}
        except TransientReadError:
            if attempt == max_attempts:
                return {'status': 'unavailable', 'attempts': attempt}
```

Cada llamada a `read()` crea un nuevo intento. Si llega un resultado, la función devuelve inmediatamente. Si ocurre uno de los dos errores previstos y quedan intentos, pasa al siguiente. No hay espera entre intentos en esta demostración; introducir reintentos inmediatos en un servicio real puede empeorar una sobrecarga.

El ejemplo también clasifica como `timeout` un `asyncio.TimeoutError` que lance la propia lectura. No distingue ese caso del timeout impuesto por `wait_for`. Una integración real debe definir qué significan las excepciones de su cliente y conservar suficiente información para diagnosticarlas.

## Cancelar es solicitar cooperación

Cuando vence el timeout, `asyncio.wait_for` solicita la cancelación de la tarea esperada y espera a que esa cancelación se gestione. La [documentación de Python](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait_for) advierte que el tiempo total puede superar el timeout mientras se espera esa finalización.

Una corrutina puede capturar `CancelledError` y terminar devolviendo un valor. Las pruebas del laboratorio muestran ese caso: el helper recibe el valor y devuelve `ok`, aunque el timeout haya disparado la cancelación. La prueba ilustra el comportamiento de esta implementación y de `wait_for`; no significa que sea una buena política ignorar cancelaciones.

La cancelación de la tarea exterior también se propaga en el ejemplo. Cancelar la espera local no garantiza que un servidor remoto haya detenido su trabajo. Si la operación usa un hilo, una biblioteca bloqueante o un servicio que no procesa cancelaciones, hacen falta mecanismos y límites apropiados para esos componentes.

## Ejecutar y observar las pruebas

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas de lectura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_read_retry.py) cubren un fallo transitorio seguido de éxito, agotamiento de intentos, timeout con limpieza, cancelación externa, una excepción inesperada y una corrutina que absorbe la cancelación. En la ejecución local con Python 3.12 pasaron **22 pruebas** del laboratorio completo.

Para probar un fallo sin red, sustituye una función `read` real por una corrutina que lance `TransientReadError` en su primera llamada y devuelva un diccionario en la segunda. El test verifica que `attempts` es 2. La prueba de timeout usa una espera controlada mediante `asyncio.Event`; no hace falta retrasar una API externa.

## Antes de usar reintentos en una aplicación

Un límite de intentos evita un bucle infinito, pero no evita que miles de clientes vuelvan a llamar al mismo tiempo. **Backoff** introduce esperas crecientes y **jitter** distribuye esas esperas para reducir la sincronización. También conviene fijar un deadline global que incluya intentos, esperas y otras etapas de la solicitud. El ejemplo no implementa ninguna de estas tres medidas.

Para elegir tiempos, mide la latencia de la dependencia y ten en cuenta el presupuesto de la operación completa. Un valor demasiado bajo puede provocar falsos timeouts y más tráfico; uno demasiado alto puede mantener recursos ocupados demasiado tiempo. No hay un número universal válido para todas las herramientas.

Si el agente recibe `timeout`, debe comunicar que no pudo obtener un resultado, no inventar el estado de la factura. Si la operación tenía efectos externos, la ruta segura depende de su contrato: antes de reintentar puede ser necesario consultar su estado o dejarla pendiente de reconciliación. Una aprobación humana tampoco convierte por sí sola una escritura repetida en idempotente.

## Ejercicio: conserva el motivo de cada intento

Ejecuta las pruebas de la variante `read_retry_trace.py` y sigue una secuencia de dos intentos: el primero lanza `TransientReadError` y el segundo agota el timeout. Comprueba que devuelve dos intentos, estado final `timeout` y ambos motivos en orden, sin copiar el valor de la factura al historial.

Después explica qué ocurre si el usuario cancela durante el segundo intento. No captures `CancelledError` para convertirlo silenciosamente en un éxito. La siguiente entrega abordará cómo presentar una propuesta de cambio y qué debe comprobarse antes de ejecutar una acción aprobada.

## Referencias

- [Python: `asyncio.wait_for` y cancelación](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait_for), consultado el 24 de noviembre de 2026.
- [AWS Builders’ Library: timeouts, reintentos y backoff con jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/), consultado el 24 de noviembre de 2026.
