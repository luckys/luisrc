---
id: P014-UNIONS
title: 'Uniones discriminadas en TypeScript: representar estados sin mezclar sus datos'
published: 2026-12-06T12:00:00Z
locale: es
translationKey: typescript-discriminated-unions-business-states
slug: typescript-uniones-discriminadas-estados-negocio
draft: true
status: draft
level: intermedio
prerequisites: [P012-STATE]
description: 'Modela las variantes de un pago ficticio con uniones discriminadas y comprueba que cada estado tenga los datos que necesita.'
author: 'Luis Ramírez Calle'
series: 'TypeScript y tipos seguros'
tags: [typescript, fundamentos, tipos]
---

Un pago aparece como confirmado, pero no tiene referencia. Si el tipo permite que `status`, `reference` y `reason` se combinen libremente como propiedades opcionales, el compilador no puede distinguir esa situación de una confirmación bien formada.

Una **unión discriminada** agrupa variantes alrededor de una propiedad común, por ejemplo `status`. Así podemos expresar qué datos corresponden a cada estado y hacer que TypeScript compruebe las ramas que manejamos. El ejemplo es ficticio: describe datos de un pago, no una integración con un proveedor.

## El problema de agrupar todos los campos como opcionales

Considera este tipo:

```ts
type LoosePayment = {
  status: 'pending' | 'confirmed' | 'failed';
  reference?: string;
  reason?: string;
};
```

Permite `{ status: 'confirmed' }` y también `{ status: 'pending', reason: 'rechazado' }`. El compilador no sabe que una referencia pertenece a la confirmación ni que un motivo corresponde al fallo. Podríamos añadir comprobaciones en cada uso, pero el tipo seguiría sin comunicar esa relación.

## Una variante por estado

Podemos representar la relación mediante una unión:

```ts
type Payment =
  | { status: 'pending'; id: string }
  | { status: 'confirmed'; id: string; reference: string }
  | { status: 'failed'; id: string; reason: string };
```

```text
                  ┌── pending   ──> id
Payment ── status ├── confirmed ──> id + reference
                  └── failed    ──> id + reason
```

Cuando `status` es `confirmed`, TypeScript sabe que esa variante incluye `reference`. El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/typescript-payment/src/payment.ts) añade un importe y una divisa comunes, y obtiene el tipo a partir de un esquema de validación que explicaremos en la siguiente entrega.

El sistema de tipos de TypeScript es estructural. Estas variantes impiden ciertos errores en código comprobado, pero no garantizan por sí solas que todos los datos externos sean válidos ni que no existan propiedades adicionales en cualquier circunstancia. Las aserciones y `any` también pueden eludir la comprobación.

## Narrowing: comprobar el estado para acceder a sus datos

```ts
function describe(payment: Payment): string {
  switch (payment.status) {
    case 'pending': return `Pendiente: ${payment.id}`;
    case 'confirmed': return `Confirmado: ${payment.reference}`;
    case 'failed': return `Fallido: ${payment.reason}`;
    default: return assertNever(payment);
  }
}

function assertNever(value: never): never {
  throw new Error(`Estado no contemplado: ${String(value)}`);
}
```

La comparación con cada literal reduce las posibilidades de `payment`: eso se llama **narrowing**. Si añadimos una variante a `Payment` y olvidamos tratarla, `payment` deja de ser `never` en el caso final y la comprobación de tipos falla. Esto ayuda a detectar una rama olvidada durante el desarrollo; el `throw` también proporciona una respuesta defensiva si llega un valor inesperado por una vía que eludió los tipos.

`never` representa valores que el análisis de tipos considera imposibles en ese punto. No verifica que una transición de `pending` a `confirmed` esté autorizada ni que el proveedor haya confirmado realmente el pago: esas son otras reglas y necesitan sus propias comprobaciones.

## Comprobar el ejemplo

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/typescript-payment
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace test
```

Con TypeScript 5.9.2 en modo estricto, el laboratorio compila ejemplos válidos y utiliza `@ts-expect-error` para comprobar que se rechaza una confirmación sin referencia. También ejecuta pruebas de validación con Zod. Las dos pruebas de ejecución pasaron localmente; no hay red, persistencia ni movimientos de dinero.

Como ejercicio, añade un estado `cancelled` al esquema del laboratorio y observa qué ocurre con `assertNever` antes de actualizar `describe`. En la [siguiente entrega](/posts/typescript-unknown-zod-validacion-runtime) veremos por qué sigue siendo necesario comprobar los datos que llegan desde fuera. La [documentación de narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) explica uniones discriminadas y exhaustividad con más detalle.
