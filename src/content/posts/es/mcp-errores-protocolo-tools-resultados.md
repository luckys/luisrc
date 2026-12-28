---
id: "MCP-ERRORS"
title: "Errores en MCP: una respuesta de herramienta no siempre significa que la operación tuvo éxito"
published: "2026-11-10T15:00:00Z"
locale: "es"
translationKey: "mcp-protocol-errors-tool-results"
slug: "mcp-errores-protocolo-tools-resultados"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["MCP-LIFECYCLE", "MCP-AUTH-MOCK"]
description: "Distingue errores de protocolo, resultados de herramienta con isError y resultados de negocio, con pruebas sobre el SDK MCP local."
author: "Luis Ramírez Calle"
series: "MCP: protocolo, herramientas y límites de confianza"
tags: ["mcp", "json-rpc", "errors", "tools"]
---

Un cliente llama a `get_invoice` y recibe una respuesta MCP. Eso no significa necesariamente que haya encontrado la factura: el resultado puede indicar `not_found`, o la herramienta puede haber devuelto `isError: true`.

También puede fallar la propia solicitud JSON-RPC, cerrarse la conexión o producirse una excepción en el cliente. Si reducimos todos esos casos a «el modelo no encontró la factura», perdemos información necesaria para decidir qué mostrar y si tiene sentido volver a intentarlo.

Esta entrega conecta la [traza de inicialización](/posts/mcp-json-rpc-inicializacion-ids-errores) con el [servidor de permisos simulados](/posts/mcp-autorizacion-escritura-simulada-permisos). Usaremos el SDK v1 fijado en el laboratorio y distinguiremos lo que describe la especificación de lo que observamos en nuestra implementación concreta.

## Tres niveles que conviene separar

```text
Cliente solicita una tool
          │
          ├── la llamada falla / excepción ──► call_failed en el ejemplo
          │
          └── llega un resultado MCP
                    │
                    ├── isError: true ───────► tool_error
                    │
                    └── sin error marcado ───► interpretar contenido
                                                  │
                                      open, not_found u otro estado
```

La [especificación de tools MCP 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) distingue errores de protocolo JSON-RPC de errores comunicados en un resultado de herramienta con `isError: true`. Además, una herramienta puede devolver contenido que exprese un estado de negocio, como `not_found`, sin marcarlo necesariamente como error de herramienta. El significado exacto depende del contrato de esa tool.

Una excepción del cliente tampoco identifica automáticamente la causa: podría corresponder a una respuesta de protocolo, una conexión cerrada, un timeout u otro fallo de la integración. Nuestro helper la resume como `call_failed`; una aplicación real necesitaría clasificar y registrar esos fallos con más detalle, sin exponer información sensible.

## Qué devuelve nuestro servidor de ejemplo

En el servidor de lectura de la [primera entrega](/posts/mcp-host-cliente-servidor-descubrimiento-stdio), una consulta de `F-01` devuelve contenido JSON con estado `open`. Una consulta de `F-99` devuelve `{"status":"not_found"}` **sin** marcar `isError`.

El clasificador que construiremos llama `ok` a ambos resultados porque la herramienta no marcó un error MCP. Eso no significa que haya encontrado ambas facturas. La aplicación todavía debe interpretar el contenido de negocio.

El servidor de [autorización simulada](/posts/mcp-autorizacion-escritura-simulada-permisos) toma otra decisión: devuelve `isError: true` para estados como `forbidden`, `not_found` o `conflict`. Ambos comportamientos ilustran por qué un cliente necesita conocer el contrato del servidor y no inferir la semántica de negocio solo a partir de una bandera.

## Un detalle observado del SDK y la especificación

La especificación citada enumera una herramienta desconocida como ejemplo de error de protocolo. Al probar **nuestro servidor local con `@modelcontextprotocol/sdk` 1.32.2**, observamos que tanto una tool inexistente como un argumento de tipo incorrecto llegaron al cliente como resultados con `isError: true`.

Una inspección de los mensajes `stdio` confirmó que, para esa llamada a una tool inexistente, el servidor envió un `result` con `isError: true`; el texto incluía `MCP error -32602`. No debemos tomar ese número dentro de una cadena como si fuera automáticamente el campo `error.code` de una respuesta JSON-RPC.

En cambio, al enviar el método JSON-RPC inexistente `lab/unknown` en la [traza anterior](/posts/mcp-json-rpc-inicializacion-ids-errores), el servidor devolvió una respuesta con el campo `error` y código `-32601`. Son dos solicitudes diferentes y dos formas observadas con esta versión. Antes de depender de una clasificación concreta, comprueba la versión y el comportamiento del servidor y cliente que realmente utilizas.

## Clasificar sin convertir fallos en éxito

El archivo [error-handling.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/error-handling.mjs) añade una capa mínima alrededor del cliente del SDK:

```javascript
// Minimal classification for this lab; the SDK remains responsible for MCP parsing.
export async function callToolSafely(client, name, args) {
  let result;
  try {
    result = await client.callTool({name, arguments: args});
  } catch {
    return {status: 'call_failed'};
  }
  if (result === null || typeof result !== 'object' || !Array.isArray(result.content)
      || (result.isError !== undefined && typeof result.isError !== 'boolean')) {
    return {status: 'invalid_result'};
  }
  if (result.isError === true) return {status: 'tool_error', content: result.content};
  return {status: 'ok', content: result.content};
}
```

El helper no reintenta la llamada ni decide si una operación con efectos se ejecutó. Si el cliente lanza una excepción, devuelve `call_failed` sin copiar el mensaje de la excepción a la respuesta. Si recibe una forma que no reconoce, devuelve `invalid_result`.

La comprobación de forma es limitada: solo comprueba que `content` sea un array y que `isError`, si existe, sea booleano. No valida cada bloque de contenido, su tamaño ni el esquema de salida de una tool específica. El SDK sigue procesando el protocolo y la aplicación debe validar el contenido relevante antes de usarlo.

El helper conserva `content` tanto en `ok` como en `tool_error`. En una integración real ese contenido puede contener datos privados, errores internos o instrucciones no confiables. Antes de mostrarlo al usuario o enviarlo a un modelo, aplica las reglas de acceso, filtrado y tamaño que correspondan; no asumas que todo texto devuelto por una tool es seguro.

## Interpretar el contrato de la factura requiere otra comprobación

El laboratorio incluye [readInvoiceStatus](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/invoice-result.mjs), específico para el servidor ficticio por stdio. Primero llama a `callToolSafely`. Solo si recibe `ok` examina el contenido: exige un bloque de texto, limita su tamaño, intenta parsear JSON y reconoce las dos formas que devuelve ese servidor.

`{"status":"not_found"}` se convierte en `not_found`. Para devolver `open`, exige además que `invoice_id` coincida con el identificador solicitado. Un error de tool, una excepción, JSON malformado, un campo extra o una factura distinta producen `unavailable`, no una factura abierta. El resultado público no copia el texto de error de la herramienta.

Es un contrato educativo para dos estados, no un parser MCP general ni una implementación de autorización. Usa `JSON.parse`, que no detecta claves duplicadas una vez parseadas; una integración que deba rechazarlas necesitará un parser adecuado. También debe definir límites, esquemas y tratamiento de contenido según su servidor real.

## Ejecutar las pruebas del cliente

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Node 24.19 o posterior:

```bash
pnpm install --filter @luisrc-examples/mcp-foundations
pnpm --filter @luisrc-examples/mcp-foundations test
```

Las [pruebas de errores](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/error-handling.test.mjs) inician el servidor local por `stdio` y comprueban una factura encontrada, una ausencia de negocio, un argumento inválido y una tool inexistente. También usan clientes simulados para verificar que una excepción o un resultado con forma incorrecta no se conviertan en `ok`.

En la ejecución local pasaron **ocho pruebas de integración y unidad** del laboratorio MCP completo. La prueba del método JSON-RPC inexistente está en [lifecycle.test.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/lifecycle.test.mjs). Estas pruebas no cubren todos los errores del SDK, otros servidores, concurrencia, reconexión ni las consecuencias de reintentar una escritura.

## Qué hacer antes de reintentar

La categoría por sí sola no basta para decidir un reintento. Un argumento inválido normalmente requiere corregir la solicitud, no repetirla sin cambios. Una desconexión durante una lectura puede admitir un nuevo intento bajo un presupuesto. Una desconexión durante una escritura puede dejar el resultado incierto: la operación podría haberse aplicado aunque la respuesta no llegara.

Define la política en función del contrato de cada operación y conserva los intentos relevantes para el diagnóstico. La [entrega sobre timeouts y reintentos](/posts/agentes-timeout-cancelacion-reintentos-lectura) muestra por qué un timeout local no demuestra que una operación remota no haya ocurrido.

## Ejercicio: separa el estado de negocio

Ejecuta [las pruebas del intérprete](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mcp-foundations/tests/invoice-result.test.mjs). Comprueba que `get_invoice` devuelve `not_found` para `F-99`, `open` para `F-01` y `unavailable` para contenido inválido o para una llamada que falla.

El ejercicio termina cuando ningún `tool_error`, `call_failed` o `invalid_result` se presenta como una factura abierta. No envíes el texto de error sin revisar a otro componente solo porque llegó dentro de una respuesta MCP.

## Referencias

- [MCP 2025-11-25: errores de tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#error-handling), consultado el 24 de noviembre de 2026.
- [MCP 2025-11-25: mensajes del protocolo base](https://modelcontextprotocol.io/specification/2025-11-25/basic/index), consultado el 24 de noviembre de 2026.
- [JSON-RPC 2.0](https://www.jsonrpc.org/specification), consultado el 24 de noviembre de 2026.
- [SDK TypeScript oficial de MCP](https://github.com/modelcontextprotocol/typescript-sdk), consultado el 24 de noviembre de 2026.
