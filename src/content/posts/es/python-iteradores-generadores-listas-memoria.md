---
id: P016-ITERATORS
title: 'Un generador suspendido puede conservar un lote entero en memoria'
published: 2026-12-06T14:00:00Z
locale: es
translationKey: python-iterators-generators-memory
slug: python-iteradores-generadores-listas-memoria
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Sigue un objeto mediante una referencia débil mientras un generador se suspende, se cierra y deja de estar referenciado.'
author: 'Luis Ramírez Calle'
series: 'Python: fundamentos y recursos'
tags: [python, generadores, memoria]
---

Un consumidor lee el primer resultado de un generador y lo guarda para continuar más tarde. La función ya devolvió un valor, pero el lote de datos que necesitará al reanudarse sigue vivo. Si el consumidor mantiene muchos generadores suspendidos, también puede mantener muchos lotes accesibles.

La pereza evita construir necesariamente todos los resultados por adelantado. No garantiza que el estado suspendido sea pequeño. Vamos a observar la vida de un objeto sin convertir nuestra herramienta de observación en otra referencia fuerte que lo conserve.

## El estado suspendido puede necesitar una referencia

El [curso de Python](https://github.com/Learning-Hard-Yourself/learning-hard-yourself-mooc/blob/main/content/es/03.python-fundamentals/12.lazy-log-stream/01.cycle-1-iterators-and-generators.md) desarrolla el protocolo de iteración, `yield` y consumo perezoso. Aquí partimos de ese conocimiento para investigar una consecuencia sobre la vida de los objetos.

El generador del [laboratorio](https://github.com/luckys/luisrc/blob/posts-series/examples/python-generador-retencion/retention.py) crea un objeto `Batch` que contiene un `bytearray` de 1 MiB. Primero entrega una **referencia débil** al objeto y queda suspendido; la continuación todavía necesita el lote para calcular su longitud:

```python
import weakref

class Batch:
    def __init__(self, size):
        self.data = bytearray(size)

def pending_batch(size=1024 * 1024):
    batch = Batch(size)
    yield weakref.ref(batch)
    yield len(batch.data)
```

La referencia débil permite preguntar si `Batch` sigue vivo sin ser, por sí sola, una referencia que lo mantenga vivo. Mientras el generador está suspendido, la primera comprobación devuelve que sí; al reanudarlo, el segundo `next` obtiene `1048576`. La [referencia del lenguaje](https://docs.python.org/3.12/reference/expressions.html#yield-expressions) explica que la suspensión conserva el estado local necesario para continuar.

![Un generador suspendido y, opcionalmente, otra referencia fuerte apuntan a un lote; una referencia débil permite observarlo](/assets/visuals/python-generador-retencion/referencias.svg)

## Cerrar el generador y soltarlo son observaciones distintas

El control llama a `close()`, pide una recolección con `gc.collect()` y observa de nuevo la referencia débil. Después elimina la referencia al propio generador y vuelve a comprobar. La captura se ejecutó en **CPython 3.12.3**:

| Momento | Estado del generador | ¿El lote sigue vivo? |
| --- | --- | --- |
| Suspendido tras el primer `yield` | `GEN_SUSPENDED` | Sí |
| Después de `close()`, conservando el generador | `GEN_CLOSED` | Sí |
| Después de soltar el generador | No se conserva | No |

Este resultado concreto impide sacar una conclusión intuitiva pero falsa para esta ejecución: **ver `GEN_CLOSED` no demuestra que todos los objetos que estuvieron en su estado ya se hayan liberado**. En la misma captura, `generator.gi_frame` es `None` y `gc.get_referents(generator)` todavía reporta el objeto `Batch`. La función del módulo `gc` muestra referencias expuestas por el mecanismo de recorrido del recolector; no es una herramienta universal que enumere toda referencia de cualquier extensión.

Existe un [informe en CPython sobre retención tras `generator.close()`](https://github.com/python/cpython/issues/118272) que reproduce un problema relacionado en Python 3.12.3. No hemos verificado aquí qué versiones posteriores incorporan cada corrección ni afirmamos que todos los intérpretes o generadores muestren este resultado. Comprueba la versión y reproduce el caso de tu aplicación antes de atribuir una retención a la misma causa.

## Otra referencia puede mantener vivo el lote

La segunda variante guarda una referencia fuerte adicional al lote antes de cerrar el generador. En la captura, soltar el generador ya no basta: el lote sigue vivo hasta soltar también esa otra referencia. La prueba muestra que puede haber más de una ruta hacia el objeto; no demuestra que una aplicación real tenga esa ruta concreta.

<iframe src="/assets/interactive/python-generador-retencion/explorer.html" title="Observar la vida del lote con y sin una referencia externa" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/python-generador-retencion/explorer.html). Muestra las dos capturas de CPython 3.12.3; no ejecuta Python en el navegador.

Una referencia débil no es una medida de memoria residente. Que deje de devolver el objeto indica que ese objeto ya no está vivo en el control; no garantiza que el proceso devuelva inmediatamente sus páginas al sistema operativo. A la inversa, conservar una referencia fuerte temporal al resultado de `observe()` durante una investigación puede alterar lo que intentas medir. La [documentación de `weakref`](https://docs.python.org/3.12/library/weakref.html) describe su semántica y sus límites.

## Recursos abiertos y memoria no son la misma pregunta

`close()` permite ejecutar la limpieza pendiente de un generador, incluidos los bloques `finally` y `with` activos cuando la ejecución sale de ellos. El comportamiento de retención observado arriba no demuestra que un `with` haya dejado de cerrar su archivo. La [siguiente entrega](/posts/python-with-generadores-cerrar-archivos) comprueba por separado cuándo se cierra ese recurso tras una interrupción temprana.

Para un pipeline real, identifica quién conserva el generador, qué datos necesita su continuación y qué otras estructuras apuntan al mismo lote. Un generador puede ser adecuado si su propietario y su vida útil están claros; convertirlo en lista para investigar o conservar sus resultados puede cambiar el perfil de memoria por completo. Si comparas memoria, especifica si observas objetos vivos, asignaciones rastreadas o RSS: no son medidas intercambiables.

## Reproducir el experimento

Desde la raíz del proyecto:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/python-generador-retencion/retention.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/python-generador-retencion -v
node --test tests/python-generador-retencion.test.mjs
```

Las pruebas comprueban que el lote necesario sigue vivo durante la suspensión, que agotar el generador permite completar el recorrido, y que una segunda referencia conserva el objeto aun después de soltar el generador. El visor compara la captura completa con una nueva ejecución **cuando coinciden implementación y versión**; otras versiones pueden mostrar un resultado distinto después de `close()`.

La práctica usa un único objeto y no mide tiempos, consumo total de un proceso ni rendimiento de un pipeline real. `gc.collect()` se emplea para reducir incertidumbre en la observación, no como recomendación de llamarlo en cada petición.
