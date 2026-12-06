---
id: P014-VALIDATION
title: 'TypeScript y datos externos: de unknown a un valor validado con Zod'
published: 2026-12-06T12:01:00Z
locale: es
translationKey: typescript-unknown-zod-runtime-validation
slug: typescript-unknown-zod-validacion-runtime
draft: true
status: draft
level: intermedio
prerequisites: [P014-UNIONS]
description: 'Valida las variantes de un pago ficticio en runtime y distingue la protección del compilador de los datos que llegan por una frontera externa.'
author: 'Luis Ramírez Calle'
series: 'TypeScript y tipos seguros'
tags: [typescript, validacion, zod]
---

Una API devuelve `{ "status": "confirmed" }` sin referencia. Aunque nuestra aplicación haya declarado un tipo `Payment` que exige esa propiedad, la respuesta sigue siendo un dato externo: una anotación no modifica ni valida el JSON recibido.

En la [entrega anterior](/posts/typescript-uniones-discriminadas-estados-negocio) representamos los estados de un pago ficticio. Ahora construiremos una frontera que comprueba la forma y los valores antes de usarlos como `Payment`.

## Qué aporta unknown

`unknown` significa que todavía no sabemos qué operaciones son seguras sobre un valor. Nos obliga a comprobarlo o transformarlo antes de tratarlo como un tipo concreto:

```ts
const external: unknown = JSON.parse('{"status":"confirmed"}');
// const payment: Payment = external; // error de tipos
```

`JSON.parse` puede lanzar si el texto no es JSON válido y su tipo habitual en TypeScript es `any`; asignarlo a `unknown` evita propagar esa falta de comprobación. Tampoco convierte mágicamente el contenido en válido. Una aserción como `external as Payment` le indica al compilador que confíe en nosotros, pero no inspecciona el valor en ejecución.

```text
texto JSON ── parsear ──> unknown ── validar esquema ──> Payment
                 │                        │
            error de sintaxis       error de datos
```

Estas dos clases de fallo pueden necesitar respuestas distintas. El laboratorio recibe un valor ya parseado y prueba el esquema; no implementa un endpoint HTTP ni una política de errores públicos.

## Un esquema para las variantes

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/typescript-payment/src/payment.ts) usa Zod 4.6.7. `strictObject` rechaza propiedades no declaradas en cada variante:

```ts
import { z } from 'zod';

const amount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const common = { id: z.string().min(1), amountCents: amount, currency: z.literal('EUR') };
const paymentSchema = z.discriminatedUnion('status', [
  z.strictObject({ ...common, status: z.literal('pending') }),
  z.strictObject({ ...common, status: z.literal('confirmed'), reference: z.string().min(1) }),
  z.strictObject({ ...common, status: z.literal('failed'), reason: z.string().min(1) }),
]);

type Payment = z.infer<typeof paymentSchema>;
function parsePayment(value: unknown): Payment {
  return paymentSchema.parse(value);
}
```

El esquema exige un identificador no vacío, un importe positivo expresado en céntimos enteros seguros y la divisa `EUR`. `reference` solo se admite en la variante confirmada y `reason` en la fallida. Esas son reglas elegidas para el ejemplo, no un formato universal de pagos. La inferencia deriva el tipo a partir del esquema y reduce la duplicación, pero el tipo `number` resultante no expresa por sí solo todos los límites numéricos comprobados en runtime.

`parse` devuelve el valor validado o lanza un error. Cuando es preferible tratar el resultado sin excepciones, Zod ofrece `safeParse`, con un resultado discriminado por `success`. Consulta la [documentación básica de Zod](https://zod.dev/basics) para ambas opciones.

## Qué se ha comprobado y qué no

Con Node.js 24.19 o posterior y pnpm 12.8.1:

```bash
cd packages/typescript-payment
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace test
```

La compilación estricta verifica ejemplos de tipos, y las dos pruebas de ejecución aceptan las tres variantes válidas y rechazan varias entradas inválidas: campos ausentes o adicionales, importes no válidos, otra divisa y un estado desconocido. El esquema valida la forma y las restricciones especificadas; no confirma la identidad de quien envía los datos, no verifica una transacción con un proveedor y no aplica reglas de autorización.

Como ejercicio, cambia una respuesta válida para incluir una propiedad desconocida y observa el error. Después decide si una API concreta debería rechazar ese campo o admitirlo por compatibilidad: esa decisión pertenece al contrato, no al tipo estático por sí solo.
