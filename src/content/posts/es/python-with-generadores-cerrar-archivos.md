---
id: P016-RESOURCES
title: 'Por qué break no cierra un generador de Python y qué ocurre al llamar a close'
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

## Una interrupción del bucle no finaliza necesariamente el generador

Observa la vida del recurso sin depender de un archivo real:

```python
events = []

def reader():
    try:
        events.append('abierto')
        yield 10
        yield 20
    finally:
        events.append('cerrado')

g = reader()
for value in g:
    break

print(events)  # ['abierto']
g.close()
print(events)  # ['abierto', 'cerrado']
```

El bucle abandona el recorrido tras recibir el primer valor. Como conservamos `g`, el generador sigue suspendido en el primer `yield` y el bloque `finally` aún no se ha ejecutado. Llamar a `close()` provoca que el generador retome la salida desde ese punto y ejecute la limpieza pendiente.

La diferencia importa en servicios que mantienen iteradores parcialmente consumidos: terminar el bucle y cerrar los recursos asociados son dos eventos distintos. Una ejecución concreta podría finalizar un generador cuando deje de estar referenciado, pero no es un contrato útil para decidir cuándo liberar un archivo.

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

## Qué hace close durante la suspensión

Cuando se llama a `close()` sobre un generador suspendido, Python provoca `GeneratorExit` en el punto donde quedó detenido. Esto permite ejecutar bloques `finally` y salir de gestores de contexto activos. Si el generador está suspendido en `yield from`, la operación se propaga al iterador delegado cuando este dispone de `close`, antes de continuar la salida del generador exterior. En el ejemplo, el `with` exterior termina cerrando el archivo.

No hay que capturar `GeneratorExit` para seguir produciendo valores: si el generador vuelve a emitir uno durante el cierre, Python produce `RuntimeError`. Una excepción distinta que ocurra durante la limpieza puede propagarse a quien llama a `close`. Si el generador todavía no ha empezado, su cuerpo no ha abierto el archivo y cerrarlo no ejecuta ese cuerpo.

Este análisis se refiere a generadores síncronos. Para generadores asíncronos existe `aclose()` y, cuando se necesita una limpieza determinista, `contextlib.aclosing`; hay que esperar esa limpieza en un contexto asíncrono adecuado.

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

## Un control adicional con archivos reales

Un [segundo laboratorio](/assets/laboratorios/python-generador-recurso.zip) utiliza archivos temporales de texto y conserva los objetos de archivo para observar su propiedad `closed`. En CPython 3.12.3 se comprobaron estos casos:

| Situación | Observación |
| --- | --- |
| Cerrar un generador que nunca se avanzó | No se abre ningún archivo. |
| `break` con el generador conservado | El archivo sigue abierto; `close()` lo cierra incluso si existe otra referencia al generador. |
| Agotar la lectura o lanzar `ValueError` al convertir | El archivo queda cerrado al salir del `with`. |
| `break` dentro de `closing` | Sigue abierto dentro del bloque y se cierra al salir. |

<iframe src="/assets/interactive/python-generador-recurso/explorer.html" title="Estado del archivo según cómo termina la lectura del generador" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/python-generador-recurso/explorer.html). Muestra una ejecución archivada; no abre archivos en el navegador.

La referencia adicional mantiene vivo el objeto generador, pero no impide invocar su método `close`. Esto es distinto de esperar a que el recolector lo destruya. El experimento consulta el objeto de archivo que abrió el generador; no prueba qué ocurriría con otro recurso, errores de cierre o generadores asíncronos.

Con el ZIP extraído en la raíz del blog y Python 3.10 o posterior:

```bash
python3 examples/python-generador-recurso/run.py
python3 -m unittest discover -s examples/python-generador-recurso -v
```

Las cuatro pruebas usan archivos bajo un directorio temporal que se elimina al terminar; no modifican archivos del lector.

El ejemplo con `events` se ejecutó con Python 3.12.3. Para contrastar la delegación y sus casos límite, consulta [PEP 380](https://peps.python.org/pep-0380/) y la [referencia del protocolo de generadores](https://docs.python.org/3/reference/expressions.html#generator-iterator-methods). La [documentación de contextlib](https://docs.python.org/3/library/contextlib.html#contextlib.closing) describe `closing` y `aclosing`.
