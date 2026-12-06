---
id: P016-RESOURCES
title: 'Python, with y generadores: cómo cerrar un archivo si dejas de leer antes'
published: 2026-12-06T14:01:00Z
locale: es
translationKey: python-with-generators-close-files
slug: python-with-generadores-cerrar-archivos
draft: true
status: draft
level: intermedio
prerequisites: [P016-ITERATORS]
description: 'Aprende cuándo se cierra un archivo dentro de un generador y cómo garantizar la limpieza al abandonar el recorrido.'
author: 'Luis Ramírez Calle'
series: 'Python: fundamentos y recursos'
tags: [python, fundamentos, archivos]
---

Un generador abre un archivo y entrega sus líneas una a una. Si leemos solo la primera y guardamos el generador para más tarde, el bloque `with` puede seguir abierto: la función está suspendida en `yield`, no ha terminado todavía.

En la [entrega anterior](/posts/python-iteradores-generadores-listas-memoria) vimos el consumo diferido. Ahora seguiremos la vida del archivo para asegurarnos de que se cierra también cuando dejamos de leer antes de agotar el generador.

## With libera el recurso al salir del bloque

Para leer un archivo directamente, el patrón habitual es:

```python
with open('amounts.txt', encoding='utf-8') as file:
    for line in file:
        print(line.strip())
```

Al salir del bloque, tanto si termina normalmente como si se produce una excepción, el gestor de contexto cierra el archivo. Esto no evita que `open` pueda fallar antes de entrar al bloque ni reemplaza el tratamiento apropiado de los errores.

## Un yield puede suspender el bloque abierto

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/python-iteration/records.py) combina `with` con un generador:

```python
def iter_amounts(path):
    with open(path, encoding='utf-8') as file:
        yield from parse_amounts(file)
```

El archivo se abre cuando el generador empieza a avanzar, no al crear el objeto generador. Si se agota normalmente o una excepción sale del bloque, el archivo se cierra. Si se detiene tras una línea y el generador sigue vivo, el bloque permanece suspendido y el archivo puede seguir abierto.

```text
crear generador ──> next() abre archivo ──> yield suspende
                                              │
                 agotar, error o close() ─────┴──> salir de with y cerrar
```

No conviene depender del momento en que el recolector de basura destruya el generador para liberar un recurso que queremos cerrar de forma predecible.

## Cerrar explícitamente al terminar antes

`contextlib.closing` llama a `close()` al salir de su propio bloque. Para este generador, cerrarlo mientras está suspendido permite salir del `with` interno:

```python
from contextlib import closing
from records import iter_amounts

with closing(iter_amounts('amounts.txt')) as amounts:
    first = next(amounts, None)
    print(first)
```

Si el archivo está vacío, `next(..., None)` devuelve `None`. Si hay un error de apertura o una línea inválida, la excepción se propaga. En otros diseños puede ser más sencillo abrir el archivo en el código que consume y pasar sus líneas a `parse_amounts`; así el propietario del `with` es explícito.

## Probar el cierre y el contexto del error

Con Python 3.10 o posterior, desde el repositorio de ejemplos:

```bash
cd packages/python-iteration
python3 -m unittest -v
```

Las cuatro pruebas incluyen una lectura detenida después del primer valor y un fallo de conversión. Usan `StringIO` y sustituyen `open` para observar si el recurso se cerró; no son una prueba de permisos o del sistema de archivos real. También comprueban que `InvalidRecord` conserve la excepción original como causa.

Como ejercicio, elimina temporalmente `closing` de la primera prueba y observa el estado del archivo mientras aún conservas el generador. Después restaura el cierre. La [documentación de contextlib](https://docs.python.org/3/library/contextlib.html#contextlib.closing) describe esta utilidad y el protocolo de context managers.
