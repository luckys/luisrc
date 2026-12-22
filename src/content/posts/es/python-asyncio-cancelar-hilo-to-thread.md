---
id: P018-THREAD-CANCELLATION
title: 'Cancelar una tarea de asyncio no detiene el trabajo que ya empezó en un hilo'
published: 2026-12-07T16:00:00Z
locale: es
translationKey: python-asyncio-cancellation-running-thread
slug: python-asyncio-cancelar-hilo-to-thread
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Sigue una cancelación desde una tarea asyncio hasta una función bloqueante en un hilo y descubre qué garantías necesitas para detener el trabajo.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, asyncio, concurrencia, cancelacion]
---

Una petición llega a su límite de tiempo y la aplicación responde con un error. Sin embargo, la función que debía procesarla sigue ejecutándose en un hilo y, unos segundos después, realiza una escritura. ¿Cómo puede ocurrir si la tarea ya se canceló?

La respuesta está en la frontera entre **`asyncio`** y **`ThreadPoolExecutor`**. Cancelar la tarea que espera el resultado puede hacer que deje de esperar; no interrumpe por la fuerza una función que ya está ejecutándose en otro hilo. Si esa función realiza efectos externos, el resultado del timeout y el estado real de la operación pueden ser distintos.

## Dos vidas distintas: la tarea y la función del hilo

`asyncio.to_thread` permite ejecutar una función síncrona en un hilo sin bloquear directamente el event loop mientras esperamos su resultado. Una vez que el executor comienza a ejecutar la función, hay dos cosas que seguir:

```text
Event loop                              Hilo del executor

Task espera to_thread ── envía trabajo ──> función comienza
       │                                  │
       ├── cancel()                       │ sigue ejecutándose
       ↓                                  ↓
CancelledError                       termina o coopera para parar
```

La cancelación de la tarea solicita que se lance `CancelledError` en la corrutina cuando pueda procesarse. Si la cancelación llega **antes de que el executor empiece el trabajo**, puede que este se cancele sin ejecutarse. Una llamada que ya está ejecutándose en un `concurrent.futures.Future` no se puede cancelar mediante `Future.cancel()`. La [documentación de futures](https://docs.python.org/3/library/concurrent.futures.html#concurrent.futures.Future.cancel) distingue esos estados.

No se trata de una propiedad exclusiva del GIL: el problema es que cancelar la espera no proporciona un mecanismo general para interrumpir de forma segura una función arbitraria en otro hilo.

## Un experimento que espera a que el hilo haya empezado

El siguiente código usa eventos para ordenar el experimento. El hilo anuncia que ha comenzado y después espera una señal. Solo entonces cancelamos la tarea; la señal de salida se envía en el bloque `finally` para que la demostración no deje el hilo esperando indefinidamente.

```python
import asyncio
import threading


async def demonstrate() -> list[str]:
    loop = asyncio.get_running_loop()
    started = asyncio.Event()
    finished = asyncio.Event()
    release = threading.Event()
    events: list[str] = []

    def mark_started() -> None:
        events.append("worker_started")
        started.set()

    def mark_finished() -> None:
        events.append("worker_finished")
        finished.set()

    def blocking_work() -> None:
        loop.call_soon_threadsafe(mark_started)
        if not release.wait(timeout=5):
            loop.call_soon_threadsafe(finished.set)
            return
        loop.call_soon_threadsafe(mark_finished)

    task = asyncio.create_task(asyncio.to_thread(blocking_work))
    try:
        await asyncio.wait_for(started.wait(), timeout=2)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            events.append("task_cancelled")
        assert not finished.is_set()
    finally:
        release.set()
    await asyncio.wait_for(finished.wait(), timeout=2)
    return events


if __name__ == "__main__":
    print(asyncio.run(demonstrate()))
```

La salida observada con CPython 3.12.3 fue:

```text
['worker_started', 'task_cancelled', 'worker_finished']
```

El orden es la evidencia: el hilo ya había empezado, la tarea terminó con cancelación y el hilo pudo terminar después de que liberáramos su espera. Usamos `loop.call_soon_threadsafe` para notificar al event loop desde el hilo; los objetos `asyncio.Event` no son una primitiva para modificarse directamente desde cualquier hilo. Los límites de espera protegen el experimento frente a fallos, pero no son una medición de rendimiento.

El código y la prueba están en el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/python-thread-cancellation). Desde su raíz:

```bash
python3 -m unittest discover -s packages/python-thread-cancellation -v
python3 packages/python-thread-cancellation/cancellation.py
```

## Control adicional: pendiente frente a ejecutándose

Para aislar la frontera del executor, un [segundo laboratorio](/assets/laboratorios/python-future-cancelacion.zip) utiliza directamente `concurrent.futures.ThreadPoolExecutor`, no `asyncio.to_thread`. Con un único hilo, una primera función anuncia que ha comenzado y espera un evento. Mientras ocupa el hilo, enviamos una segunda función y solicitamos la cancelación de ambas.

```text
único hilo:   [ primera función: empezó ───── espera ───── termina ]
cola:                                      [ segunda función ]
                                              │
                                      cancel() antes de empezar
```

En CPython 3.12.3, el resultado fue:

| `concurrent.futures.Future` | Resultado de `cancel()` | Observación posterior |
| --- | --- | --- |
| Primera función ya iniciada | `False` | Termina al liberar el evento |
| Segunda función pendiente | `True` | Permanece cancelada y no se ejecuta |

<iframe src="/assets/interactive/python-future-cancelacion/explorer.html" title="Cancelación de un futuro pendiente o ya ejecutándose" loading="lazy" width="100%" height="350" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/python-future-cancelacion/explorer.html). Muestra el resultado archivado, no ejecuta hilos en el navegador.

El experimento usa un evento para garantizar que la primera función ya se ejecuta y que la segunda sigue pendiente cuando se llama a `cancel()`. Un marcador posterior confirma que el hilo ha procesado la cola antes de comprobar que la segunda función no se ejecutó. No estamos infiriendo ese estado a partir de una pausa arbitraria.

La llamada `Future.cancel()` del control es la de **`concurrent.futures`**. La cancelación de una `asyncio.Task` y la del futuro del executor son operaciones distintas; `to_thread` añade la frontera entre ambas. El resultado depende del estado cuando se intenta cancelar: en una aplicación real el trabajo puede empezar entre la solicitud y el intento de cancelación. El control demuestra ambos estados forzados, no predice qué lado ganará una carrera.

Desde la raíz del blog:

```bash
python3 examples/python-future-cancelacion/run.py
python3 -m unittest discover -s examples/python-future-cancelacion -v
```

La prueba verifica ambos valores de retorno, la finalización de la primera función y que la segunda no se ejecutó. Los timeouts evitan que la demostración quede esperando indefinidamente; no son límites de rendimiento ni una solución de cancelación para una operación bloqueante real.

## Un timeout no confirma que la operación se haya detenido

Supongamos que la función del hilo llama a un proveedor externo para crear un pedido. La aplicación deja de esperar al agotarse su plazo, pero el proveedor podría recibir la solicitud y aceptarla después. Un reintento sin identificar la operación podría crear otro pedido.

Para diseñar esa frontera conviene responder a preguntas distintas:

1. **¿Cuánto tiempo esperamos?** Configura un límite en la operación bloqueante o en el cliente que la ejecuta, no solo en la corrutina que espera.
2. **¿Puede detenerse el trabajo de forma cooperativa?** Un `threading.Event` puede indicar que se abandone entre pasos; la función debe consultarlo. No puede interrumpir por sí solo una llamada bloqueante que nunca devuelve el control.
3. **¿Qué ocurrió fuera del proceso?** Usa una clave de idempotencia cuando el proveedor la soporte y conserva un estado que permita consultar o reconciliar el resultado. Un timeout de red no demuestra por sí mismo ni éxito ni fallo.
4. **¿Qué pasa al cerrar la aplicación?** La gestión del executor y las operaciones pendientes afecta al cierre. En particular, `asyncio.run()` gestiona el cierre del executor por defecto; no conviene asumir que cancelar una tarea elimina inmediatamente el trabajo del hilo.

El evento `release` del experimento controla un punto de espera artificial. No es una solución genérica para cancelar una biblioteca o una llamada de red. Para esas operaciones, revisa sus propios límites, cancelación y semántica de efectos antes de elegir una estrategia.

## Cuándo utilizar to_thread

`to_thread` es útil para integrar una función síncrona que puede bloquear el event loop, especialmente durante entrada y salida. Aun así, hay que limitar la concurrencia y entender cómo termina el trabajo. En CPython convencional, el GIL condiciona el paralelismo de código Python puro; algunas extensiones nativas lo liberan y existen compilaciones *free-threaded*, por lo que la elección para CPU requiere medir la implementación y la carga concretas.

Cuando una operación necesita aislamiento o límites de ejecución más fuertes, un proceso separado puede ofrecer otras opciones, con costes y obligaciones propios: comunicación, limpieza y tratamiento de efectos que ya hayan ocurrido. Cambiar a procesos tampoco deshace una escritura externa.

La [referencia de `asyncio.to_thread`](https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread), la [cancelación de tareas](https://docs.python.org/3/library/asyncio-task.html#task-cancellation) y la [guía de comunicación entre hilos y el event loop](https://docs.python.org/3/library/asyncio-dev.html#concurrency-and-multithreading) detallan los mecanismos que usa este ejemplo.

Continúa con [por qué un `await` no siempre suspende la tarea](/posts/python-asyncio-await-no-siempre-suspende).

Fuentes primarias consultadas el 21 de diciembre de 2026: [cancelación de Future en Python 3.12](https://docs.python.org/3.12/library/concurrent.futures.html#concurrent.futures.Future.cancel) y [tareas y `to_thread` en Python 3.12](https://docs.python.org/3.12/library/asyncio-task.html#asyncio.to_thread).
