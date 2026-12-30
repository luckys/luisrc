---
id: P018-AWAIT-SCHEDULING
title: 'Un await no siempre cede el control: qué ocurre cuando el resultado ya está listo'
published: 2026-12-07T17:00:00Z
locale: es
translationKey: python-asyncio-await-already-ready-scheduling
slug: python-asyncio-await-no-siempre-suspende
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Compara una espera ya resuelta con otra pendiente y observa cómo puede afectar al event loop de asyncio.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, asyncio, concurrencia, rendimiento]
---

Un consumidor procesa datos con `await` dentro de cada iteración. Aun así, otra tarea tarda en ejecutarse hasta que termina todo el lote. El código contiene puntos de espera, pero eso no demuestra que alguno haya suspendido realmente la tarea.

La diferencia aparece cuando la operación esperada ya tiene un resultado disponible. En ese caso, puede devolverlo inmediatamente y la corrutina que la espera continúa en el mismo turno. Para verlo compararemos un **`asyncio.Event`** activado con otro que todavía necesita una señal.

## La misma espera puede devolver al instante o suspenderse

Un evento activado permite que `wait()` retorne inmediatamente. Si aún no está activado, `wait()` espera hasta que otra tarea lo active:

```text
Evento activado     → await event.wait() → continuar ahora
Evento no activado  → await event.wait() → suspender → otra tarea lo activa
```

La palabra `await` identifica una operación que *puede* suspender. No impone que todas las operaciones esperadas necesiten suspenderse. Por ejemplo, recibir un resultado ya disponible, consultar una caché asíncrona que puede devolver inmediatamente o consumir datos ya almacenados pueden tomar caminos distintos a los de una espera real. El comportamiento exacto depende de cada operación y su implementación.

## Qué pasa dentro de `Event.wait()` en CPython 3.12

En el [código de `Event.wait()` de CPython 3.12.3](https://github.com/python/cpython/blob/v3.12.3/Lib/asyncio/locks.py), la función comprueba primero su indicador interno. Si ya está activado, devuelve `True` sin crear un objeto de espera. Si no lo está, crea un `Future`, lo añade a los esperadores y hace `await` sobre él; al terminar o cancelarse, retira ese esperador en un `finally`.

![Dos caminos de Event.wait: resultado inmediato o Future pendiente](/assets/visuals/python-await/event-fast-path.svg)

Ese detalle explica por qué la misma línea del programa puede tener dos recorridos distintos. Es una descripción de **esa versión de CPython y asyncio**, no una promesa sobre los atributos privados de cualquier implementación. La documentación de `Event` es el contrato público; el código interno nos ayuda a entender el mecanismo concreto.

La tarea que ejecuta la corrutina avanza hasta que esta termina o alguna operación esperada se suspende. La implementación de referencia en Python de `Future.__await__` distingue un futuro pendiente, que cede el objeto al mecanismo de tareas, de uno ya terminado, que obtiene el resultado sin esa suspensión. En esta instalación el tipo público es `_asyncio.Future`, implementado en C; la versión Python de referencia ayuda a leer la idea, pero no demuestra que ambos caminos tengan el mismo coste o disposición interna. Un `Future` terminado también puede contener una excepción o estar cancelado: «terminado» no significa necesariamente éxito. Consulta la [referencia de `asyncio.Future` para Python 3.12](https://docs.python.org/3.12/library/asyncio-future.html) y el [código de referencia de esa versión](https://github.com/python/cpython/blob/v3.12.3/Lib/asyncio/futures.py).

## Observar quién avanza con un evento ya activado

En este ejemplo creamos una tarea observadora y después ejecutamos tres esperas sobre un evento ya activado. El código está completo; los tres pasos no hacen trabajo útil, solo permiten seguir el orden:

```python
import asyncio


async def compare_ready_wait(yield_control: bool) -> list[str]:
    events: list[str] = []
    ready = asyncio.Event()
    ready.set()

    async def probe() -> None:
        events.append('probe')

    probe_task = asyncio.create_task(probe())
    events.append('start')
    for _ in range(3):
        await ready.wait()
        if yield_control:
            await asyncio.sleep(0)
    events.append('end')
    await probe_task
    return events


async def main() -> None:
    print(await compare_ready_wait(False))
    print(await compare_ready_wait(True))


if __name__ == '__main__':
    asyncio.run(main())
```

Una ejecución local con CPython 3.12.3, el event loop predeterminado y la configuración normal de creación de tareas produjo:

```text
['start', 'end', 'probe']
['start', 'probe', 'end']
```

En la primera ejecución, cada `ready.wait()` encuentra el evento activado. La tarea principal continúa hasta `end` y solo después, al esperar `probe_task`, la observadora registra `probe`. En la segunda, `asyncio.sleep(0)` suspende la tarea actual y permite que la observadora avance antes de `end`.

La [documentación de `asyncio.sleep`](https://docs.python.org/3/library/asyncio-task.html#asyncio.sleep) indica que suspende la tarea y que el valor cero ofrece un camino para ceder el control. Eso **no promete un límite de latencia ni un orden justo entre todas las tareas**. El orden de nuestra lista corresponde a este programa y a la configuración indicada; por ejemplo, una *task factory* de ejecución inmediata puede cambiar cuándo comienza `probe`.

## Qué cambia cuando el evento todavía no está activado

El [experimento completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-await-scheduling/scheduling.py) incluye una tercera variante:

```python
async def compare_pending_wait() -> list[str]:
    events: list[str] = []
    ready = asyncio.Event()

    async def setter() -> None:
        events.append('setter')
        ready.set()

    setter_task = asyncio.create_task(setter())
    events.append('before_wait')
    await ready.wait()
    events.append('after_wait')
    await setter_task
    return events
```

Al llamarla desde un event loop, el resultado observado fue `['before_wait', 'setter', 'after_wait']`. Esta vez el evento está desactivado cuando se llega a `wait()`: la espera se suspende, la tarea `setter` lo activa y la primera puede continuar.

No hace falta un temporizador para demostrarlo. El propio estado del evento coordina el ejemplo, y las pruebas comprueban el orden de los tres escenarios. Puedes ejecutarlas desde la raíz del repositorio de ejemplos:

```bash
python3 -m unittest discover -s packages/python-await-scheduling -v
python3 packages/python-await-scheduling/scheduling.py
```

## Un Future terminado y su callback no avanzan a la vez

Que el resultado esté disponible tampoco significa que todos sus callbacks ya se hayan ejecutado. Este [caso del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-await-scheduling/scheduling.py) completa el `Future`, registra después un callback y lo espera:

```python
import asyncio

async def example() -> list[str]:
    events: list[str] = []
    loop = asyncio.get_running_loop()
    future = loop.create_future()
    callback_finished = asyncio.Event()
    future.set_result('ready')

    def callback(_future: asyncio.Future[str]) -> None:
        events.append('callback')
        callback_finished.set()

    future.add_done_callback(callback)
    events.append('before_await')
    value = await future
    events.append(f'after_await:{value}')
    await callback_finished.wait()
    events.append('callback_observed')
    return events

print(asyncio.run(example()))
```

En CPython 3.12.3 con el event loop predeterminado se observa:

```text
['before_await', 'after_await:ready', 'callback', 'callback_observed']
```

Al registrar un callback sobre un `Future` ya terminado, `asyncio` lo **programa** con `loop.call_soon()`; no lo ejecuta dentro de esa llamada. El `await` del futuro terminado recupera el resultado antes de que el bucle atienda ese callback. La espera del evento da al callback una oportunidad de ejecutarse y deja explícito cuándo se ha observado su efecto. La [documentación de `add_done_callback`](https://docs.python.org/3.12/library/asyncio-future.html#asyncio.Future.add_done_callback) especifica la programación para el caso ya terminado.

La consecuencia de diseño es concreta: si un callback actualiza un índice o libera un recurso, no supongas que `await future` prueba que ese efecto ya ocurrió. Haz que el efecto forme parte del resultado esperado o usa una señal explícita. Este ejemplo no demuestra un orden general entre todos los callbacks y tareas, ni mide latencia. El laboratorio reúne ahora cuatro pruebas, incluida esta distinción.

## Qué decisión tomar en una aplicación real

Si un bucle puede procesar muchos elementos que ya están disponibles, mide si monopoliza el event loop. Una posibilidad es procesar lotes acotados y ceder entre ellos, pero el tamaño del lote debe elegirse según la carga y la latencia observada. Añadir `sleep(0)` en cada iteración tiene un coste y no corrige una operación síncrona que tarda mucho antes de llegar al siguiente punto de suspensión.

Si el trabajo es bloqueante, considera trasladarlo a un hilo cuando corresponda; si es cálculo intensivo, evalúa procesos u otras alternativas según la implementación y la carga. En cualquier caso, revisa cómo se cancelan las operaciones y qué efectos pueden quedar pendientes. La entrega sobre [cancelar una tarea que espera un hilo](/posts/python-asyncio-cancelar-hilo-to-thread) muestra una frontera donde dejar de esperar no detiene el trabajo.

También conviene comprobar las invariantes alrededor de un `await`: si la operación se suspende, otras tareas pueden cambiar el estado compartido antes de que la corrutina continúe. La [referencia de `asyncio.Event`](https://docs.python.org/3/library/asyncio-sync.html#asyncio.Event) describe su comportamiento; no es una primitiva segura para sincronizar hilos del sistema operativo.

La siguiente entrega compara [semáforos y colas para limitar trabajo pendiente](/posts/python-asyncio-semaforo-cola-admision).
