---
id: P016-ITERATORS
title: 'Iteradores y generadores en Python: procesar datos sin crear una lista completa'
published: 2026-12-06T14:00:00Z
locale: es
translationKey: python-iterators-generators-memory
slug: python-iteradores-generadores-listas-memoria
draft: true
status: draft
level: inicial
prerequisites: []
description: 'Compara listas y generadores, comprende yield y mide una suma incremental con tracemalloc.'
author: 'Luis Ramírez Calle'
series: 'Python: fundamentos y recursos'
tags: [python, fundamentos, memoria]
---

Necesitas sumar muchos importes de un archivo. Puedes convertir todas las líneas en una lista y después sumarlas, pero si solo necesitas el total quizá no haga falta conservar cada importe al mismo tiempo.

Un **generador** permite producir valores a medida que se solicitan. Esto no hace que todas las operaciones sean más rápidas o consuman menos memoria automáticamente: depende de qué haga el productor y de si el consumidor vuelve a guardar los resultados.

## Iterable, iterador y consumo

Un **iterable** puede proporcionar un iterador. El iterador entrega valores sucesivos mediante `next` y señala que se ha agotado con `StopIteration`. Un bucle `for` realiza ese proceso por nosotros.

```python
numbers = [10, 20, 30]
iterator = iter(numbers)
print(next(iterator))  # 10
print(next(iterator))  # 20
```

La lista sigue almacenando sus elementos y normalmente puedes recorrerla de nuevo creando otro iterador. Un generador, en cambio, es también un iterador: una vez agotado, hay que crear otro si queremos repetir el recorrido.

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

## Comparar una lista con una expresión generadora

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

## Ejecutar y seguir con archivos

Con Python 3.10 o posterior, desde el repositorio de ejemplos:

```bash
cd packages/python-iteration
python3 -m unittest -v
python3 memory.py
```

Las pruebas comprueban el consumo diferido y el error con su causa. En la [siguiente entrega](/posts/python-with-generadores-cerrar-archivos) veremos qué ocurre cuando dejamos de consumir un generador que todavía tiene un archivo abierto. La [documentación de generadores](https://docs.python.org/3/howto/functional.html#generators) amplía su funcionamiento.
