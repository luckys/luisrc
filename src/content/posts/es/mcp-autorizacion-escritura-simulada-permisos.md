---
id: "MCP-AUTH-MOCK"
title: "Autorizar herramientas MCP: una escritura simulada con permisos y organizaciones"
published: "2026-11-10T14:00:00Z"
locale: "es"
translationKey: "mcp-authorization-simulated-write-permissions"
slug: "mcp-autorizacion-escritura-simulada-permisos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["MCP-TRANSPORTS", "AGENT-TOOL-CONTRACTS"]
description: "Prueba un servidor MCP local con identidades ficticias, autorización por organización y un cambio en memoria sujeto a versión."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "authorization", "security", "tools"]
---

Una herramienta MCP acepta `invoice_id: F-01` y el argumento cumple su esquema. Eso no responde a dos preguntas más importantes: ¿puede esta identidad acceder a esa factura y puede solicitar su revisión?

En esta entrega construiremos un servidor local que distingue lectura y escritura simulada, restringe el acceso por organización y comprueba una versión antes de modificar un objeto en memoria. Usaremos **identidades y tokens públicos de prueba** para observar el flujo. No implementaremos autenticación real ni OAuth.

El ejemplo continúa el [servidor Streamable HTTP](/posts/mcp-stdio-streamable-http-transportes-seguridad) y las [validaciones de herramientas](/posts/tool-calling-validar-argumentos-permisos). No debe exponerse a una red ni conectarse a facturas reales.

## Primero identidad; después permiso para cada operación

El cliente presenta una credencial. En un sistema real, el servidor debe validarla mediante el mecanismo correspondiente y obtener una identidad y sus permisos desde una fuente de confianza. A continuación, cada operación comprueba si esa identidad puede actuar sobre el recurso concreto.

```text
Petición MCP por HTTP
         │
         ▼
Validar credencial y obtener principal
         │
         ▼
Tool solicitada + argumentos validados
         │
         ▼
Comprobar permiso y organización del recurso
         │
         ▼
¿La versión y el estado permiten el cambio?
      │ no                       │ sí
      ▼                          ▼
   rechazar              escritura en memoria
```

Nuestro laboratorio sustituye la validación real por una tabla fija de tokens ficticios: `reader-token`, `writer-token` y `other-token`. El servidor deriva la organización y los permisos de esa tabla, no de los argumentos de la tool. Los tokens están publicados en el código: cualquier proceso que los conozca puede hacerse pasar por esas identidades. Su única finalidad es permitir pruebas locales.

La [especificación de autorización MCP 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) define un marco de autorización para transportes HTTP basado en estándares OAuth. Nuestra tabla no implementa ese marco. En `stdio`, la especificación describe un enfoque distinto para obtener credenciales del entorno; tampoco lo implementamos aquí.

## Una lectura y una escritura con responsabilidades separadas

El servidor expone dos tools:

| Tool | Permiso simulado | Comportamiento |
| --- | --- | --- |
| `get_invoice` | `read` | Devuelve el estado y la revisión si la factura pertenece a la organización del principal. |
| `request_review` | `write` | Cambia una factura ficticia abierta a `review_requested` si coincide la revisión esperada. |

Ambas reciben `invoice_id`. La escritura recibe además `expected_revision`. Ninguna acepta `tenant_id`: ese valor procede del principal obtenido por el servidor. Los esquemas son estrictos para rechazar propiedades adicionales.

La versión ayuda a detectar que la factura cambió desde que se leyó. En este ejemplo, el `Map` y el cambio viven dentro de un único proceso y el chequeo y la modificación son síncronos. Esa propiedad local no demuestra atomicidad entre procesos o servidores ni sustituye un control transaccional en una base de datos real.

## El servidor completo del laboratorio

El archivo [authorized-server.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/authorized-server.mjs) crea un servidor MCP y un transporte por petición, con estado ficticio compartido en memoria:

```javascript
import http from 'node:http';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {z} from 'zod/v4';

// Public, fixed fixture tokens. They are NOT credentials for a real service.
const principals = new Map([
  ['Bearer reader-token', {tenant: 'tenant-a', permissions: new Set(['read'])}],
  ['Bearer writer-token', {tenant: 'tenant-a', permissions: new Set(['read', 'write'])}],
  ['Bearer other-token', {tenant: 'tenant-b', permissions: new Set(['read', 'write'])}]
]);
const text = (value, isError = false) => ({isError, content: [{type: 'text', text: JSON.stringify(value)}]});

function buildServer(principal, invoices) {
  const server = new McpServer({name: 'authorized-fictional-invoices', version: '1.0.0'});
  const id = z.string().min(1).max(64);
  server.registerTool('get_invoice', {
    description: 'Read a fictional invoice scoped to the simulated identity.',
    inputSchema: z.object({invoice_id: id}).strict()
  }, async ({invoice_id}) => {
    if (!principal.permissions.has('read')) return text({status: 'forbidden'}, true);
    const invoice = invoices.get(invoice_id);
    if (!invoice || invoice.tenant !== principal.tenant) return text({status: 'not_found'}, true);
    return text({invoice_id, status: invoice.status, revision: invoice.revision});
  });
  server.registerTool('request_review', {
    description: 'Simulate requesting review of a fictional invoice.',
    inputSchema: z.object({invoice_id: id, expected_revision: z.number().int().positive()}).strict()
  }, async ({invoice_id, expected_revision}) => {
    if (!principal.permissions.has('write')) return text({status: 'forbidden'}, true);
    const invoice = invoices.get(invoice_id);
    if (!invoice || invoice.tenant !== principal.tenant) return text({status: 'not_found'}, true);
    if (invoice.status !== 'open' || invoice.revision !== expected_revision) return text({status: 'conflict'}, true);
    invoice.status = 'review_requested';
    invoice.revision += 1;
    return text({status: invoice.status, revision: invoice.revision});
  });
  return server;
}

export function createAuthorizedLabServer() {
  const invoices = new Map([
    ['F-01', {tenant: 'tenant-a', status: 'open', revision: 1}],
    ['F-02', {tenant: 'tenant-b', status: 'open', revision: 1}]
  ]);
  const httpServer = http.createServer(async (req, res) => {
    const expectedHost = `127.0.0.1:${httpServer.address().port}`;
    if (req.headers.host !== expectedHost || req.headers.origin !== undefined) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (req.url !== '/mcp') {
      res.writeHead(404).end('Not found');
      return;
    }
    const principal = principals.get(req.headers.authorization);
    if (!principal) {
      res.writeHead(401, {'www-authenticate': 'Bearer realm="lab"'}).end('Unauthorized');
      return;
    }
    const server = buildServer(principal, invoices);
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

El servidor rechaza cualquier petición con `Origin` y exige el `Host` local esperado. Esa restricción simplifica la demostración sin navegador; **no autentica** al cliente. Cuando falta el token de prueba o no está en la tabla, devuelve HTTP `401`. Una tool puede devolver un resultado con `isError: true` para denegación, ausencia o conflicto.

Para una factura de otra organización devolvemos `not_found`, igual que para una inexistente. Esto evita revelar la factura en el contenido de ese resultado concreto. No demuestra ausencia de filtraciones por todos los canales posibles, como tiempos, logs u otras herramientas.

## Ejecutar la demostración

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Node 24.19 o posterior:

```bash
pnpm install --filter @luisrc-examples/mcp-foundations
node packages/mcp-foundations/authorized-demo.mjs
pnpm --filter @luisrc-examples/mcp-foundations test
```

El [cliente de demostración](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/authorized-demo.mjs) inicia el servidor en loopback y utiliza primero la identidad de lectura y después la de escritura. La ejecución local mostró:

```text
Lectura: {"invoice_id":"F-01","status":"open","revision":1}
Escritura sin permiso: {"status":"forbidden"}
Escritura autorizada simulada: {"status":"review_requested","revision":2}
Repetición con versión antigua: {"status":"conflict"}
```

El cambio existe solo en el `Map` del proceso. Al terminar, se pierde; no se envía ninguna solicitud de revisión a un sistema externo. La repetición devuelve conflicto porque sigue esperando la revisión `1`, no porque el servidor tenga una implementación general de idempotencia.

## Qué comprueban las pruebas y qué queda fuera

La [prueba de autorización](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/authorized.test.mjs) utiliza clientes MCP reales sobre HTTP local. Comprueba falta de token, token inválido, lectura permitida, escritura sin permiso, acceso a otra organización, argumento adicional `tenant_id`, modificación permitida y conflicto con una versión antigua. También verifica que los intentos rechazados no hayan cambiado la factura antes de la escritura permitida.

En la ejecución local pasaron **seis pruebas de integración** del laboratorio MCP completo. No prueban autenticación de personas, OAuth, revocación, TLS, CORS, persistencia, múltiples procesos, aprobación humana ni auditoría. Una implementación real tendría que cubrir esos aspectos según su arquitectura y aplicar autorización cerca del recurso protegido, como recomienda la [guía de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

La aprobación es una decisión distinta del permiso técnico. Si una acción necesita revisión humana, el sistema debe definir qué se aprueba, quién puede hacerlo y cómo se relaciona la aprobación con la operación. El [artículo de propuestas y aprobación](/posts/agentes-propuestas-aprobacion-humana-ejecucion) desarrolla esa separación; no está conectado a este servidor.

## Ejercicio: evita un cambio con la factura cerrada

En una copia del laboratorio, añade una factura ficticia de `tenant-a` con estado `closed` y revisión `1`. Prueba que una identidad con permiso `write` obtiene `conflict` al solicitar su revisión y que el estado no cambia.

Después explica por qué conceder `write` no basta para ignorar una regla de estado del negocio. Añade una prueba de integración que consulte la factura después del intento rechazado.

En la siguiente entrega revisaremos el conjunto del laboratorio MCP: qué interoperabilidad hemos observado, qué escenarios siguen sin probarse y cómo conectar sus piezas sin presentar los tokens de ejemplo como autenticación de producción.

## Referencias

- [MCP 2025-11-25: autorización](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), consultado el 24 de noviembre de 2026.
- [MCP 2025-11-25: tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), consultado el 24 de noviembre de 2026.
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
