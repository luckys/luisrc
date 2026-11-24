---
id: "MCP-TRANSPORTS"
title: "MCP por stdio o Streamable HTTP: qué cambia al abrir una conexión de red"
published: "2026-11-10T13:00:00Z"
locale: "es"
translationKey: "mcp-stdio-streamable-http-transports-security"
slug: "mcp-stdio-streamable-http-transportes-seguridad"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P119", "MCP-LIFECYCLE", "MCP-PRIMITIVES"]
description: "Compara los transportes MCP y ejecuta un servidor Streamable HTTP local con datos ficticios y comprobaciones de Origin y Host."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "stdio", "http", "security"]
---

Un servidor MCP que funciona como proceso hijo por `stdio` no necesita escuchar en un puerto. Si lo convertimos en un servicio HTTP, otros procesos podrán intentar conectarse a ese puerto y aparecen decisiones nuevas sobre dirección de escucha, origen de las peticiones e identidad.

El transporte cambia cómo viajan los mensajes; no elimina la necesidad de validar argumentos y permisos. En esta entrega compararemos `stdio` con **Streamable HTTP** y ejecutaremos un ejemplo local de solo lectura. Sus datos son ficticios y el servidor no implementa autenticación.

Partimos del [servidor por stdio](/posts/mcp-host-cliente-servidor-descubrimiento-stdio) y de la [inicialización MCP](/posts/mcp-json-rpc-inicializacion-ids-errores). Como en el resto del laboratorio, usamos el SDK v1 y la línea de especificación **2025-11-25**.

## Dos transportes, distintas formas de conexión

En `stdio`, la aplicación cliente inicia un proceso y ambos se comunican mediante sus flujos de entrada y salida. En Streamable HTTP, el servidor escucha en un endpoint y el cliente envía solicitudes HTTP. Según el modo y las capacidades usados, las respuestas pueden ser JSON o utilizar **Server-Sent Events** (SSE).

```text
stdio                                      Streamable HTTP

Host / cliente                             Cliente MCP
      │ inicia proceso                           │
      │ stdin / stdout                            │ HTTP POST / GET
      ▼                                           ▼
Servidor local                             Endpoint /mcp
                                                  │
                                                  ▼
                                           Servidor MCP
```

| Aspecto | `stdio` | Streamable HTTP |
| --- | --- | --- |
| Conexión del ejemplo | Proceso hijo local. | Endpoint local en `127.0.0.1`. |
| Mensajes | JSON-RPC, uno por línea en el flujo. | Mensajes JSON-RPC transportados mediante HTTP; puede haber SSE. |
| Límite inmediato | Quién inicia el proceso y con qué permisos. | Quién puede alcanzar el endpoint y qué peticiones acepta. |
| Riesgo que requiere diseño | Acceso del proceso a archivos, credenciales y otros recursos. | Identidad, permisos, validación de origen, exposición y transporte seguro, entre otros. |

No son categorías de «seguro» e «inseguro». Un proceso `stdio` puede heredar permisos excesivos; un servicio HTTP necesita controles adecuados a su entorno. La [especificación MCP de transportes](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) describe ambos y advierte sobre la validación de `Origin` en Streamable HTTP.

## Qué protege `Origin` y qué no

Una aplicación accesible en loopback puede recibir peticiones de otros procesos del mismo equipo. Además, una página abierta en un navegador podría intentar acceder a servicios locales. Una validación estricta de `Origin` ayuda a rechazar peticiones del navegador que presenten un origen no permitido y a reducir ciertos ataques de **DNS rebinding**.

`Origin` no es una identidad de usuario. Un cliente que no sea navegador puede no enviar esa cabecera, y un cliente controlado por un atacante puede construir sus propias cabeceras. Tampoco conviene confiar únicamente en `Host`: ambas comprobaciones complementan, no sustituyen, la autenticación y la autorización.

En el ejemplo aceptamos peticiones sin `Origin` para que funcione un cliente local, y solo aceptamos el valor `http://localhost:3000` cuando la cabecera está presente. También exigimos que `Host` sea exactamente `127.0.0.1` y el puerto de escucha. Es una política concreta de laboratorio, no una configuración universal ni una implementación de CORS: no habilitamos acceso desde navegadores.

## Un servidor HTTP local y sin sesión

El archivo [http-server.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/http-server.mjs) crea el endpoint. Solo devuelve una factura inventada:

```javascript
import http from 'node:http';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {z} from 'zod/v4';

function buildMcpServer() {
  const server = new McpServer({name: 'fictional-http-invoices', version: '1.0.0'});
  server.registerTool('get_invoice', {
    description: 'Read a fictional invoice.',
    inputSchema: {invoice_id: z.string().min(1).max(64)}
  }, async ({invoice_id}) => ({content: [{type: 'text', text: JSON.stringify(
    invoice_id === 'F-01' ? {invoice_id: 'F-01', status: 'open'} : {status: 'not_found'}
  )}]}));
  return server;
}

export function createLabHttpServer() {
  const httpServer = http.createServer(async (req, res) => {
    const expectedHost = `127.0.0.1:${httpServer.address().port}`;
    const origin = req.headers.origin;
    if (req.headers.host !== expectedHost || (origin !== undefined && origin !== 'http://localhost:3000')) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (req.url !== '/mcp') {
      res.writeHead(404).end('Not found');
      return;
    }
    const server = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true});
    res.on('close', () => {void server.close();});
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500).end('Internal error');
      else res.destroy();
    }
  });
  return httpServer;
}
```

La fábrica crea una instancia MCP y un transporte para cada petición aceptada. `sessionIdGenerator: undefined` configura el modo sin sesión del SDK utilizado; `enableJsonResponse: true` selecciona respuestas JSON en este ejemplo. No estamos demostrando una sesión persistente, reanudación de eventos ni streaming SSE.

El código comprueba cabeceras antes de entregar la petición al transporte. Si falla `Origin` o `Host`, responde `403`; si la ruta no es `/mcp`, responde `404`. El SDK se encarga de procesar la petición MCP que llega después. El servidor solo se vincula a loopback cuando el programa que lo inicia llama a `listen`, como veremos a continuación.

## Un cliente que inicia y cierra la demostración

[http-demo.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/http-demo.mjs) inicia el servidor en un puerto libre, conecta un cliente MCP y consulta `F-01`:

```javascript
import {once} from 'node:events';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createLabHttpServer} from './http-server.mjs';

const server = createLabHttpServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = new URL(`http://127.0.0.1:${server.address().port}/mcp`);
const client = new Client({name: 'http-demo', version: '1.0.0'});
try {
  await client.connect(new StreamableHTTPClientTransport(url));
  console.log('Endpoint:', url.href);
  console.log('Herramientas:', (await client.listTools()).tools.map(tool => tool.name));
  const result = await client.callTool({name: 'get_invoice', arguments: {invoice_id: 'F-01'}});
  console.log('Resultado:', result.content[0].text);
} finally {
  await client.close();
  await new Promise(resolve => server.close(resolve));
}
```

Usar el puerto `0` pide al sistema operativo un puerto disponible; por eso el número concreto cambia entre ejecuciones. El ejemplo cierra primero el cliente y después el servidor, evitando dejar una conexión activa mientras espera que el servidor termine de cerrar.

## Ejecutar y verificar

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Node 24.19 o posterior:

```bash
pnpm install --filter @luisrc-examples/mcp-foundations
node packages/mcp-foundations/http-demo.mjs
pnpm --filter @luisrc-examples/mcp-foundations test
```

En la ejecución local, la demostración mostró el endpoint en loopback, la herramienta `get_invoice` y `{"invoice_id":"F-01","status":"open"}`. Las [pruebas HTTP](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/http.test.mjs) comprueban una llamada MCP real, el rechazo de un `Origin` desconocido o vacío y el rechazo de un `Host` distinto. Junto con las pruebas anteriores pasaron **cinco pruebas de integración**.

La prueba de `Host` utiliza `http.request` para enviar una cabecera controlada explícitamente. La primera versión de esa prueba usaba `fetch` y no ejercitaba la condición esperada en este entorno; cambiar la herramienta de prueba permitió verificar la petición enviada al servidor.

## Qué falta para un servicio real

Esta demostración no tiene autenticación, autorización por recurso, TLS, CORS, límites de tasa, persistencia ni auditoría. Tampoco prueba múltiples clientes, servidores detrás de un proxy, SSE o recuperación de sesiones. No debe exponerse a la red ni conectarse a facturas reales.

Para un servidor remoto habría que seleccionar y verificar un mecanismo de autenticación y autorización apropiado, proteger la conexión y decidir cómo se gestionan credenciales y permisos. Si hay un proxy, las comprobaciones de dirección y cabeceras deben diseñarse para esa topología, no copiarse del ejemplo de loopback.

MCP define el intercambio; las políticas de acceso deben aplicarse también cerca del recurso protegido. Una tool descubierta y un esquema válido no demuestran que el usuario pueda consultar o modificar cualquier factura.

## Ejercicio: añade una ruta desconocida

Añade una prueba que haga una petición a `/other` con el `Host` correcto y sin `Origin`. Debe obtener `404`. Mantén también las pruebas que comprueban `403` para `Origin` y `Host` no permitidos.

Explica por qué estas comprobaciones no impiden por sí solas que otro proceso local llame a `/mcp` sin autenticarse. En la siguiente entrega construiremos una operación de escritura **simulada** y estudiaremos dónde comprobar identidad y permisos.

## Referencias

- [MCP 2025-11-25: transportes](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports), consultado el 24 de noviembre de 2026.
- [SDK TypeScript de MCP: compatibilidad de versiones](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/protocol-versions.md), consultado el 24 de noviembre de 2026.
- [OWASP: control de acceso](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
