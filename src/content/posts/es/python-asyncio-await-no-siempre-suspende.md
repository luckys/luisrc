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

## Qué decisión tomar en una aplicación real

Si un bucle puede procesar muchos elementos que ya están disponibles, mide si monopoliza el event loop. Una posibilidad es procesar lotes acotados y ceder entre ellos, pero el tamaño del lote debe elegirse según la carga y la latencia observada. Añadir `sleep(0)` en cada iteración tiene un coste y no corrige una operación síncrona que tarda mucho antes de llegar al siguiente punto de suspensión.

Si el trabajo es bloqueante, considera trasladarlo a un hilo cuando corresponda; si es cálculo intensivo, evalúa procesos u otras alternativas según la implementación y la carga. En cualquier caso, revisa cómo se cancelan las operaciones y qué efectos pueden quedar pendientes. La entrega sobre [cancelar una tarea que espera un hilo](/posts/python-asyncio-cancelar-hilo-to-thread) muestra una frontera donde dejar de esperar no detiene el trabajo.

También conviene comprobar las invariantes alrededor de un `await`: si la operación se suspende, otras tareas pueden cambiar el estado compartido antes de que la corrutina continúe. La [referencia de `asyncio.Event`](https://docs.python.org/3/library/asyncio-sync.html#asyncio.Event) describe su comportamiento; no es una primitiva segura para sincronizar hilos del sistema operativo.

La siguiente entrega compara [semáforos y colas para limitar trabajo pendiente](/posts/python-asyncio-semaforo-cola-admision).
