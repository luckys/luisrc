---
id: "P119"
title: "MCP desde cero: cómo se conectan un host, un cliente y un servidor"
published: "2026-11-10T10:00:00Z"
locale: "es"
translationKey: "mcp-host-client-server-discovery-stdio"
slug: "mcp-host-cliente-servidor-descubrimiento-stdio"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P022", "P118"]
description: "Conecta un cliente MCP a un servidor local, descubre una herramienta y un recurso y consulta datos ficticios por stdio."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "ai-agents", "protocols", "tools"]
---

Una aplicación de IA necesita consultar facturas de un sistema y documentos de otro. Sin una interfaz común, cada integración puede requerir mensajes, descubrimiento de funciones y gestión de conexión propios.

**Model Context Protocol**, o MCP, define una forma de intercambiar contexto y capacidades entre aplicaciones y servidores. No obliga a utilizar un modelo concreto ni decide si un agente debe llamar a una herramienta. Es la aplicación quien coordina esa decisión y sus permisos.

En esta primera entrega conectaremos un cliente real a un servidor local de facturas ficticias, descubriremos una herramienta y un recurso y ejecutaremos una consulta. El laboratorio no necesita una clave ni un modelo de IA.

## Host, cliente y servidor tienen responsabilidades distintas

La [arquitectura MCP 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/architecture) describe tres participantes:

- **Host:** la aplicación que coordina la interacción y gestiona uno o más clientes. Puede integrar un modelo, aunque MCP no exige que lo haga.
- **Cliente MCP:** componente creado por el host que mantiene una conexión con un servidor y traduce las operaciones de la aplicación al protocolo.
- **Servidor MCP:** proceso o servicio que expone capacidades, como herramientas o recursos, mediante el protocolo.

```text
Aplicación host
┌───────────────────────────────┐
│  decisión de la aplicación    │
│             │                 │
│       cliente MCP A ──────────┼──► servidor de facturas
│       cliente MCP B ──────────┼──► servidor de documentos
└───────────────────────────────┘
              conexiones independientes
```

Un host puede mantener conexiones a varios servidores. En la arquitectura citada, cada instancia de cliente mantiene una conexión dedicada con un servidor. El servidor recibe las solicitudes y datos que el host le envía; no necesita recibir toda la conversación para responder a una consulta concreta.

En nuestro laboratorio, un pequeño programa Node hace el papel de aplicación host y utiliza un cliente MCP para iniciar un servidor local. No hay un LLM decidiendo qué llamar: el programa solicita explícitamente la herramienta.

## Qué se descubre en una conexión MCP

Un servidor puede exponer distintas primitivas. Tres importantes son:

| Primitiva | Para qué sirve | Ejemplo |
| --- | --- | --- |
| **Tool** | Ofrecer una operación que el cliente puede solicitar. | `get_invoice` recibe un identificador y devuelve una factura ficticia. |
| **Resource** | Proporcionar contenido identificable mediante una URI. | `lab://guide` devuelve una guía de este laboratorio. |
| **Prompt** | Ofrecer una plantilla de mensajes para un uso determinado. | Una plantilla que prepare una solicitud de revisión. |

Nuestro servidor implementa las dos primeras; la plantilla de prompt es solo un ejemplo conceptual y se desarrollará en otra entrega. Estas primitivas describen formas de interacción, no niveles automáticos de confianza. Una herramienta puede tener efectos externos y un recurso puede contener datos sensibles o instrucciones maliciosas; el host y el servidor deben aplicar los controles adecuados.

Al conectar, cliente y servidor negocian versión y capacidades. Después el cliente puede solicitar la lista de herramientas o recursos disponibles. El descubrimiento indica qué ofrece el servidor, pero no demuestra que una operación sea segura o que una persona tenga permiso para ejecutarla.

## `stdio`: una conexión con un proceso local

El transporte **stdio** comunica procesos mediante entrada y salida estándar. El cliente inicia el servidor como proceso hijo; el servidor lee mensajes desde `stdin` y responde por `stdout`.

La [especificación de transportes 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) usa mensajes JSON-RPC delimitados por saltos de línea. En este transporte, el servidor no debe escribir logs arbitrarios en `stdout`, porque se mezclarían con los mensajes del protocolo. Puede usar `stderr` para diagnóstico.

MCP también define **Streamable HTTP** en esa versión, para servidores accesibles por HTTP. No lo implementaremos aquí: añadir red requiere tratar origen, autenticación, permisos y otros límites que merecen pruebas propias.

## Construir un servidor de solo lectura

El laboratorio utiliza Node 24.19 o posterior y pnpm. Fijamos `@modelcontextprotocol/sdk` **1.32.2** y Zod **4.3.6** en el lockfile. La línea v1 del SDK implementa la especificación MCP hasta **2025-11-25**; no asumimos compatibilidad con versiones posteriores por usar el nombre MCP.

El archivo [server.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/server.mjs) registra una herramienta y un recurso:

```javascript
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod/v4';

const invoices = new Map([['F-01', {invoice_id: 'F-01', status: 'open'}]]);
const server = new McpServer({name: 'fictional-invoices', version: '1.0.0'});

server.registerTool('get_invoice', {
  description: 'Read a fictional invoice from the local teaching dataset.',
  inputSchema: {invoice_id: z.string().min(1).max(64)}
}, async ({invoice_id}) => ({
  content: [{type: 'text', text: JSON.stringify(invoices.get(invoice_id) ?? {status: 'not_found'})}]
}));

server.registerResource('lab-guide', 'lab://guide', {
  title: 'Guía del laboratorio',
  mimeType: 'text/plain'
}, async (uri) => ({
  contents: [{uri: uri.href, mimeType: 'text/plain', text: 'Facturas ficticias en memoria. Servidor local de solo lectura.'}]
}));

await server.connect(new StdioServerTransport());
```

El esquema de Zod restringe `invoice_id` a una cadena de longitud entre 1 y 64. La herramienta consulta un `Map` en memoria y devuelve texto JSON con la factura o `not_found`. No se escribe ninguna factura.

La consulta se hace sobre datos inventados compartidos por el proceso. Este servidor **no autentica ni autoriza usuarios**; tampoco separa organizaciones. Sirve para estudiar el protocolo, no para conectarlo a datos reales. Un esquema válido tampoco demostraría que quien llama tiene permiso para acceder a una factura.

## Conectar un cliente y llamar a la herramienta

El [client.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/client.mjs) inicia el servidor con Node, consulta las listas y llama a `get_invoice`:

```javascript
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';

const client = new Client({name: 'mcp-lab-client', version: '1.0.0'});
const serverPath = fileURLToPath(new URL('./server.mjs', import.meta.url));
const transport = new StdioClientTransport({command: process.execPath, args: [serverPath], stderr: 'pipe'});
try {
  await client.connect(transport);
  console.log('Herramientas:', (await client.listTools()).tools.map(tool => tool.name));
  console.log('Recursos:', (await client.listResources()).resources.map(resource => resource.uri));
  const result = await client.callTool({name: 'get_invoice', arguments: {invoice_id: 'F-01'}});
  console.log('Resultado:', result.content[0].text);
} finally {
  await client.close();
}
```

`connect` establece la sesión usando el transporte. `listTools` y `listResources` consultan capacidades expuestas; `callTool` solicita una operación. El cierre en `finally` permite liberar la conexión incluso si ocurre un error durante las consultas. Este cliente conoce el contenido de la primera parte del resultado porque está diseñado para este servidor de ejemplo; una aplicación general debe tratar los distintos tipos de contenido y errores admitidos por el protocolo.

## Ejecutar y comprobar la conexión

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples):

```bash
pnpm install --filter @luisrc-examples/mcp-foundations
node packages/mcp-foundations/client.mjs
pnpm --filter @luisrc-examples/mcp-foundations test
```

La ejecución local del cliente mostró `get_invoice`, `lab://guide` y el resultado `{"invoice_id":"F-01","status":"open"}`. La [prueba de integración](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/stdio.test.mjs) inicia un proceso servidor real y comprueba descubrimiento, lectura del recurso, factura encontrada, factura ausente y argumento con tipo incorrecto. La prueba pasó en el entorno local.

Esto verifica esa interacción con la versión del SDK y el transporte usados. No demuestra conformidad completa con toda la especificación ni interoperabilidad con todos los hosts MCP. Tampoco prueba autorización, porque el servidor no la implementa.

## Qué garantiza MCP y qué debe diseñar la aplicación

MCP define mensajes, operaciones y negociación para que componentes compatibles puedan intercambiar capacidades y contexto. No decide si el contenido de un recurso es cierto, si una herramienta debe ejecutarse ni si una solicitud está autorizada.

Un host que integra varios servidores debe decidir qué datos envía a cada uno y cómo muestra las acciones al usuario. Un servidor que protege datos debe verificar identidad y permisos en su propio límite de confianza. Para operaciones con efectos, también hay que definir validación, aprobación cuando proceda, auditoría y recuperación ante fallos; nada de eso queda resuelto simplemente al registrar una tool.

El SDK abstrae buena parte del protocolo. Esa comodidad no elimina la necesidad de conocer la versión negociada, los errores que puede devolver y las propiedades del transporte. En la siguiente entrega abriremos esa caja para ver inicialización, JSON-RPC y correlación de mensajes.

## Ejercicio: consulta un recurso y una factura ausente

Amplía `client.mjs` para leer `lab://guide` y llamar a `get_invoice` con `F-99`. El resultado esperado es un texto que indica que las facturas son ficticias y un objeto `{"status":"not_found"}`. Ejecuta de nuevo la prueba de integración.

Después explica por qué `not_found` en este laboratorio no demuestra que un servidor con datos reales esté protegiendo correctamente las facturas de otras organizaciones.

## Referencias

- [MCP: arquitectura 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/architecture), consultado el 24 de noviembre de 2026.
- [MCP: transportes 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports), consultado el 24 de noviembre de 2026.
- [SDK TypeScript oficial de MCP](https://github.com/modelcontextprotocol/typescript-sdk), consultado el 24 de noviembre de 2026.
- [Documentación del paquete SDK v1](https://www.npmjs.com/package/@modelcontextprotocol/sdk), consultada el 24 de noviembre de 2026.
