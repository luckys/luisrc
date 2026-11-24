---
id: "MCP-PRIMITIVES"
title: "Tools, resources y prompts en MCP: qué devuelve cada uno y cuándo usarlo"
published: "2026-11-10T12:00:00Z"
locale: "es"
translationKey: "mcp-tools-resources-prompts-differences"
slug: "mcp-tools-resources-prompts-diferencias"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P119", "MCP-LIFECYCLE"]
description: "Descubre y utiliza las tres primitivas MCP con un servidor local, y distingue sus resultados de una ejecución de modelo o una autorización."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "tools", "resources", "prompts"]
---

Una aplicación recibe del servidor MCP una plantilla que dice «Revisa la factura F-01». ¿Se ha consultado la factura? ¿Se ha enviado algo a un modelo? ¿Se ha registrado una revisión? Ninguna de esas acciones se deduce de haber recuperado la plantilla.

MCP ofrece varias primitivas que resuelven problemas diferentes. Una **tool** expone una operación; un **resource** proporciona contenido identificado por una URI; un **prompt** proporciona mensajes preparados que una aplicación puede utilizar. Entender esa diferencia evita confundir contenido disponible con una acción realizada.

En las entregas anteriores conectamos un [servidor y un cliente por stdio](/posts/mcp-host-cliente-servidor-descubrimiento-stdio) y seguimos la [inicialización JSON-RPC](/posts/mcp-json-rpc-inicializacion-ids-errores). Ahora utilizaremos las tres primitivas con datos ficticios. El cliente elegirá explícitamente cada operación: no habrá un modelo de IA en el experimento.

## Tres formas de proporcionar capacidades y contexto

| Primitiva | Operaciones habituales | Resultado en este laboratorio |
| --- | --- | --- |
| **Tool** | Descubrir con `tools/list` y solicitar con `tools/call`. | Una consulta `get_invoice` devuelve una factura ficticia. |
| **Resource** | Descubrir con `resources/list` y leer con `resources/read`. | `lab://policy` devuelve un texto de política ficticia. |
| **Prompt** | Descubrir con `prompts/list` y recuperar con `prompts/get`. | `review_invoice` devuelve un mensaje con el identificador proporcionado. |

La especificación describe tools como una vía para exponer operaciones, resources para proporcionar datos de contexto y prompts para ofrecer plantillas de mensajes. También sugiere modelos de interacción habituales, pero permite que las aplicaciones diseñen su propia interfaz. Por ejemplo, un host puede mostrar una tool a un modelo o permitir que una persona la seleccione directamente.

```text
                 Cliente MCP
                      │
         ┌────────────┼────────────┐
         ▼            ▼            ▼
   tools/call   resources/read  prompts/get
         │            │            │
         ▼            ▼            ▼
   resultado      contenido     mensajes preparados
   de operación   de recurso    con argumentos
```

Recuperar el prompt no llama al modelo ni ejecuta `get_invoice`. La aplicación tendría que decidir qué hacer con esos mensajes. Del mismo modo, leer un resource no demuestra que su contenido se haya incorporado al contexto de un modelo: eso depende del host.

## Una misma tarea necesita información, operación e instrucciones

Para revisar una factura, la aplicación podría:

1. Leer la política `lab://policy` para conocer la regla ficticia del laboratorio.
2. Consultar `F-01` mediante la tool `get_invoice`.
3. Recuperar el prompt `review_invoice` para preparar un mensaje para una interacción posterior.

Ese orden es una decisión de la aplicación, no una secuencia obligatoria de MCP. También podría necesitar solo una de las tres primitivas. En nuestro ejemplo, el prompt se limita a pedir una revisión: no incorpora automáticamente el contenido del resource ni el resultado de la tool.

La URI `lab://policy` es un identificador definido por este servidor. No significa por sí sola que exista un archivo local o que el cliente deba hacer una petición de red a ese esquema. El cliente solicita su lectura al servidor MCP conectado.

## Registrar las tres primitivas en un servidor local

El archivo [primitives-server.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/primitives-server.mjs) usa el SDK MCP v1 fijado en el laboratorio y Zod para describir los argumentos:

```javascript
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod/v4';

const invoices = new Map([['F-01', {invoice_id: 'F-01', status: 'open'}]]);
const server = new McpServer({name: 'fictional-primitives', version: '1.0.0'});

server.registerTool('get_invoice', {
  description: 'Read a fictional invoice.',
  inputSchema: {invoice_id: z.string().min(1).max(64)}
}, async ({invoice_id}) => ({
  content: [{type: 'text', text: JSON.stringify(invoices.get(invoice_id) ?? {status: 'not_found'})}]
}));

server.registerResource('review-policy', 'lab://policy', {
  title: 'Política ficticia de revisión', mimeType: 'text/plain'
}, async (uri) => ({
  contents: [{uri: uri.href, mimeType: 'text/plain', text: 'Política ficticia: las facturas abiertas pueden revisarse.'}]
}));

server.registerPrompt('review_invoice', {
  description: 'Prepare a request to review a fictional invoice.',
  argsSchema: {invoice_id: z.string().min(1).max(64)}
}, ({invoice_id}) => ({
  messages: [{role: 'user', content: {type: 'text', text: `Revisa la factura ficticia ${invoice_id}.`}}]
}));

await server.connect(new StdioServerTransport());
```

La tool consulta un `Map` en memoria. El resource devuelve un texto fijo. El prompt construye un mensaje de rol `user` usando `invoice_id`. Al recuperar el prompt, el servidor devuelve ese mensaje al cliente; no lo envía por su cuenta a ningún LLM.

Este archivo es un servidor separado del usado en la primera entrega para mantener aquella demostración intacta. Ambos usan datos ficticios y solo lectura. Ninguno implementa autenticación, autorización por usuario ni escritura.

## Descubrir y utilizar cada primitiva

El [cliente](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/primitives-client.mjs) inicia ese servidor por `stdio` y usa el SDK para listar y solicitar cada capacidad:

```javascript
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';

const client = new Client({name: 'primitives-client', version: '1.0.0'});
const path = fileURLToPath(new URL('./primitives-server.mjs', import.meta.url));
const transport = new StdioClientTransport({command: process.execPath, args: [path], stderr: 'pipe'});
try {
  await client.connect(transport);
  console.log('Tools:', (await client.listTools()).tools.map(item => item.name));
  console.log('Resources:', (await client.listResources()).resources.map(item => item.uri));
  console.log('Prompts:', (await client.listPrompts()).prompts.map(item => item.name));
  console.log('Tool:', (await client.callTool({name: 'get_invoice', arguments: {invoice_id: 'F-01'}})).content[0].text);
  console.log('Resource:', (await client.readResource({uri: 'lab://policy'})).contents[0].text);
  console.log('Prompt:', (await client.getPrompt({name: 'review_invoice', arguments: {invoice_id: 'F-01'}})).messages[0].content.text);
} finally {
  await client.close();
}
```

En la ejecución local, el cliente encontró `get_invoice`, `lab://policy` y `review_invoice`. La tool devolvió `F-01` con estado `open`; el resource devolvió la política ficticia; el prompt devolvió «Revisa la factura ficticia F-01».

El cliente accede al primer elemento de cada respuesta porque conoce este servidor y sus resultados. Un cliente general debe manejar los tipos de contenido, listas y errores que admita la versión del protocolo que utilice, sin asumir que todos los servidores devuelven exactamente un bloque de texto.

## Ejecutar las pruebas y observar los fallos

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Node 24.19 o posterior:

```bash
pnpm install --filter @luisrc-examples/mcp-foundations
node packages/mcp-foundations/primitives-client.mjs
pnpm --filter @luisrc-examples/mcp-foundations test
```

La [prueba de primitivas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/primitives.test.mjs) comprueba descubrimiento y resultados, y verifica que solicitar el prompt sin su argumento o leer una URI inexistente produce un error. En la ejecución local pasaron **tres pruebas de integración** del laboratorio MCP completo.

La prueba inicia un proceso servidor real y usa el cliente del SDK por `stdio`. No cubre todas las formas de contenido, paginación, suscripciones ni interoperabilidad con otros hosts. Tampoco comprueba controles de acceso que el ejemplo no tiene.

## El tipo de primitiva no determina el nivel de confianza

Una tool puede leer o modificar datos; llamarla requiere considerar argumentos, permisos y posibles efectos. Un resource puede contener datos incorrectos, sensibles o instrucciones insertadas por otra persona. Un prompt puede proponer instrucciones que la aplicación o el usuario no deseen seguir.

Por eso el host debe tratar el contenido recibido según su procedencia y sus propias reglas. Mostrar una lista de capacidades no sustituye la autorización del servidor. Y que una operación se llame «lectura» en su descripción no demuestra que una implementación desconocida carezca de efectos.

La [especificación de tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) recomienda que las aplicaciones hagan visibles las invocaciones y permitan intervención humana. La manera de aplicarlo depende de la operación y del producto; el protocolo no proporciona automáticamente una interfaz de aprobación en este laboratorio.

## Ejercicio: cambia el argumento, no la política

Modifica una copia de `primitives-client.mjs` para recuperar `review_invoice` con `invoice_id: 'F-02'`. Debe obtener un mensaje que mencione `F-02`. Comprueba que el resource `lab://policy` sigue devolviendo el mismo texto: sus contenidos no cambian por recuperar un prompt con otro argumento.

Después llama a `get_invoice` con `F-02` y verifica que devuelve `not_found`. Explica por qué esos tres resultados son independientes y por qué ninguno demuestra que se haya ejecutado una revisión.

La siguiente entrega comparará `stdio` y Streamable HTTP, junto con las decisiones de seguridad que aparecen cuando el servidor acepta conexiones de red.

## Referencias

- [MCP 2025-11-25: tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), consultado el 24 de noviembre de 2026.
- [MCP 2025-11-25: resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources), consultado el 24 de noviembre de 2026.
- [MCP 2025-11-25: prompts](https://modelcontextprotocol.io/specification/2025-11-25/server/prompts), consultado el 24 de noviembre de 2026.
- [SDK TypeScript oficial de MCP](https://github.com/modelcontextprotocol/typescript-sdk), consultado el 24 de noviembre de 2026.
