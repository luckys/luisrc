---
id: P018-GIL-INVARIANTS
title: 'El GIL no protege tu contador: una actualización perdida entre hilos de Python'
published: 2026-12-07T19:00:00Z
locale: es
translationKey: python-gil-lost-update-thread-lock
slug: python-gil-actualizaciones-perdidas-lock
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Reproduce una actualización perdida en dos hilos y separa las garantías del GIL de las invariantes que debe proteger tu aplicación.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, cpython, gil, threading, concurrencia]
---

Dos hilos reciben la tarea de aumentar un contador que empieza en cero. Cada uno suma uno, pero el resultado final es uno. El intérprete no se ha roto: ambas tareas han tomado decisiones a partir de la misma lectura antigua.

La confusión suele empezar con una verdad parcial. En una configuración habitual de **CPython con GIL**, los hilos comparten un bloqueo que restringe qué hilo ejecuta código Python a la vez dentro del intérprete. Ese mecanismo no convierte automáticamente una secuencia de lectura, cálculo y escritura en una única operación de negocio.

## El orden de las lecturas explica el resultado

Imagina esta intercalación:

```text
                  contador = 0
hilo A: lee 0 ────────────────── calcula 1 ── escribe 1
hilo B:          lee 0 ── calcula 1 ───────────────── escribe 1
                  resultado final: 1
```

No hace falta que los dos hilos ejecuten instrucciones Python exactamente en el mismo instante. Basta con que ambos lean antes de que cualquiera de las escrituras haga visible el valor actualizado. El mismo patrón puede aparecer cuando una operación incluye una espera de entrada/salida o llamadas que permiten que otro hilo avance.

Un contador es deliberadamente sencillo. En un programa real, la secuencia podría ser «leer disponibilidad, comprobar que queda una unidad y reservarla». La invariante que queremos proteger es la operación completa, no solo el acceso aislado a una de sus variables.

## Forzar la intercalación sin confiar en la suerte

El siguiente ejemplo utiliza una barrera para garantizar que ambos hilos hayan leído antes de que ninguno escriba. La segunda variante coloca la barrera **antes** del lock y protege toda la lectura y escritura:

```python
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Lock


def run_pair(action) -> None:
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(action) for _ in range(2)]
        for future in futures:
            future.result(timeout=3)


def lost_update() -> int:
    state = {'count': 0}
    both_read = Barrier(2, timeout=2)

    def increment() -> None:
        previous = state['count']
        both_read.wait()
        state['count'] = previous + 1

    run_pair(increment)
    return state['count']


def synchronized_update() -> int:
    state = {'count': 0}
    ready = Barrier(2, timeout=2)
    lock = Lock()

    def increment() -> None:
        ready.wait()
        with lock:
            previous = state['count']
            state['count'] = previous + 1

    run_pair(increment)
    return state['count']


if __name__ == '__main__':
    print('sin lock:', lost_update())
    print('con lock:', synchronized_update())
```

Con CPython 3.12.3, el resultado fue:

```text
sin lock: 1
con lock: 2
```

La primera barrera construye expresamente el orden que queremos estudiar. No demuestra que una expresión concreta como `counter += 1` vaya a fallar en cada ejecución ni en todas las versiones. Lo que sí demuestra es que el GIL no impide que una **operación compuesta** pierda una actualización cuando los hilos se intercalan entre sus pasos.

En la segunda variante, solo un hilo a la vez entra en el bloque protegido. El otro lee el valor una vez que el primero ha terminado su lectura y escritura. La barrera no puede colocarse dentro de ese mismo lock: el primer hilo esperaría al segundo mientras le impide entrar, produciendo un interbloqueo hasta el timeout.

## Qué protege realmente el lock

El `Lock` funciona si todas las rutas que modifican el contador compartido respetan **el mismo lock**. Proteger solo la escritura no basta si dos hilos pueden leer el valor anterior antes de adquirirlo. Tampoco basta que cada hilo use un lock diferente.

La solución protege memoria compartida **dentro de este proceso**. No coordina dos procesos Python ni dos servidores. Si el contador vive en PostgreSQL, por ejemplo, hay que considerar las garantías y operaciones de la base de datos, no confiar en un lock local que los demás procesos no conocen.

Mantén la sección crítica lo más concreta que permita preservar la invariante. Retenerla durante una llamada de red lenta puede hacer que otros hilos esperen y aumentar la latencia. Si la operación necesita coordinar recursos externos, hay que diseñar la recuperación ante fallos: un lock en memoria no revierte un efecto que ya ocurrió fuera del proceso.

## El GIL y las compilaciones free-threaded

En CPython con GIL, el intérprete coordina el acceso de los hilos mediante ese bloqueo, pero los hilos pueden intercalarse y CPython libera el GIL alrededor de ciertas operaciones bloqueantes. Algunas extensiones nativas también pueden liberarlo. Los detalles de implementación no deben utilizarse como sustituto de un protocolo de sincronización de la aplicación.

Desde Python 3.13 existen compilaciones de CPython que permiten ejecutar con el GIL desactivado; la disponibilidad y el estado efectivo dependen de la compilación, la configuración y las extensiones cargadas. En ese modo pueden ejecutarse hilos Python en paralelo. Que ciertos tipos incorporen protección interna no convierte varias operaciones independientes en una transacción de negocio. La [guía de free threading](https://docs.python.org/3/howto/free-threading-python.html) recomienda usar primitivas de sincronización apropiadas en lugar de depender de detalles internos.

No todos los intérpretes de Python comparten las mismas decisiones de implementación. Antes de razonar sobre paralelismo o medir rendimiento, identifica el intérprete, la versión y la configuración que realmente ejecutan el servicio.

## Ejecutar y comprobar los límites

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/python-gil-invariants) contiene el código y dos pruebas. Desde su raíz:

```bash
python3 -m unittest discover -s packages/python-gil-invariants -v
python3 packages/python-gil-invariants/invariants.py
```

Las pruebas repiten cada intercalación controlada diez veces y comprueban `1` y `2`. Los límites de espera de la barrera ayudan a detectar que un hilo no llega a ella; no miden rendimiento ni garantizan que cualquier diseño con locks esté libre de interbloqueos. La [documentación de `threading`](https://docs.python.org/3/library/threading.html#lock-objects) describe el comportamiento de estas primitivas.

La siguiente entrega compara [cálculo secuencial, hilos y procesos](/posts/python-procesos-hilos-cpu-coste-arranque).
