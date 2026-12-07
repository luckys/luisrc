---
id: P016-ITERATORS
title: 'Qué conserva un generador de Python cuando se detiene en yield'
published: 2026-12-06T14:00:00Z
locale: es
translationKey: python-iterators-generators-memory
slug: python-iteradores-generadores-listas-memoria
draft: true
status: draft
level: intermedio
prerequisites: []
description: 'Compara listas y generadores, comprende yield y mide una suma incremental con tracemalloc.'
author: 'Luis Ramírez Calle'
series: 'Python: fundamentos y recursos'
tags: [python, fundamentos, memoria]
---

Un proceso consume registros de un archivo y deja de leer a mitad. Aunque la función que los produce ya haya devuelto varios valores, puede seguir reteniendo variables y recursos. Para entender su memoria y su ciclo de vida hay que mirar qué ocurre cuando un generador queda suspendido.

La llamada a una función generadora crea un objeto generador. El cuerpo comienza a ejecutarse cuando se solicita el primer valor y se suspende en `yield`; las variables locales y el punto de continuación forman parte del estado necesario para reanudarlo. Esto permite consumo diferido, pero también puede prolongar la vida de los objetos a los que ese estado hace referencia.

## Seguir el estado de un generador

Python permite observar el estado mediante `inspect.getgeneratorstate`:

```python
import inspect

def values():
    value = 10
    yield value
    value += 1
    yield value

g = values()
print(inspect.getgeneratorstate(g))  # GEN_CREATED
print(next(g))                     # 10
print(inspect.getgeneratorstate(g))  # GEN_SUSPENDED
print(next(g))                     # 11
try:
    next(g)
except StopIteration:
    pass
print(inspect.getgeneratorstate(g))  # GEN_CLOSED
```

La primera llamada a `next` inicia el cuerpo; la segunda continúa después del primer `yield`, con `value` todavía disponible. Tras el segundo valor, una petición adicional llega al final y produce `StopIteration`. Un `for` realiza esa gestión automáticamente. El generador agotado no vuelve al principio; para repetir el recorrido hay que crear otro.

```text
crear → GEN_CREATED → next → ejecutar → yield → GEN_SUSPENDED
                                      ↑                   │
                                      └────── next ───────┘
                              fin o cierre → GEN_CLOSED
```

`GEN_RUNNING` representa la ejecución activa. Este diagrama describe el comportamiento visible de generadores síncronos; no pretende describir la organización interna de todos los intérpretes de Python.

## Yield produce un valor y conserva el punto de continuación

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-iteration/records.py) transforma líneas en importes enteros:

```python
def parse_amounts(lines):
    for number, line in enumerate(lines, start=1):
        try:
            amount = int(line.strip())
            if amount < 0:
                raise ValueError('importe negativo')
        except ValueError as exc:
            raise InvalidRecord(f'Importe inválido en línea {number}') from exc
        yield amount
```

Llamar a `parse_amounts(lines)` crea el generador; el cuerpo avanza cuando se solicitan valores. Cada `yield` entrega un importe y suspende la función hasta la siguiente petición. El ejemplo completo define `InvalidRecord` y sus anotaciones; la conversión acepta lo que admite `int` y rechaza importes negativos.

```text
línea 1 ── convertir ──> 10 ──> sum
línea 2 ── convertir ──> 20 ──> sum
línea 3 ── convertir ──> 30 ──> sum
```

La excepción de una línea incorrecta aparece cuando se intenta consumir esa línea, no necesariamente cuando se crea el generador. El mensaje conserva el número de línea y `raise ... from exc` mantiene la causa original para diagnosticarla.

## El consumo diferido cambia cuándo se reserva memoria

Ambas expresiones pueden producir la misma suma:

```python
sum([number for number in range(200_000)])  # crea una lista
sum(number for number in range(200_000))    # consume un generador
```

La primera es una **comprensión de lista**; la segunda es una expresión generadora. La lista es útil si necesitamos acceso por índice, varios recorridos o conservar los resultados. El generador evita crear esa lista intermedia en este caso, pero `list(generator)` volvería a acumular todos los valores.

El [script de medición](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-iteration/memory.py) inicia `tracemalloc` por separado para cada variante y suma 200 000 enteros. Una ejecución local con Python 3.12.3 en Linux produjo la misma suma, `19999900000`:

| Variante | Pico de asignaciones rastreadas |
| --- | ---: |
| Lista | 8 015 880 bytes |
| Generador | 456 bytes |

Estas cifras describen esa ejecución y ese trabajo. `tracemalloc` rastrea asignaciones de Python desde que se activa; no es una medición de RSS ni de toda la memoria nativa. El experimento tampoco compara tiempos. Consulta la [documentación de tracemalloc](https://docs.python.org/3/library/tracemalloc.html) para interpretar sus métricas.

## Cuándo merece la pena y cómo comprobarlo

Con Python 3.10 o posterior, desde el repositorio de ejemplos:

```bash
cd packages/python-iteration
python3 -m unittest -v
python3 memory.py
```

La traza de estados y la medición se comprobaron con Python 3.12.3. Las pruebas comprueban el consumo diferido y el error con su causa. Un generador conserva también las referencias necesarias para continuar: si una variable local apunta a un objeto grande, ese objeto puede permanecer accesible durante la suspensión. La memoria ahorrada depende de todo el pipeline, no solo de sustituir corchetes por paréntesis. En la [siguiente entrega](/posts/python-with-generadores-cerrar-archivos) veremos qué ocurre cuando dejamos de consumir un generador que todavía tiene un archivo abierto. La [documentación de generadores](https://docs.python.org/3/howto/functional.html#generators) amplía su funcionamiento.
