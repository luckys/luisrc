---
id: "AGENT-TOOL-CONTRACTS"
title: "Tool calling: validar una petición del modelo antes de ejecutar código"
published: "2026-11-09T11:00:00Z"
locale: "es"
translationKey: "agent-tool-calling-validate-arguments-permissions"
slug: "tool-calling-validar-argumentos-permisos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P118", "P022"]
description: "Diseña un contrato para una herramienta de lectura, valida sus argumentos y aplica permisos fuera del modelo."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "tool-calling", "validation", "security"]
---

Un asistente pide consultar la factura `F-02` y añade un campo `tenant_id` con el identificador de otra organización. La petición puede estar bien formada como JSON y, sin embargo, no estar autorizada. Si la aplicación acepta ese campo como identidad, el modelo acaba decidiendo a qué datos puede acceder.

En una integración de **tool calling**, el modelo propone una llamada y la aplicación decide si puede ejecutarla. El esquema ayuda a describir los argumentos; la identidad y los permisos deben venir de un contexto de confianza controlado por la aplicación.

En la [entrega anterior](/posts/agentes-ia-workflows-decisiones-herramientas) construimos un workflow que consulta facturas ficticias y devuelve una propuesta sin modificar datos. Ahora añadiremos un despachador que recibe llamadas simuladas, valida su forma y aplica un permiso antes de reutilizar ese workflow. No conectaremos todavía ningún proveedor de modelos.

## Del texto del usuario a una solicitud de herramienta

Supongamos que una persona pide: «Propón una revisión de la factura F-01». Una integración podría ofrecer al modelo una herramienta llamada `propose_invoice_review` con un argumento `invoice_id`.

```text
Usuario ──► Modelo ──► solicitud: nombre + argumentos
                                │
                                ▼
                  Aplicación valida forma y permisos
                       │                  │
                 rechazo controlado       ▼
                                  Workflow de lectura
                                          │
                                          ▼
                                  Resultado estructurado
                                          │
                                          ▼
                         Aplicación lo devuelve al modelo
```

Con herramientas ejecutadas por el cliente, la aplicación recibe la solicitud, ejecuta el código y devuelve el resultado. La [documentación de Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works) describe ese intercambio y distingue las herramientas que ejecuta el proveedor en sus servidores. El formato exacto de mensajes y errores depende de la API utilizada.

La llamada es una **petición**, no evidencia de que la operación haya terminado. Si el código no se ejecuta o rechaza los argumentos, la aplicación debe conservar ese resultado y evitar presentar la propuesta como realizada.

## Define los argumentos, no la identidad del usuario

El archivo [invoice-tool.schema.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/invoice-tool.schema.json) describe el objeto de argumentos:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "invoice_id": {"type": "string", "minLength": 1, "maxLength": 64}
  },
  "required": ["invoice_id"],
  "additionalProperties": false
}
```

`required` exige la propiedad. `additionalProperties: false` rechaza campos no definidos, como `tenant_id`. En JSON Schema, declarar una propiedad en `properties` no la convierte en obligatoria por sí sola; la [referencia oficial](https://json-schema.org/understanding-json-schema/reference/object) explica ambas reglas.

Este esquema no comprueba si la factura existe ni si la persona tiene permiso para verla. Tampoco restringe espacios en los extremos: el despachador del ejemplo aplica esa regla adicional. Al diseñar una integración real conviene mantener explícitas las diferencias entre lo que expresa el esquema y lo que valida la aplicación.

El identificador de organización no aparece como argumento de la herramienta. En el laboratorio lo recibe el despachador dentro de `Principal`, que representa un contexto **ya autenticado** por la aplicación. El ejemplo no implementa esa autenticación.

## Un despachador con una lista cerrada de herramientas

El archivo [tool_dispatch.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tool_dispatch.py) recibe el nombre y los argumentos de una llamada simulada. Solo permite la herramienta conocida y pasa el `tenant_id` del principal al workflow anterior:

```python
from dataclasses import dataclass
from workflow import Invoice, propose_review


@dataclass(frozen=True)
class Principal:
    tenant_id: str
    permissions: frozenset[str]


def dispatch(name: str, arguments: object, principal: Principal, invoices: tuple[Invoice, ...]) -> dict[str, str]:
    if name != 'propose_invoice_review':
        return {'status': 'unknown_tool'}
    if not isinstance(arguments, dict) or set(arguments) != {'invoice_id'}:
        return {'status': 'invalid_arguments'}
    invoice_id = arguments['invoice_id']
    if (not isinstance(invoice_id, str) or not 1 <= len(invoice_id) <= 64
            or invoice_id != invoice_id.strip()):
        return {'status': 'invalid_arguments'}
    if 'invoice:read' not in principal.permissions:
        return {'status': 'forbidden'}
    return propose_review(invoices, principal.tenant_id, invoice_id)
```

El orden permite explicar tres decisiones distintas:

1. **Nombre:** una herramienta desconocida no se busca dinámicamente ni se ejecuta.
2. **Argumentos:** el objeto debe tener exactamente `invoice_id`, con tipo y longitud esperados y sin espacios en los extremos.
3. **Permiso:** el principal necesita `invoice:read`. La búsqueda posterior utiliza la organización del principal, no un campo suministrado por el modelo.

El retorno `proposed` sigue siendo una propuesta, no una escritura. Si la factura pertenece a otra organización, el workflow devuelve `not_found`, igual que si no existiera. La respuesta no revela el dato, pero este ejemplo no demuestra que todos los canales de una aplicación real, como tiempos o logs, estén libres de filtraciones.

## Prueba una llamada aceptada y una rechazada

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), ejecuta este control con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-workflows python3 - <<'PY'
from tool_dispatch import Principal, dispatch
from workflow import Invoice

invoices = (Invoice('F-01', 'tenant-a', 'open'),)
principal = Principal('tenant-a', frozenset({'invoice:read'}))
print(dispatch('propose_invoice_review', {'invoice_id': 'F-01'}, principal, invoices))
print(dispatch('propose_invoice_review', {'invoice_id': 'F-01', 'tenant_id': 'tenant-b'}, principal, invoices))
PY
```

La primera llamada devuelve una propuesta para `F-01`. La segunda devuelve `invalid_arguments`, porque intenta introducir un campo no permitido. Aunque el nombre de la herramienta sea correcto, la aplicación no acepta el contexto de seguridad dentro de sus argumentos.

El laboratorio recibe **diccionarios de Python simulados**. No llama a un LLM, no consume mensajes reales de un proveedor y no analiza bytes JSON. El esquema se muestra para describir la interfaz, pero no se ejecuta un validador JSON Schema: las comprobaciones se implementan manualmente en `dispatch`. En producción necesitaríamos elegir un parser y un validador, tratar claves duplicadas y errores de decodificación, y comprobar que el esquema anunciado coincide con el comportamiento real.

## Ejecuta las pruebas del laboratorio

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas del despachador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_tools.py) cubren la llamada válida, otra organización, herramientas desconocidas, campos adicionales, tipos o longitudes incorrectos y ausencia de permiso. Junto con las del workflow anterior, pasaron **nueve pruebas** en la ejecución local con Python 3.12.

Estas pruebas no verifican la seguridad de una API real. No hay sesiones, red, base de datos ni sistema de permisos integrado. En una aplicación completa también habría que limitar el tamaño del mensaje, evitar registrar datos sensibles y decidir cómo representar errores sin exponer detalles internos al modelo o al usuario.

## Esquema válido no significa operación permitida

Hay al menos tres preguntas separadas para cada solicitud:

| Pregunta | Ejemplo de fallo | Quién debe comprobarla |
| --- | --- | --- |
| ¿La herramienta existe? | El modelo pide `delete_invoice`. | El despachador y su lista de herramientas habilitadas. |
| ¿Los argumentos cumplen el contrato? | Falta `invoice_id` o aparece `tenant_id`. | Parser y validación en la aplicación. |
| ¿La operación está autorizada y procede? | Falta permiso o la factura pertenece a otra organización. | Política de autorización y lógica de negocio. |

Un esquema más detallado puede reducir peticiones mal formadas. No puede saber por sí solo si el usuario actual tiene permiso ni garantizar que la información siga vigente. El resultado de una herramienta también debe tratarse como datos: si una descripción o documento contiene instrucciones, no adquiere autoridad para cambiar los permisos del sistema.

## Ejercicio: devuelve un error sin cambiar la identidad

Añade una prueba donde un principal de `tenant-a` sin `invoice:read` solicite `F-01`. Debe obtener `forbidden` y el estado de la factura debe seguir siendo `open`. Después añade una prueba con un campo extra `tenant_id` y comprueba que devuelve `invalid_arguments` aunque ese valor coincida con el principal.

Explica por qué la aplicación debería registrar la decisión de autorización y cómo evitarías incluir datos privados en ese registro. La siguiente entrega abordará el historial del bucle: cómo asociar cada solicitud de herramienta con su resultado y cuándo detener la ejecución.

## Referencias

- [Anthropic: cómo funciona tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works), consultado el 24 de noviembre de 2026.
- [JSON Schema: objetos y propiedades](https://json-schema.org/understanding-json-schema/reference/object), consultado el 24 de noviembre de 2026.
- [JSON Schema: especificación](https://json-schema.org/specification), consultado el 24 de noviembre de 2026.
