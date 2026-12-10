---
id: P017-MODULE-IDENTITY
title: 'Un archivo, dos módulos: por qué un registro de Python puede aparecer vacío'
published: 2026-12-08T00:00:00Z
locale: es
translationKey: python-main-import-module-identity
slug: python-main-import-identidad-estado-modulo
draft: true
status: draft
level: avanzado
prerequisites: []
description: 'Sigue la identidad de __main__, sys.modules y un import posterior para comprender por qué se duplica el estado de un módulo.'
author: 'Luis Ramírez Calle'
series: 'Python: módulos y decisiones de ejecución'
tags: [python, imports, arquitectura, cpython]
---

Un programa registra una función en una lista global. Más tarde, otro componente importa esa lista desde el mismo archivo y la encuentra vacía. El registro no se ha borrado: hay dos objetos de módulo, cada uno con su propia lista.

Esto puede ocurrir cuando ejecutamos un módulo como punto de entrada y después lo importamos por su nombre habitual. Para entenderlo hay que seguir los nombres que utiliza el sistema de importación, no solo el nombre del archivo en disco.

## El nombre de ejecución y el nombre de importación pueden diferir

Python mantiene `sys.modules`, un mapa de nombres de módulo a objetos de módulo. En una importación ordinaria, consulta primero ese mapa por el nombre solicitado. Cuando ejecutamos `python -m app.duplicate`, el código del módulo se utiliza para poblar el entorno superior llamado `__main__`. Su `__spec__.name` identifica el módulo buscado, `app.duplicate`, pero eso no hace que una importación posterior con ese nombre sea necesariamente el mismo objeto.

```text
python -m app.duplicate
        │
        └── ejecuta el código como __main__ → registry A

import app.duplicate
        │
        └── carga el nombre app.duplicate  → registry B
```

La [referencia del sistema de importación](https://docs.python.org/3/reference/import.html#special-considerations-for-main) distingue expresamente el módulo `__main__` del módulo importable correspondiente, incluso cuando `__spec__` contiene el nombre del módulo buscado con `-m`.

## Reproducir la duplicación

En un paquete `app` con un archivo `__init__.py`, guardamos este código como `duplicate.py`:

```python
import importlib
import json
import sys

registry = []


def main() -> None:
    registry.append('main')
    imported = importlib.import_module('app.duplicate')
    print(json.dumps({
        'main_name': __name__,
        'spec_name': __spec__.name,
        'same_module': sys.modules['__main__'] is imported,
        'main_registry': registry,
        'import_registry': imported.registry,
    }))


if __name__ == '__main__':
    main()
```

Desde el directorio que contiene `app`, ejecutamos `python3 -m app.duplicate`. Con CPython 3.12.3, el resultado fue:

```json
{"main_name":"__main__","spec_name":"app.duplicate","same_module":false,"main_registry":["main"],"import_registry":[]}
```

La lista del módulo ejecutado recibió el registro. Al importar `app.duplicate`, Python cargó ese nombre como otro objeto y el código de nivel superior creó otra lista vacía. La condición `if __name__ == '__main__'` evita que la importación posterior vuelva a llamar a `main`; no evita que se ejecute el resto del código de nivel superior del módulo importado.

El ejemplo fuerza el segundo import para hacer visible el problema. En una aplicación puede ser indirecto: un comando importa un plugin y ese plugin importa a su vez una variable o clase desde el módulo usado como punto de entrada. Las dos ejecuciones también pueden producir dos objetos de clase distintos, con consecuencias para comparaciones de identidad o `isinstance`.

## Dar al estado un único módulo propietario

Una alternativa es mantener el punto de entrada pequeño y colocar el estado compartido en otro módulo que todas las partes importen con el mismo nombre. En `app/state.py`:

```python
registry = []
```

En `app/shared.py`:

```python
import importlib
import json
from app import state


def main() -> None:
    state.registry.append('main')
    imported = importlib.import_module('app.shared')
    print(json.dumps({
        'same_registry': state.registry is imported.state.registry,
        'import_registry': imported.state.registry,
    }))


if __name__ == '__main__':
    main()
```

Al ejecutar `python3 -m app.shared`, la salida observada fue `{"same_registry":true,"import_registry":["main"]}`. El archivo de entrada sigue pudiendo cargarse como dos módulos en esta demostración, pero ambos acceden a `app.state`, importado bajo el mismo nombre en ese intérprete.

Esto no convierte la lista en un registro compartido entre procesos ni evita todos los problemas de estado global. Si necesitamos aislar pruebas, gestionar dependencias o compartir información entre servidores, conviene valorar un objeto explícito, un almacén externo u otra solución acorde con el ciclo de vida requerido. Tampoco es seguro concluir que dos rutas o nombres alternativos siempre resolverán al mismo objeto solo porque apunten al mismo archivo.

## Comprobar el comportamiento sin contaminar pruebas

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/python-module-identity) incluye ambas variantes. Desde ese directorio:

```bash
python3 -m unittest -v
python3 -m app.duplicate
python3 -m app.shared
```

Las pruebas lanzan cada comando en un proceso nuevo y comprueban las identidades y listas observadas. No prueban recarga de módulos, todos los tipos de importación ni comunicación entre procesos. Para diagnosticar un caso real, identifica el punto de entrada, compara `__name__` y `__spec__`, y revisa bajo qué nombres aparecen los módulos relevantes en `sys.modules`. La [documentación de `__main__`](https://docs.python.org/3/library/__main__.html) explica el entorno de ejecución superior.

La siguiente entrega explica [qué sucede cuando una importación falla después de producir efectos](/posts/python-importacion-fallida-efectos-secundarios).
