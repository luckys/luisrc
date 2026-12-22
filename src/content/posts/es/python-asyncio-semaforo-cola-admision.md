---
id: P018-ADMISSION
title: 'Un semáforo limita el trabajo activo, pero no cuántas tareas crea asyncio'
published: 2026-12-07T18:00:00Z
locale: es
translationKey: python-asyncio-semaphore-queue-admission
slug: python-asyncio-semaforo-cola-admision
draft: true
status: draft
level: avanzado
prerequisites: [P018-AWAIT-SCHEDULING]
description: 'Compara tareas creadas con un semáforo y un productor con cola acotada para decidir dónde aplicar backpressure.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, asyncio, concurrencia, backpressure]
---

Una aplicación necesita procesar mil elementos y limita a cuatro las operaciones simultáneas. Aun así, crea mil tareas y las conserva mientras esperan. El límite funciona para proteger el recurso compartido, pero por sí solo no controla cuánto trabajo se ha admitido en la aplicación.

La diferencia importa cuando el número de elementos crece, la fuente produce más rápido de lo que se procesa o cada tarea conserva datos grandes. Un semáforo y una cola acotada responden a preguntas distintas; vamos a observar qué controla cada uno antes de decidir cuál necesitamos.

## Limitar operaciones activas no limita tareas pendientes

Este fragmento crea una tarea por elemento y usa un semáforo para entrar en `process`:

```python
import asyncio

async def process_with_limit(item, semaphore):
    async with semaphore:
        return await process(item)

semaphore = asyncio.Semaphore(4)
tasks = [asyncio.create_task(process_with_limit(item, semaphore))
         for item in items]
results = await asyncio.gather(*tasks)
```

El fragmento pertenece al interior de una corrutina que proporciona `items` y `process`. El semáforo permite que como máximo cuatro tareas entren simultáneamente en el bloque protegido. Las demás ya existen y esperan un permiso; cada una puede conservar referencias a sus argumentos y a su estado. `gather` también espera los resultados de todas ellas. El límite de cuatro no implica que solo se hayan creado cuatro tareas ni garantiza un límite de memoria.

```text
1 000 elementos → 1 000 tareas → semáforo (4 permisos) → operación
                   pendientes       4 activas
```

Esto puede ser una solución adecuada si el lote es pequeño y está acotado, y queremos recoger todos los resultados. El riesgo aparece al aumentar el volumen sin considerar el coste de las tareas pendientes y de los datos que mantienen accesibles.

## Una cola acotada también frena al productor

Con un número fijo de consumidores y `asyncio.Queue(maxsize=8)`, el productor espera cuando hay ocho elementos en la cola y aún no se ha liberado espacio:

```python
import asyncio

async def producer(items, queue, worker_count):
    for item in items:
        await queue.put(item)
    for _ in range(worker_count):
        await queue.put(None)  # señal de fin para cada consumidor

async def worker(queue, process):
    while True:
        item = await queue.get()
        if item is None:
            return
        await process(item)
```

Este es el núcleo del ejemplo, no un pipeline completo de producción. Supone que `None` no es un dato válido y que alguien crea, espera y supervisa el productor y los consumidores. Si se usa `queue.join()`, también hay que emparejar cada `get()` con `task_done()`; el fragmento no utiliza `join()`.

```text
fuente perezosa → productor → cola: máximo 8 → 4 consumidores → operación
                       ↑              │
                       └── espera si está llena
```

La contrapresión llega al productor porque este espera el `put()` antes de obtener e insertar el siguiente elemento. Si, en cambio, crea una tarea independiente para cada `put()`, esas tareas pueden acumularse fuera de la cola y el límite deja de controlar toda la admisión. La [referencia de `asyncio.Queue`](https://docs.python.org/3/library/asyncio-queue.html#asyncio.Queue) especifica que `maxsize` positivo limita el número de elementos en cola; el valor predeterminado `0` no la acota.

## Contar lo que permanece pendiente

En el [experimento completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/python-asyncio-admission), ambas variantes procesan 1 000 enteros con cuatro operaciones activas como máximo. Un evento mantiene detenidos los consumidores mientras tomamos una instantánea; después los liberamos y comprobamos que todos los elementos terminan.

| Instantánea | Semáforo | Cola acotada |
| --- | ---: | ---: |
| Tareas creadas para el trabajo | 1 000 | 5: un productor y cuatro consumidores |
| Operaciones activas detenidas | 4 | 4 |
| Elementos dentro de la cola | No hay cola explícita | 8 |
| Productor esperando espacio | No hay productor separado | Sí |
| Elementos completados tras liberar | 1 000 | 1 000 |

Estas cifras se obtuvieron con CPython 3.12.3 y describen **las tareas creadas por el experimento**, no todas las tareas internas del event loop. La fuente es un `range` y los elementos son enteros. No hemos medido bytes, tiempo ni throughput, así que la tabla no demuestra cuánto ahorraría una aplicación concreta.

Para reproducir el resultado desde la raíz del repositorio:

```bash
python3 -m unittest discover -s packages/python-asyncio-admission -v
python3 packages/python-asyncio-admission/admission.py
```

Las pruebas comprueban los conteos de una configuración más pequeña, la finalización de todos los elementos y el rechazo de una capacidad no positiva. Los límites de espera de la instrumentación evitan que una regresión deje colgada la prueba; no son límites de servicio.

## Explorar otras cantidades

El siguiente visor calcula una instantánea conceptual con los mismos supuestos: una fuente perezosa, consumidores detenidos y un productor que intenta llenar la cola. Cambia el número de elementos, los consumidores y la capacidad para ver dónde queda el trabajo. La fila del productor cuenta el elemento que intenta insertar cuando la cola ya está llena.

<iframe src="/assets/interactive/python-admission/explorer.html" title="Comparación interactiva de admisión con semáforo y cola acotada" loading="lazy" width="100%" height="900" style="border:1px solid #475569;border-radius:12px;max-width:100%"></iframe>

[Abrir el visor en una pestaña](/assets/interactive/python-admission/explorer.html). No ejecuta Python, no predice memoria ni latencia y no representa tareas internas o señales de cierre. Los valores modificados son cálculos hipotéticos, no resultados del experimento.

## Qué queda fuera del límite de la cola

Ocho elementos en cola no significan ocho elementos en toda la aplicación. En la instantánea hay además cuatro en manos de consumidores y el productor conserva el elemento que intenta insertar. También podrían existir datos en buffers de red, en una lista construida previamente o en resultados acumulados. Una cola limita **sus propias entradas**, no el tamaño en bytes de cada una ni la memoria de las demás etapas.

La cola tampoco resuelve por sí sola el fallo de un consumidor, la cancelación, el orden de los resultados o el cierre. En producción hay que supervisar las tareas, decidir si los elementos fallidos se reintentan y definir qué hacer con lo pendiente al detener el servicio. Si la fuente no puede reducir su velocidad, habrá que decidir dónde rechazar, persistir o descartar trabajo.

## Si falla un consumidor, ¿quién detiene al productor?

Una cola acotada protege su capacidad, pero puede dejar a un productor esperando si el único consumidor falla cuando la cola está llena. El [control adicional](/assets/laboratorios/python-cola-fallo.zip) fuerza ese orden con eventos: un consumidor toma el elemento 0; el productor llena la cola de capacidad uno con el 1 e intenta insertar el 2; entonces el consumidor lanza una excepción.

| Supervisión del ejemplo | Productor al observar el fallo | Elementos que quedan en cola |
| --- | --- | ---: |
| `gather` con sus valores por defecto | Sigue pendiente hasta que el experimento lo cancela explícitamente | 1 |
| `TaskGroup` | Se cancela y termina antes de salir del grupo | 1 |

<iframe src="/assets/interactive/python-cola-fallo/explorer.html" title="Fallo de consumidor y productor bloqueado con gather o TaskGroup" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/python-cola-fallo/explorer.html). Muestra una ejecución archivada con CPython 3.12.3, no ejecuta tareas en el navegador.

Con `gather`, cuando una tarea lanza una excepción, se propaga al llamador y las demás no se cancelan automáticamente por ese fallo. El experimento cancela y espera al productor en `finally` para no dejarlo pendiente. Un `TaskGroup` solicita la cancelación de sus tareas restantes ante una excepción distinta de `CancelledError` y espera a que terminen antes de propagar el grupo de errores. La [documentación de tareas](https://docs.python.org/3.12/library/asyncio-task.html#task-groups) especifica estas diferencias.

Ninguna de las dos variantes procesa o recupera automáticamente el elemento que queda en la cola. Tampoco resuelve un efecto externo ya realizado o una función que ignore la cancelación. Este control no utiliza `queue.join()` ni pretende demostrar entrega durable: una aplicación debe decidir cómo registrar, reintentar o descartar trabajo y cómo cerrar sus recursos. La [entrega sobre cancelación y hilos](/posts/python-asyncio-cancelar-hilo-to-thread) explica por qué cancelar la espera tampoco detiene necesariamente una función que ya corre en otro hilo.

Con Python 3.11 o posterior y el ZIP extraído en la raíz del blog:

```bash
python3 examples/python-cola-fallo/run.py
python3 -m unittest discover -s examples/python-cola-fallo -v
```

La prueba usa un límite de espera para detectar bloqueos del propio laboratorio. No mide latencia, ni compara rendimiento de `gather` y `TaskGroup`.

Usa un semáforo cuando quieras limitar una operación compartida y la cantidad de tareas esté controlada por otro medio. Añade admisión acotada cuando también necesites contener el trabajo pendiente. Pueden usarse juntos si los consumidores hacen varias operaciones con límites distintos, pero cada límite debe proteger un recurso concreto.

La serie continúa con [el GIL y las actualizaciones perdidas entre hilos](/posts/python-gil-actualizaciones-perdidas-lock).
