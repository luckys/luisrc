---
id: P017-FAILED-IMPORT
title: 'Una importación fallida en Python no deshace lo que ya ha hecho'
published: 2026-12-10T00:00:00Z
locale: es
translationKey: python-failed-import-side-effects
slug: python-importacion-fallida-efectos-secundarios
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Un experimento con sys.modules muestra por qué reintentar una importación puede repetir efectos secundarios que sobrevivieron al primer fallo.'
author: 'Luis Ramírez Calle'
series: 'Python: módulos y decisiones de ejecución'
tags: [python, imports, arquitectura, cpython]
---

Un servicio carga un plugin al arrancar. Durante la importación, el plugin se registra y después falla al leer su configuración. Alguien captura el error e intenta cargarlo de nuevo. Esta vez aparecen dos registros para el mismo plugin.

La sorpresa está en asumir que una importación funciona como una transacción: si algo falla, todo vuelve al estado anterior. **Python no ofrece esa garantía**. Puede retirar de `sys.modules` el módulo que no terminó de cargarse, pero eso no revierte automáticamente lo que su código ya haya hecho en otros lugares.

En el [artículo anterior](/posts/python-main-import-identidad-estado-modulo) vimos cómo un mismo archivo puede dar lugar a dos objetos de módulo. Ahora seguiremos un problema distinto: qué permanece después de que una importación falle y qué sucede al reintentarla.

## Qué ocurre mientras se importa un módulo

En una importación habitual e inmediata, Python busca el nombre solicitado. Si aún no está cargado, crea un objeto de módulo y lo introduce en `sys.modules` **antes de ejecutar su código**. Esto permite que otras importaciones encuentren el módulo mientras se está inicializando, aunque todavía no estén definidos todos sus atributos.

Si la ejecución termina correctamente, el módulo queda disponible para importaciones posteriores. Si falla, el mecanismo de importación retira la entrada del módulo que falló. Los módulos que se cargaron correctamente como consecuencia de ese intento permanecen en la caché. La [referencia del sistema de importación](https://docs.python.org/3/reference/import.html#loading) describe estos pasos y la limpieza tras un error.

Esa limpieza tiene un alcance concreto: retirar una entrada del mapa no equivale a deshacer cambios en una lista de otro módulo, borrar un archivo creado o cancelar una petición enviada a un servicio externo.

![Dos intentos de importación fallida que acumulan eventos en un registro compartido](/images/posts/python-fallo-importacion/flujo.svg)

## Un experimento pequeño

Crearemos un paquete llamado `experiment`. Su registro vive en `registry.py`:

```python
# experiment/registry.py
events = []
```

El módulo que queremos cargar modifica ese registro y falla inmediatamente después:

```python
# experiment/failing.py
from experiment import registry

registry.events.append('started')
raise RuntimeError('initialization failed')
```

Finalmente intentamos importar el módulo dos veces en el **mismo proceso** y examinamos el estado después de cada fallo:

```python
# experiment/run.py
import importlib
import json
import sys

snapshots = []
for attempt in (1, 2):
    try:
        importlib.import_module('experiment.failing')
    except RuntimeError as error:
        if str(error) != 'initialization failed':
            raise
        from experiment import registry
        snapshots.append({
            'attempt': attempt,
            'failing_cached': 'experiment.failing' in sys.modules,
            'registry_cached': 'experiment.registry' in sys.modules,
            'events': list(registry.events),
        })

print(json.dumps(snapshots))
```

Incluye también un `experiment/__init__.py` vacío. Ejecuta `python3 -m experiment.run` desde el directorio que contiene el paquete. Con **CPython 3.12.3** obtuvimos, presentada aquí con formato para facilitar la lectura:

```json
[
  {"attempt": 1, "failing_cached": false, "registry_cached": true, "events": ["started"]},
  {"attempt": 2, "failing_cached": false, "registry_cached": true, "events": ["started", "started"]}
]
```

La copia `list(registry.events)` guarda una instantánea en cada intento. Sin ella, ambas entradas de `snapshots` apuntarían a la misma lista mutable y no mostrarían claramente su evolución.

## Seguir el estado, paso a paso

1. El primer intento crea `experiment.failing` y comienza a ejecutar su código. Para importar `registry`, Python carga `experiment.registry`, cuya inicialización termina correctamente.
2. `failing` añade `started` a la lista de `registry` y lanza una excepción. La importación de `failing` falla y su entrada se elimina de `sys.modules`; `registry` permanece cargado y conserva su lista.
3. En el segundo intento ya no hay una entrada para `experiment.failing`, así que su código se ejecuta otra vez. La importación de `registry` encuentra el módulo que ya estaba cargado y utiliza la misma lista.
4. Se añade otro elemento y se vuelve a lanzar la excepción. El módulo fallido vuelve a retirarse, pero los dos elementos permanecen en el registro mientras ese proceso mantenga el objeto accesible.

La excepción es deliberada y la comprobamos antes de continuar para que el experimento no oculte otros errores `RuntimeError`. En una aplicación real conviene capturar una excepción específica y registrar suficiente contexto para diagnosticar el fallo. Reintentar una importación sin conocer sus efectos puede dejar la aplicación en un estado más difícil de entender.

## Diseñar una inicialización más predecible

La importación ejecuta código de nivel superior, por lo que es útil reservar ahí las definiciones y constantes sencillas, y mover el trabajo con efectos a una función de inicialización explícita:

```python
# plugin.py
def build_plugin(config):
    # Validar y preparar antes de modificar el registro compartido.
    return Plugin(config)


def register_plugin(registry, config):
    plugin = build_plugin(config)
    registry.add(plugin)
    return plugin
```

Aquí `Plugin` y `registry.add` representan componentes de la aplicación. La separación permite importar el módulo sin ejecutar el registro y probar la construcción por separado. También hace visible el punto donde comienza la modificación compartida. **No convierte el registro en una operación atómica**: si `add` puede fallar después de modificar el estado, o si intervienen procesos distintos, harán falta garantías adicionales en el propio registro o en el almacenamiento utilizado.

Cuando un reintento sea necesario, decide qué significa repetir la operación: ¿se puede comprobar que el plugin ya existe?, ¿la operación es idempotente?, ¿pueden quedar recursos abiertos si falla a mitad? Para un efecto remoto, una respuesta perdida no demuestra que la operación no se haya realizado. Esas preguntas se resuelven en la frontera donde ocurre el efecto, no eliminando nombres de `sys.modules`.

## Un control local de inicialización y reintentos

El [segundo laboratorio](/assets/laboratorios/python-registro-explicito.zip) convierte esa idea en un caso ejecutable con un diccionario de registros en memoria y un `Plugin` sin efectos externos. En CPython 3.12.3, las pruebas comprueban tres decisiones:

| Operación secuencial | Resultado observado |
| --- | --- |
| Configuración inválida antes de registrar | Error y cero entradas nuevas. |
| Repetir clave y configuración idénticas | Se devuelve la entrada existente; sigue habiendo una. |
| Repetir clave con otra configuración | Se rechaza el conflicto y se conserva la entrada anterior. |

<iframe src="/assets/interactive/python-registro-explicito/explorer.html" title="Resultados de registro explícito e intentos repetidos" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/python-registro-explicito/explorer.html). Muestra resultados archivados de las pruebas, sin ejecutar plugins del usuario.

La clave identifica una configuración concreta en **este proceso**. El código consulta y después modifica un diccionario sin sincronización; no promete exclusión mutua entre hilos ni coordinación entre procesos. Tampoco impide que otro código modifique directamente el diccionario. La construcción del `Plugin` es deliberadamente pura: si construirlo o registrarlo abre archivos, envía mensajes o escribe fuera del proceso, validar primero no revierte esos efectos. Hay que diseñar la idempotencia y la recuperación en cada frontera donde se produzcan.

Con el ZIP extraído en la raíz del blog y Python 3.10 o posterior:

```bash
python3 examples/python-registro-explicito/run.py
python3 -m unittest discover -s examples/python-registro-explicito -v
```

Las cuatro pruebas cubren entradas inválidas, repetición y conflicto para este registro local; no prueban concurrencia, persistencia ni fallos remotos. La prueba original de importación fallida también se repitió con Python 3.12.3 y pasó.

## Cómo investigar un caso real

Empieza por la primera excepción y sigue las importaciones que la preceden. Comprueba qué código se ejecuta al nivel superior de cada módulo y dónde escribe: otros objetos en memoria, archivos, conexiones o servicios. Una ejecución en un proceso nuevo ayuda a distinguir el estado residual de ese intérprete de los efectos que sobreviven fuera de él.

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/python-failed-import) incluye el ejemplo y una prueba que ejecuta el experimento en un proceso independiente:

```bash
python3 -m unittest -v
python3 -m experiment.run
```

El experimento utiliza importaciones inmediatas, un solo proceso y una lista en memoria. No demuestra qué ocurre con importaciones concurrentes ni con recursos externos. Para comprender las decisiones de diseño y otras formas de cargar módulos, consulta también la [guía de `importlib`](https://docs.python.org/3/library/importlib.html).
