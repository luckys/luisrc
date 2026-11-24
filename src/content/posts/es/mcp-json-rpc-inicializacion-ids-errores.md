---
id: "MCP-LIFECYCLE"
title: "Qué ocurre al conectar con MCP: inicialización, JSON-RPC e identificadores"
published: "2026-11-10T11:00:00Z"
locale: "es"
translationKey: "mcp-json-rpc-initialization-ids-errors"
slug: "mcp-json-rpc-inicializacion-ids-errores"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P119"]
description: "Sigue una traza real de inicialización y descubrimiento por stdio y aprende a relacionar solicitudes, respuestas, notificaciones y errores."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "json-rpc", "protocols", "stdio"]
---

Un cliente envía `tools/list` y recibe una respuesta con `id: 2`. Ese identificador no es el nombre de la herramienta ni el de la sesión: sirve para saber a qué solicitud corresponde la respuesta. Sin esa relación, un cliente con varias operaciones pendientes podría entregar el resultado al código equivocado.

En la [primera entrega de MCP](/posts/mcp-host-cliente-servidor-descubrimiento-stdio) conectamos un cliente y un servidor de facturas ficticias usando el SDK. Ahora seguiremos una traza real de los mensajes intercambiados por `stdio`: inicialización, notificación, descubrimiento y un error controlado.

El ejemplo usa la línea de especificación **2025-11-25** y el servidor del laboratorio anterior. La sonda que veremos es deliberadamente secuencial: ayuda a estudiar los mensajes, pero no sustituye un cliente MCP general.

## Tres tipos de mensajes con responsabilidades distintas

MCP usa mensajes **JSON-RPC 2.0**. Para esta entrega basta distinguir:

| Tipo | Campos característicos | ¿Espera respuesta? |
| --- | --- | --- |
| Solicitud | `jsonrpc`, `id`, `method` y, según el método, `params`. | Sí: una respuesta con el mismo `id`. |
| Respuesta | `jsonrpc`, `id` y `result` o `error`. | Es la respuesta a una solicitud. |
| Notificación | `jsonrpc`, `method` y, opcionalmente, `params`; sin `id`. | No debe recibir respuesta. |

En la [especificación base de MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/index), los ID de solicitud son cadenas o enteros, no `null`, y el solicitante no debe reutilizarlos dentro de la misma sesión. Las solicitudes pueden circular en ambos sentidos; en nuestro ejemplo solo enviamos solicitudes desde el cliente al servidor.

JSON-RPC define la forma de los mensajes. MCP añade métodos, ciclo de vida y capacidades. `"jsonrpc":"2.0"` indica la versión de JSON-RPC; `"protocolVersion":"2025-11-25"` identifica la versión MCP negociada. Son conceptos distintos.

## Inicializar antes de descubrir herramientas

La [fase de inicialización](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) es la primera interacción del ciclo de vida MCP 2025-11-25. El cliente propone una versión, anuncia capacidades e identifica su implementación. El servidor responde con su versión y capacidades; después el cliente envía `notifications/initialized`.

```text
Cliente                                   Servidor
   │                                          │
   ├── initialize, id 1 ─────────────────────►│
   │◄──────────────── resultado, id 1 ─────────┤
   ├── notifications/initialized ───────────►│  sin respuesta
   ├── tools/list, id 2 ─────────────────────►│
   │◄──────────────── resultado, id 2 ─────────┤
   ├── lab/unknown, id 3 ────────────────────►│
   │◄──────────────── error, id 3 ─────────────┤
```

Si el servidor responde con otra versión, un cliente real debe comprobar si la soporta y seguir las reglas de negociación del protocolo. La sonda del laboratorio solo comprueba el intercambio esperado con nuestro servidor local: no implementa todos los casos de compatibilidad.

## Leer una traza real de `initialize`

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), ejecuta:

```bash
node packages/mcp-foundations/trace.mjs
```

La sonda inicia el servidor del artículo anterior y envía esta solicitud, que también aparece en la salida formateada:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {},
    "clientInfo": {"name": "trace-client", "version": "1.0.0"}
  }
}
```

En la ejecución local, el servidor respondió con `id: 1`, versión `2025-11-25`, su información de implementación y capacidades para `tools` y `resources`. Esas capacidades describen lo que anuncia esa instancia; no son una autorización de acceso a datos reales.

Después la sonda envía esta notificación:

```json
{"jsonrpc":"2.0","method":"notifications/initialized"}
```

No tiene `id` y no espera respuesta. La siguiente solicitud, `tools/list`, usa `id: 2`; la respuesta observada contiene ese mismo identificador y describe la herramienta `get_invoice` con su esquema de entrada.

Los bloques anteriores están formateados para leerlos. En el transporte `stdio` de esta versión, cada mensaje se envía como una línea JSON; el formato con saltos de línea que imprime la sonda es una presentación de la traza, no el formato literal que escribió en el canal.

## Correlacionar una respuesta de error

La sonda también envía una solicitud de prueba a un método que nuestro servidor no conoce:

```json
{"jsonrpc":"2.0","id":3,"method":"lab/unknown"}
```

El servidor respondió:

```json
{"jsonrpc":"2.0","id":3,"error":{"code":-32601,"message":"Method not found"}}
```

El `id: 3` permite asociar el error a la solicitud que lo provocó. `-32601` es el código JSON-RPC de método no encontrado. La aplicación debe distinguir este error del resultado de una herramienta que se ejecutó y comunicó un fallo en su propio contenido: no son necesariamente el mismo nivel de error.

Tampoco se debe esperar una respuesta para una notificación ni considerar que un timeout local demuestra que el servidor no haya procesado una solicitud. Para operaciones con efectos, ese último caso requiere un diseño de recuperación adecuado.

## Cómo captura la sonda los mensajes

El archivo [lifecycle.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/lifecycle.mjs) inicia el mismo servidor del laboratorio anterior y escribe cada objeto como JSON en una línea. Este fragmento muestra el orden principal; el archivo enlazado contiene la creación del proceso, la lectura y la limpieza completas:

```javascript
send(initializeRequest);
const initializeResponse = await receive();
if (initializeResponse.id !== 1 || !initializeResponse.result) throw new Error('initialization failed');
send(initializedNotification);
send(toolsRequest);
const toolsResponse = await receive();
if (toolsResponse.id !== 2) throw new Error('unexpected discovery response');
send(unknownRequest);
const unknownResponse = await receive();
if (unknownResponse.id !== 3) throw new Error('unexpected error response');
```

La lectura tiene un timeout de diagnóstico y la sonda cierra el proceso hijo al terminar. Asume que las respuestas llegan en el orden de estas solicitudes secuenciales. No gestiona notificaciones entrantes, solicitudes paralelas ni todas las variantes de negociación. Para una aplicación real es preferible utilizar un cliente que implemente el protocolo completo y sus condiciones de error.

## Ejecutar las pruebas

Si todavía no has instalado las dependencias del laboratorio, usa `pnpm install --filter @luisrc-examples/mcp-foundations` desde la raíz. Después ejecuta:

```bash
pnpm --filter @luisrc-examples/mcp-foundations test
```

La [prueba de ciclo de vida](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/lifecycle.test.mjs) comprueba los identificadores, la versión observada, la capacidad de herramientas, la notificación sin ID, el descubrimiento y el error `-32601`. Junto con la prueba de cliente y servidor del artículo anterior, pasaron **dos pruebas de integración** locales.

Estas pruebas usan el mismo SDK y el mismo servidor local. No prueban todas las versiones de MCP, el transporte HTTP, la autenticación ni el comportamiento de otro servidor. La traza contiene solo datos ficticios; en un sistema real, registrar mensajes completos puede exponer información sensible y requiere una política de acceso y conservación.

## Ejercicio: cambia el identificador sin perder la relación

En una copia del laboratorio, cambia el ID de `tools/list` de `2` a `20` y actualiza la comprobación que espera la respuesta. Ejecuta la traza y verifica que la respuesta también lleva `20`. La notificación `notifications/initialized` debe seguir sin ID.

Después provoca un método inexistente y comprueba que su error conserva el ID de esa solicitud. Explica por qué un cliente con solicitudes concurrentes necesita una asociación por ID en lugar de asumir que las respuestas llegan en el mismo orden.

La siguiente entrega comparará **tools**, **resources** y **prompts** con ejemplos concretos y explicará qué significa confiar en el contenido que devuelve un servidor.

## Referencias

- [MCP: ciclo de vida 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle), consultado el 24 de noviembre de 2026.
- [MCP: protocolo base 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/index), consultado el 24 de noviembre de 2026.
- [JSON-RPC 2.0](https://www.jsonrpc.org/specification), consultado el 24 de noviembre de 2026.
- [MCP: transporte stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports), consultado el 24 de noviembre de 2026.
