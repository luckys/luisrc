---
id: P018-CPU-EXECUTORS
title: 'Procesos o hilos para CPU en Python: el paralelismo también tiene costes'
published: 2026-12-07T20:00:00Z
locale: es
translationKey: python-cpu-process-thread-startup-cost
slug: python-procesos-hilos-cpu-coste-arranque
draft: true
status: draft
level: avanzado
prerequisites: [P018-GIL-INVARIANTS]
description: 'Compara cálculo Python secuencial, hilos y procesos, incluyendo arranque y cierre, y aprende a interpretar una medición local.'
author: 'Luis Ramírez Calle'
series: 'Python: concurrencia y decisiones de ejecución'
tags: [python, cpython, gil, multiprocessing, rendimiento]
---

Un cálculo tarda demasiado y alguien propone ejecutarlo en cuatro procesos. La idea puede ser acertada, pero hay una pregunta anterior: ¿el trabajo adicional de arrancar procesos y repartir datos compensa para esta carga?

Hemos comparado tres formas de ejecutar el mismo cálculo: secuencialmente, con cuatro hilos y con cuatro procesos. En la máquina de la prueba, los procesos fueron más lentos que la ejecución secuencial en las dos cargas elegidas cuando se incluyó su arranque. Eso no demuestra que los procesos sean una mala elección para CPU: muestra por qué hay que medir el sistema y no solo contar workers.

## Qué cambia cuando repartimos trabajo

En CPython convencional con GIL, varios hilos del mismo intérprete no ejecutan simultáneamente bytecode Python como una forma general de paralelizar un bucle Python puro. Los hilos siguen siendo útiles para espera de entrada/salida y para código nativo que libera el GIL. Las compilaciones *free-threaded* modifican esta premisa y necesitan sus propias mediciones.

Los procesos ejecutan intérpretes separados y pueden aprovechar CPU disponible en paralelo. A cambio, necesitan arrancar, recibir entradas, devolver resultados y coordinar su finalización. `ProcessPoolExecutor` exige que las funciones, argumentos y resultados sean serializables según sus reglas, y que los procesos hijos puedan importar el módulo principal.

```text
secuencial:  proceso principal → trabajo 1 → trabajo 2 → … → resultados
hilos:       proceso principal → pool de hilos → trabajos → resultados
procesos:    principal → serializar → procesos hijos → resultados → principal
```

El coste concreto depende, entre otras cosas, del método de arranque, el tamaño de los datos, el tiempo de cada trabajo, la CPU disponible y de si el pool se reutiliza. No es lo mismo crear un pool para cada petición que mantenerlo vivo y repartir muchos lotes.

## La carga de la comparación

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-cpu-executor/benchmark.py) usa esta función, definida en el nivel superior del módulo para que los procesos puedan importarla:

```python
def calculate(n: int) -> int:
    return sum((value * value) % 97 for value in range(n))
```

Cada variante calcula ocho resultados iguales, primero con 1.000 iteraciones por trabajo y después con 250.000. El temporizador empieza antes de crear el executor y termina después de cerrarlo. Para los procesos se selecciona explícitamente `spawn`; los hilos y procesos usan como máximo cuatro workers. La variante secuencial no crea un pool.

```python
import multiprocessing
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor


def run_case(mode: str, inputs: list[int], workers: int):
    start = time.perf_counter()
    if mode == 'serial':
        results = [calculate(n) for n in inputs]
    elif mode == 'threads':
        with ThreadPoolExecutor(max_workers=workers) as executor:
            results = list(executor.map(calculate, inputs))
    elif mode == 'processes':
        context = multiprocessing.get_context('spawn')
        with ProcessPoolExecutor(max_workers=workers, mp_context=context) as executor:
            results = list(executor.map(calculate, inputs))
    else:
        raise ValueError('modo desconocido')
    return time.perf_counter() - start, results
```

El segundo fragmento comparte módulo con `calculate`. Para ejecutarlo con `spawn`, el programa completo protege el punto de entrada con `if __name__ == '__main__':`; evita crear el pool al importar el módulo en un proceso hijo. La [documentación de ProcessPoolExecutor](https://docs.python.org/3/library/concurrent.futures.html#processpoolexecutor) explica estas restricciones.

## El resultado local incluye arranque y cierre

Esta ejecución utilizó CPython 3.12.3 en Linux x86-64. El proceso veía 16 CPU en su afinidad; no registramos la cuota efectiva ni aislamos otros procesos. Se tomaron tres muestras por variante, siempre en el orden secuencial, hilos y procesos. La tabla muestra la mediana de tiempo de reloj:

| Iteraciones por trabajo | Secuencial | Cuatro hilos | Cuatro procesos, `spawn` |
| --- | ---: | ---: | ---: |
| 1.000 | 0,258 ms | 2,557 ms | 54,373 ms |
| 250.000 | 57,139 ms | 182,166 ms | 91,963 ms |

Con trabajos muy pequeños, la creación y coordinación pesan mucho frente al cálculo. En el caso mayor, los procesos mejoran respecto a los hilos en esta muestra, pero siguen por detrás de la ejecución secuencial cuando incluimos su ciclo de vida completo. El orden fijo, las tres muestras y la actividad de la máquina limitan la conclusión. No podemos separar cuánto del tiempo de los procesos corresponde a arranque, planificación o cálculo con estos datos.

Los valores completos están en [`results.json`](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-cpu-executor/results.json). Para repetir la prueba desde la raíz del repositorio de ejemplos:

```bash
python3 -m unittest discover -s packages/python-cpu-executor -v
python3 packages/python-cpu-executor/benchmark.py
```

Las pruebas comprueban que las tres variantes devuelven los mismos valores y que se rechaza un modo desconocido. No imponen que una estrategia sea más rápida. Cada ejecución del benchmark imprime sus propias muestras; no modifica el resultado archivado.

## Qué tendría que cambiar para decidir en un servicio

Si el servicio ya mantiene un pool de procesos, habría que medir también lotes sucesivos con el pool caliente. Si envía objetos grandes, hay que incluir el coste real de serialización y transferencia. Si recibe muchas peticiones, importan la cola, la memoria de cada proceso, la competencia con otros servicios y la latencia de las peticiones individuales, no solo el tiempo de un lote aislado.

Antes de usar procesos, comprueba dónde se consume la CPU. Una operación invocada desde Python puede ejecutar la mayor parte del trabajo en una biblioteca nativa que libera el GIL; en ese caso, los hilos podrían comportarse de forma distinta al bucle Python de este experimento. Por ejemplo, la [documentación de `hashlib`](https://docs.python.org/3/library/hashlib.html) describe una condición concreta en la que se libera el GIL al calcular un hash. No debemos atribuir automáticamente a todo cálculo criptográfico el comportamiento de nuestro bucle.

Para una operación corta, mantener la ejecución secuencial puede ser suficiente. Para trabajo sostenido y divisible, un pool reutilizado de procesos puede compensar su coste. La elección requiere medir la carga real, verificar el resultado y registrar el entorno; la presencia de más workers no garantiza una respuesta más rápida.
