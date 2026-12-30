---
id: "PS05-DOMAIN"
title: "PaySafe: modelar un pago cuando su resultado todavía no se conoce"
published: "2026-12-18T13:00:00Z"
locale: "es"
translationKey: "paysafe-payment-domain-state-machine"
slug: "paysafe-dominio-pagos-maquina-estados"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PS02-INTEGRITY", "PS04-RACES"]
description: "Diseña una máquina de estados de pagos, distingue intentos y resultados inciertos, y prueba sus reglas sin base de datos."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["ddd", "pagos", "maquinas de estados", "modelado"]
---

Un pago aparece como completado. Unos segundos después llega una notificación anterior que dice que estaba en proceso y la aplicación sobrescribe el estado. La base de datos aceptó la escritura, pero el sistema acaba de perder información que ya conocía.

En [PS04](/posts/paysafe-condiciones-carrera-concurrencia) usamos una versión para detectar escrituras concurrentes. Esa versión no sabe qué cambios tienen sentido. Una máquina de estados puede expresar las reglas de un modelo concreto y rechazar un evento tardío; para convertirla en una garantía del producto todavía hay que conectarla a la persistencia y comprobar de dónde vienen los eventos.

PaySafe es un proyecto didáctico. No procesa cobros, no integra un PSP y los estados de este artículo son decisiones del laboratorio, no una descripción universal de los sistemas de pago.

## El vocabulario: pedido, pago, intento y proveedor

Antes de escribir condiciones conviene acordar de qué hablamos:

- **Pedido:** acuerdo comercial sobre lo que se compra y su importe. Puede existir aunque todavía no se haya pagado.
- **Pago:** operación local que representa la intención y el resultado que conoce la aplicación para un pedido. No es lo mismo que el pedido.
- **Intento de pago:** una ejecución concreta asociada al pago, por ejemplo una solicitud a un proveedor. Un pago puede necesitar varios intentos según las reglas del producto.
- **Proveedor o PSP:** sistema externo que ejecuta o coordina operaciones de pago. Su estado tiene su propio ciclo de vida.
- **Notificación:** mensaje que informa de un hecho según el proveedor. Puede llegar tarde, repetido o sin orden; antes de confiar en él hay que verificar su origen y asociarlo a la operación correcta.

Cada identidad responde a una pregunta distinta. El ID de pedido identifica la compra; el ID de pago, nuestra operación; el ID de intento, una ejecución; la referencia externa, una operación en un proveedor y cuenta concretos. Una clave de idempotencia identifica una intención repetible dentro de un ámbito y periodo definidos. Usar la misma cadena para todas oculta relaciones y puede causar colisiones o reconciliaciones equivocadas.

## Valores, entidades y límites de consistencia

Una **entidad** conserva identidad mientras cambia: dos intentos con importes iguales siguen siendo intentos distintos. Un **objeto de valor** se compara por su contenido. `Money` en nuestro laboratorio agrupa unidades menores enteras y moneda, y limita la cantidad al rango no negativo de `bigint` de PostgreSQL. Como vimos en [PS02](/posts/paysafe-integridad-constraints-dinero), tres letras mayúsculas solo validan la forma: no comprueban que una moneda exista ni cuál sea su escala. La referencia externa también necesitaría validación y un ámbito explícito por proveedor y cuenta.

Un **agregado** es un límite alrededor de reglas que deben mantenerse al cambiar el modelo, con una raíz a través de la que se coordinan esos cambios. [Martin Fowler describe el patrón](https://martinfowler.com/bliki/DDD_Aggregate.html) como una unidad de objetos de dominio con una raíz responsable de su integridad. En PaySafe podríamos usar `Payment` como raíz de su ciclo de vida local y referenciar pedido e intentos mediante identificadores; no hay una única frontera correcta para todos los negocios.

Si dos cambios locales deben ser inseparables, el diseño de persistencia debe protegerlos con una transacción e invariantes adecuadas. La confirmación del proveedor sucede fuera de esa transacción: no podemos hacer atómica una llamada de red simplemente agrupando objetos en memoria. Tampoco demuestra la máquina pura que el importe del pago coincida con el pedido o que solo exista un intento activo.

## Una máquina de estados pequeña y explícita

La máquina del laboratorio recibe el estado local actual y un evento ya interpretado por el llamador. Devuelve un estado nuevo, una repetición sin cambio o un rechazo. No llama al proveedor ni verifica que el emisor esté autorizado.

![Estados de pago y sus transiciones permitidas en el modelo didáctico](/assets/visuals/paysafe/ps05-estados.svg)

| Estado actual | Evento y origen esperado | Estado siguiente | Decisión |
| --- | --- | --- | --- |
| `created` | `start`, aplicación | `processing` | cambia |
| `created` | `cancel`, aplicación autorizada | `cancelled` | cambia |
| `processing` | `confirmed_success`, resultado externo verificado | `succeeded` | cambia |
| `processing` | `confirmed_failure`, resultado externo verificado | `failed` | cambia |
| `processing` | `outcome_unknown`, aplicación | `requires_reconciliation` | cambia |
| `requires_reconciliation` | resultado confirmado tras reconciliar | `succeeded` o `failed` | cambia |
| `succeeded` o `failed` | mismo resultado confirmado | mismo estado | sin cambio |
| `cancelled` | `cancel` | `cancelled` | sin cambio |

Cualquier otra combinación se rechaza y conserva el estado. En particular, `succeeded` seguido de un fallo tardío no vuelve a `failed`. La repetición de un mismo resultado terminal es una operación sin cambio sobre el estado, pero **eso no demuestra que dos mensajes sean el mismo evento**. Necesitaríamos identidad, almacenamiento y reglas de deduplicación para decidirlo.

`requires_reconciliation` significa que la aplicación carece de evidencia suficiente para decidir el resultado. Una pérdida de respuesta no prueba que el proveedor haya rechazado la operación. El paso a un estado confirmado exige evidencia posterior; el laboratorio todavía no implementa esa consulta ni un procedimiento operativo de reconciliación.

El modelo considera `failed` terminal para mantener el ejercicio acotado. Un producto real puede permitir nuevos intentos y necesitar estados adicionales para autorización, captura parcial, disputas o devolución. Por ejemplo, el [ciclo de PaymentIntent de Stripe](https://docs.stripe.com/payments/paymentintents/lifecycle) distingue estados propios y puede volver a solicitar un método de pago tras un intento fallido. No se debe traducir automáticamente ese ciclo al nuestro ni suponer que otro PSP funciona igual.

## De la regla a una función comprobable

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe/packages/domain/src/payment-state-machine.ts) enumera los estados y eventos y mantiene las aristas permitidas en una tabla. La función devuelve un resultado discriminado:

```ts
const first = transitionPayment('processing', 'confirmed_success');
// { kind: 'changed', status: 'succeeded' }

const late = transitionPayment(first.status, 'confirmed_failure');
// { kind: 'rejected', status: 'succeeded' }
```

La tabla también rechaza estados o eventos desconocidos en ejecución, porque los tipos TypeScript no validan por sí mismos los datos que llegan desde una base de datos o la red. Las pruebas recorren las 30 combinaciones de seis estados y cinco eventos, comprueban las diez aristas admitidas y verifican explícitamente un resultado tardío contradictorio y la resolución de incertidumbre.

La función no sabe si un evento es auténtico ni si pertenece a ese pago. `confirmed_success` significa «el llamador afirma que ya ha comprobado este resultado», no «la función ha contactado al proveedor». En una integración real, autenticación, correlación, validación de importe y moneda, almacenamiento del evento y política de errores necesitan su propio diseño.

## Cómo se uniría al control de concurrencia

Una secuencia posible para un cambio local es cargar el pago y su versión, validar y correlacionar el evento, calcular la transición y guardar el nuevo estado con un `UPDATE ... WHERE version = ...`. Si otra operación gana primero, el llamador debe releer y volver a evaluar el evento sobre el estado actual. No conviene aplicar directamente una decisión calculada con una versión antigua.

El `UPDATE` de PS04 es deliberadamente genérico y acepta un estado como texto: **todavía no usa esta máquina de estados**. Las pruebas de ambas piezas por separado no prueban que el sistema completo las aplique conjuntamente. Para alcanzar esa garantía hará falta un caso de uso y persistencia que unan validación, control de versión y registro de lo sucedido, además de pruebas de integración concurrentes.

Un **evento de dominio** representa algo que ocurrió dentro del modelo; un **evento de integración** es un mensaje publicado para otros sistemas bajo un contrato explícito. Sus contenidos, consumidores y garantías pueden ser distintos. Una futura outbox podría registrar la intención de publicación en la misma transacción que el estado local, pero no está implementada aquí ni convierte la entrega externa en exactamente una vez.

## Ejecutar las pruebas sin infraestructura

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe):

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
pnpm --filter @luisrc-examples/paysafe test:ps05
```

Las pruebas de PS05 no necesitan PostgreSQL ni acceso a red. Revisa la [tabla de transiciones](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/docs/state-machine.md) y añade una situación de tu propio dominio: ¿es realmente una transición, una repetición o un conflicto que necesita revisión? En la siguiente entrega queda otra pregunta: si el cliente envía dos veces la misma petición, ¿cómo reconocemos que se refiere a la misma operación?
