---
id: P018-CONTEXT-PROPAGATION
title: 'Contexto en asyncio: cuándo una tarea o un hilo capturan el identificador de una petición'
published: 2026-12-21T14:30:00Z
locale: es
translationKey: python-asyncio-contextvars-task-thread-capture
slug: python-contextvars-tareas-hilos-captura
draft: true
status: draft
level: avanzado
prerequisites: [P018-THREAD-CANCELLATION]
description: 'Sigue una variable de contexto al crear tareas, esperar to_thread y usar un executor, y comprueba qué sucede con valores mutables.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, asyncio, concurrencia, observabilidad]
---

Una aplicación registra el identificador de cada petición para relacionar sus logs. Dos corrutinas comparten el mismo hilo y, sin embargo, cada una necesita conservar su propio identificador. Después una de ellas envía trabajo a un hilo y el valor que aparece allí no es el que esperabas.

La pregunta decisiva es **cuándo se copia el contexto y en qué contexto empieza a ejecutarse cada operación**. Lo comprobaremos con `ContextVar`, `create_task`, `to_thread` y un `ThreadPoolExecutor` nuevo. Los resultados se obtuvieron con CPython 3.12.3.

## Un contexto no es simplemente una variable por hilo

`threading.local()` separa datos entre hilos, pero varias tareas asíncronas pueden intercalarse en un mismo hilo. `ContextVar` permite asociar valores al contexto actual y `asyncio` integra esos contextos con sus tareas. La [PEP 567](https://peps.python.org/pep-0567/) explica por qué el almacenamiento local al hilo no basta para ese caso.

Por defecto, `asyncio.create_task()` crea una copia del contexto actual para la nueva tarea. En este control, la tarea se crea cuando `request_id` vale `A`; después el padre cambia su propio valor a `B`:

```python
import asyncio
import contextvars

request_id = contextvars.ContextVar('request_id', default='unset')

async def example():
    token = request_id.set('A')
    try:
        async def read():
            return request_id.get()

        child = asyncio.create_task(read())
        request_id.set('B')
        return await child, request_id.get()
    finally:
        request_id.reset(token)
```

El resultado observado es `('A', 'B')`. La tarea hija conserva el enlace que se copió al crearla; cambiar el enlace del padre después no lo actualiza. Se puede proporcionar un contexto explícito a `create_task`, así que esta descripción corresponde a la opción por defecto del ejemplo. La [referencia de tareas de Python 3.12](https://docs.python.org/3.12/library/asyncio-task.html#asyncio.create_task) detalla ese parámetro.

## Crear una corrutina no es empezar a ejecutarla

`asyncio.to_thread` devuelve una corrutina. En la implementación de CPython 3.12, la copia del contexto se realiza dentro de esa corrutina, cuando empieza a ejecutarse. Por tanto, en este recorrido:

```python
request_id.set('A')
pending = asyncio.to_thread(request_id.get)  # todavía no se ha esperado
request_id.set('B')
value = await pending                        # el hilo observa B
```

El resultado es `B`: el cuerpo de `to_thread` comienza en el contexto que tiene `B`. El bloque anterior es el núcleo de una función asíncrona; el [laboratorio completo](https://github.com/luckys/luisrc/blob/posts-series/examples/python-contexto-tareas/context_demo.py) incluye restauración y ejecución.

Ahora cambiemos solo cómo programamos ese trabajo:

```python
request_id.set('A')
task = asyncio.create_task(asyncio.to_thread(request_id.get))
request_id.set('B')
value = await task  # el hilo observa A; el padre conserva B
```

Aquí `create_task` copia el contexto con `A`. Cuando `to_thread` comienza dentro de esa tarea, toma la copia de **ese** contexto. El padre continúa con `B`. La [documentación de `to_thread`](https://docs.python.org/3.12/library/asyncio-task.html#asyncio.to_thread) especifica que propaga el contexto actual; el momento del ejemplo se puede seguir también en el código de CPython instalado.

![Una tarea creada con A conserva A; una corrutina to_thread creada con A pero esperada después de cambiar a B comienza con B](/assets/visuals/python-contexto-tareas/captura.svg)

Estos ejemplos controlan el orden sin depender de un temporizador. No hay que extrapolar el resultado a un contexto explícito distinto ni a cualquier biblioteca que ofrezca su propio executor.

## `run_in_executor` y `to_thread` no son intercambiables sin comprobar contexto

En un `ThreadPoolExecutor` **recién creado**, el control llama primero a `loop.run_in_executor(pool, request_id.get)`: el hilo devuelve el valor por defecto `unset`, no `A`. Después copiamos el contexto y ejecutamos la misma función dentro de él:

```python
context = contextvars.copy_context()
value = await loop.run_in_executor(pool, context.run, request_id.get)
```

Ahora devuelve `A`. El [ejemplo de la PEP 567](https://peps.python.org/pep-0567/#offloading-execution-to-other-threads) muestra esta propagación explícita. El primer resultado depende de que el executor del control sea nuevo: un hilo reutilizado puede conservar su propio estado previo, por lo que tampoco conviene asumir que siempre devolverá el valor por defecto.

Una reasignación de `request_id` dentro de la función ejecutada con `to_thread` no cambia el enlace del padre en la prueba. Si necesitas devolver un dato modificado, usa un resultado explícito o un mecanismo de comunicación diseñado para ello.

## Copiar el contexto no clona sus objetos

Supongamos que una variable contiene `{'tags': []}`. La tarea hija recibe una copia del contexto, pero ambas copias pueden apuntar al **mismo diccionario**:

1. La hija añade `'child'` a la lista existente.
2. La hija asigna a su variable un diccionario nuevo con `['replacement']`.
3. El padre observa `['child']`, no `['replacement']`.

La mutación del objeto compartido es visible; la reasignación del enlace en el contexto de la hija no cambia el enlace del padre. El control es secuencial y no intenta demostrar seguridad ante accesos concurrentes. Si varios hilos mutan un objeto compartido, necesitas considerar sincronización y ciclo de vida por separado.

<iframe src="/assets/interactive/python-contexto-tareas/explorer.html" title="Comparar resultados de contexto en tareas, hilos y valores mutables" loading="lazy" width="100%" height="430" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/python-contexto-tareas/explorer.html). Muestra resultados archivados de los controles locales; no programa tareas en el navegador.

## Restaurar el valor al terminar

`ContextVar.set` devuelve un token. Un `try/finally` con `reset(token)` restaura el valor previo incluso si el bloque falla. Esto es útil para no dejar en el contexto de una tarea un identificador que ya no corresponde a su trabajo. La [documentación de `contextvars`](https://docs.python.org/3.12/library/contextvars.html) describe el token y su alcance.

La propagación de contexto tampoco cancela un hilo ni revierte sus efectos. Si la tarea deja de esperar mientras el hilo ya está trabajando, puede seguir ejecutándose: la [entrega sobre cancelación de `to_thread`](/posts/python-asyncio-cancelar-hilo-to-thread) reproduce esa frontera.

## Reproducir los controles

Desde la raíz del proyecto:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/python-contexto-tareas/context_demo.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/python-contexto-tareas -v
node --test tests/python-contexto-tareas.test.mjs
```

Las ocho pruebas comprueban captura de tareas, las dos formas de iniciar `to_thread`, un executor nuevo con y sin copia explícita, mutación y reasignación, restauración ante excepción y reasignación en un hilo. La prueba del visor compara los datos archivados con una nueva ejecución local.

No se prueban procesos separados, frameworks web, propagación distribuida entre servicios ni seguridad de objetos compartidos. El contexto es una herramienta para transportar valores dentro de sus límites, no una sustitución de un protocolo de trazas o de autorización entre procesos.
