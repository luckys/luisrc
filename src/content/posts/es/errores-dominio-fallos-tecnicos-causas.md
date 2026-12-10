---
id: P019-ERROR-BOUNDARIES
title: 'No hay stock o la base de datos no responde: dos fallos que necesitan respuestas distintas'
published: 2026-12-07T21:00:00Z
locale: es
translationKey: domain-errors-technical-failures-causes
slug: errores-dominio-fallos-tecnicos-causas
draft: true
status: draft
level: intermedio
prerequisites: []
description: 'Distingue decisiones de negocio de fallos técnicos, conserva sus causas y construye respuestas públicas sin filtrar detalles internos.'
author: 'Luis Ramírez Calle'
series: 'Diseño y tratamiento de errores'
tags: [errores, arquitectura, backend, contratos]
---

Una persona intenta pedir tres unidades y solo quedan dos. La aplicación puede comunicarle que no hay existencias suficientes. Pero si la base de datos no responde, la aplicación no sabe cuántas quedan: decir «sin stock» sería una conclusión inventada.

Ambas situaciones impiden completar la operación, pero necesitan decisiones distintas. El problema no se resuelve simplemente eligiendo entre excepciones y objetos `Result`: primero hay que decidir **qué sabemos**, quién puede actuar y qué información debe cruzar cada frontera.

## El resultado comunica una decisión; el fallo conserva lo que no sabemos

En el caso de las existencias podemos separar tres situaciones:

| Situación | Qué sabemos | Qué puede hacer el consumidor |
| --- | --- | --- |
| La cantidad solicitada está disponible | La comprobación de este ejemplo ha pasado | Continuar según el contrato de la operación |
| Hay menos unidades de las solicitadas | La regla de negocio rechaza esa cantidad | Cambiar la solicitud o esperar a que cambie el stock |
| No se puede consultar el inventario | No conocemos el stock actual | Mostrar una indisponibilidad y aplicar la política de recuperación acordada |

Una respuesta esperada de negocio puede representarse como un valor explícito. Una excepción puede transportar un fallo técnico y su causa. Esa es una elección de diseño, no una regla universal: un equipo puede usar resultados para ambos casos o excepciones para algunas decisiones esperadas. Lo importante es que el contrato diferencie las situaciones y no convierta un fallo desconocido en una certeza falsa.

```text
lectura de inventario ── éxito ──> regla de stock ──> resultado de negocio
          │
          └── fallo técnico ──> error con causa ──> respuesta pública segura
```

## Separar la decisión de la lectura técnica

El [ejemplo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/error-boundaries/errors.mjs) utiliza JavaScript para que se pueda ejecutar sin dependencias. El principio también se puede aplicar en otros lenguajes y estilos de arquitectura.

```js
export class InventoryUnavailable extends Error {
  constructor(cause) {
    super('Inventory unavailable', { cause });
    this.name = 'InventoryUnavailable';
  }
}

// quantity y available ya se han validado antes de llegar aquí.
export function evaluateOrder(quantity, available) {
  return quantity > available
    ? { kind: 'insufficient_stock' }
    : { kind: 'accepted' };
}

export async function readStock(read) {
  try {
    return await read();
  } catch (error) {
    if (error?.code === 'ECONNREFUSED') {
      throw new InventoryUnavailable(error);
    }
    throw error;
  }
}
```

`evaluateOrder` no consulta la base de datos ni reserva unidades. Recibe dos números que, para este ejemplo, se consideran validados y devuelve la decisión. `readStock` representa una frontera con una dependencia: reconoce un código simulado y crea un error de disponibilidad con la excepción original como `cause`.

La causa permite que una capa de diagnóstico autorizada investigue el fallo sin obligar al consumidor público a conocer el driver o la dirección del servidor. El ejemplo no registra automáticamente esa causa: los mensajes y objetos de error pueden contener datos sensibles y necesitan una política de diagnóstico y acceso adecuada.

La clasificación `ECONNREFUSED` es una simplificación para mostrar la frontera, no una lista completa de fallos recuperables. Si aparece otro error, se vuelve a lanzar. Por ejemplo, un `TypeError` causado por un bug no se convierte silenciosamente en «inventario no disponible».

## Una respuesta pública no necesita el mensaje interno

Una capa de presentación puede construir una respuesta a partir del resultado o del error clasificado:

```js
export function toResponse(outcome) {
  if (outcome.kind === 'accepted') {
    return { status: 200, body: { code: 'accepted' } };
  }
  if (outcome.kind === 'insufficient_stock') {
    return { status: 409, body: { code: 'insufficient_stock' } };
  }
  if (outcome.kind === 'technical_error' &&
      outcome.error instanceof InventoryUnavailable) {
    return { status: 503, body: { code: 'inventory_unavailable' } };
  }
  return { status: 500, body: { code: 'unexpected_error' } };
}
```

Aquí los estados y códigos son decisiones del ejemplo, no un catálogo universal. La función devuelve un objeto que representa una respuesta; no implementa un servidor HTTP ni serializa el error original. En una API real habría que documentar el contrato y asegurar que la respuesta y el diagnóstico se relacionan sin exponer información privada. El [artículo sobre logs y request IDs](/posts/errores-api-logs-request-id-diagnostico-seguro) desarrolla esa frontera.

Si la API utiliza **Problem Details**, [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html) recomienda diseñar sus detalles para el consumidor y advierte que no es un mecanismo para divulgar información interna de depuración.

## La recuperación depende del efecto, no solo del tipo de error

Una lectura rechazada antes de conectar puede ser candidata a reintento bajo una política con límites. Una operación de escritura que agotó el tiempo de espera plantea otra pregunta: ¿llegó a producirse el efecto? Repetirla sin conocer el resultado puede duplicarlo. El tipo de excepción no basta para decidir; hacen falta el contrato de la dependencia, una operación segura de repetir o un mecanismo de idempotencia y reconciliación.

Tampoco debe tratarse cualquier fallo como algo temporal. Si una entrada es inválida, repetirla sin modificarla no corrige el problema. Si existe un bug de programación, devolver siempre «servicio ocupado» oculta una señal que el equipo necesita investigar. El [análisis de resultados inciertos](/posts/idempotencia-reconciliacion-resultado-incierto) profundiza en estos casos.

## Qué comprueba el ejemplo

Desde la raíz del repositorio de ejemplos, con Node.js 20 o posterior:

```bash
node --test packages/error-boundaries/errors.test.mjs
```

Las cinco pruebas comprueban las dos decisiones de stock, la conservación de la causa, la propagación de un error no reconocido y dos respuestas públicas sin el mensaje privado. No prueban una base de datos, una reserva concurrente, reintentos, logs ni una API real. Una comprobación de disponibilidad aislada tampoco garantiza que las unidades sigan disponibles cuando se intente reservarlas: esa invariante necesita protección en la capa que realiza la escritura.

La siguiente entrega examina [qué ocurre cuando también falla la limpieza](/posts/errores-operacion-limpieza-doble-fallo).
