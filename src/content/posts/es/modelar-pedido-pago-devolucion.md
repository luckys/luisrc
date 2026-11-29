---
id: DOMAIN-ORDER-RETURN-CASE
title: 'Modelar pedidos, pagos y devoluciones: un caso de dominio paso a paso'
published: 2026-10-20T09:07:30Z
locale: es
translationKey: domain-order-payment-return-case
slug: modelar-pedido-pago-devolucion
draft: true
status: draft
level: intermedio
prerequisites: [P044, DOMAIN-VALUES, DOMAIN-AGGREGATES, DOMAIN-SERVICES]
description: 'Conecta entidades, objetos de valor, agregados y políticas con un ejemplo verificable de pedido, pago y reserva de devolución.'
author: 'Luis Ramírez Calle'
series: 'Modelar el dominio y comunicar la arquitectura'
tags: ['ddd', 'dominio', 'agregados', 'devoluciones', 'testing']
---

Una persona solicita devolver parte de un pedido. El equipo de atención quiere saber si sigue dentro de plazo; el equipo de pagos necesita asegurarse de que las devoluciones no superen lo cobrado. Ambas preguntas forman parte de la misma solicitud, pero no describen la misma regla.

En esta entrega reunimos los conceptos de la serie: [lenguaje y contextos](/posts/ddd-lenguaje-bounded-contexts), [objetos de valor](/posts/value-objects-igualdad-inmutabilidad), [agregados](/posts/value-objects-agregados-invariantes) y [políticas de dominio](/posts/domain-services-politicas-negocio). El caso es ficticio y su implementación vive en memoria.

## Antes del código, acuerda las palabras

| Término | Significado en este ejercicio |
| --- | --- |
| Pedido | Compra identificada con un total y un instante de entrega. |
| Pago capturado | Registro local cuyo importe se considera previamente capturado para el experimento. |
| Solicitud de devolución | Petición de reservar una cantidad de un pago relacionado con el pedido. |
| Reserva de devolución | Cantidad apartada del saldo capturado; todavía no es un reembolso ejecutado. |

La diferencia entre «reservada» y «reembolsada» importa. Una reserva interna no demuestra que un proveedor haya devuelto dinero. Tampoco asumimos que el total del pedido y la captura siempre coincidan: el ejercicio permite representarlos por separado y no comprueba esa relación.

Para simplificar, trabajamos solo con EUR y céntimos enteros positivos. La devolución se permite hasta **30 períodos exactos de 24 horas** después de la entrega, incluido el límite. No es una regla legal ni una política de días de calendario.

## Cada modelo responde a una pregunta

El pedido aporta su identidad y el instante de entrega. La política de devolución usa esa fecha y un instante recibido como argumento para decidir si el plazo sigue abierto. El pago protege una regla distinta: la suma reservada no puede superar su importe capturado.

<img src="/assets/visuals/domain-design/pedido-pago-devolucion.svg" alt="La solicitud comprueba la fecha de entrega del pedido y pide al pago reservar un importe, sin afirmar que exista un reembolso externo." width="1040" height="305" loading="lazy" style="width:100%;height:auto" />

Estos son **límites de modelo** para razonar sobre el ejemplo. No hemos desplegado tres servicios ni demostrado que tres equipos deban apropiarse de ellos. Un bounded context delimita el significado coherente de un modelo; puede implementarse de varias formas. [Bounded Context](https://martinfowler.com/bliki/BoundedContext.html).

## Money protege la representación

Un importe en céntimos no debería aceptar `-1`, `1.5` ni una moneda que el ejercicio no contempla. El objeto de valor valida esos datos al construirse:

```js
export class Money {
  constructor(minor, currency = 'EUR') {
    if (!Number.isSafeInteger(minor) || minor <= 0 || currency !== 'EUR') {
      throw new Error('invalid money')
    }
    this.minor = minor
    this.currency = currency
    Object.freeze(this)
  }
}
```

Es inmutable para sus campos públicos y evita fracciones de céntimo en esta frontera. No implementa conversión de moneda, redondeo de impuestos ni todos los tipos de importe que podría necesitar un sistema real. En particular, aquí cero no es un valor permitido.

## El pago protege el límite de reservas

El agregado `Payment` mantiene el importe capturado, los identificadores ya utilizados y el total reservado. La regla se evalúa antes de modificar el estado:

```js
reserveRefund(id, amount) {
  validId(id)
  if (!(amount instanceof Money) || amount.currency !== this.captured.currency) {
    throw new Error('invalid refund amount')
  }
  if (this.#refunds.has(id)) throw new Error('duplicate refund')
  if (amount.minor > this.captured.minor - this.#reserved) {
    throw new Error('refund exceeds captured amount')
  }

  this.#refunds.set(id, amount.minor)
  this.#reserved += amount.minor
  return Object.freeze({
    type: 'RefundReserved', paymentId: this.id,
    refundId: id, amountMinor: amount.minor,
  })
}
```

Si la captura es de 10 000 céntimos, reservar primero 4000 y después 6000 está permitido. Intentar reservar 6001 después de los primeros 4000 se rechaza sin modificar el estado. El identificador repetido también se rechaza; **no** implementamos aquí una respuesta idempotente que devuelva el resultado anterior.

El objeto devuelto describe una reserva realizada en memoria. Todavía no es un evento persistido ni entregado a otro proceso. Para estudiar esa diferencia, sigue con [eventos de dominio y confirmación](/posts/domain-events-hechos-confirmacion).

## El caso de uso conecta las decisiones

La función que recibe la solicitud comprueba que el pago pertenece al pedido y que la fecha está dentro del plazo. Solo entonces pide al pago que reserve el importe:

```js
export function requestReturn({ order, payment, refundId, amount, now }) {
  if (!(order instanceof Order) || !(payment instanceof Payment)
      || payment.orderId !== order.id) {
    throw new Error('payment does not belong to order')
  }
  if (!Number.isSafeInteger(now) || now < order.deliveredAt
      || now - order.deliveredAt > 30 * DAY_MS) {
    throw new Error('outside return window')
  }
  return payment.reserveRefund(refundId, amount)
}
```

Pasar `now` permite probar el instante exacto sin depender del reloj de la máquina. No significa que una API de producción deba confiar en la fecha enviada por el cliente: la frontera tendría que obtenerla de una fuente apropiada y validar permisos y entradas.

## Ejecuta los casos y observa sus límites

El [código completo y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/domain-order-returns) están en el repositorio de ejemplos:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/domain-order-returns
node --test domain.test.mjs
```

Las pruebas comprueban una reserva en el instante límite, el rechazo un milisegundo después, IDs duplicados, importes excesivos y una referencia a otro pedido. También verifican que los rechazos no cambien la cantidad reservada.

El ejemplo ejecuta operaciones secuenciales sobre una instancia en un proceso. No demuestra que dos servidores puedan reservar a la vez sin superar el límite. Al guardar el agregado en una base real habría que diseñar y probar una transacción, bloqueo o control de versión apropiados. Tampoco hay autorización, inspección de productos, reembolsos externos ni recuperación tras una caída.

## La siguiente conversación con negocio

Antes de ampliar el modelo preguntaríamos: ¿se pueden devolver productos por separado?, ¿qué ocurre si una reserva caduca?, ¿se permiten varias capturas por pedido?, ¿qué identifica una solicitud repetida? Las respuestas podrían cambiar el agregado o añadir otros casos de uso.

El objetivo del modelo no es poner nombres de DDD a cada clase. Es hacer visibles las reglas y sus límites para que quienes conocen el negocio y quienes construyen el software puedan revisarlos juntos.

## Referencias

- [Martin Fowler: Bounded Context](https://martinfowler.com/bliki/BoundedContext.html).
- [Martin Fowler: DDD Aggregate](https://martinfowler.com/bliki/DDD_Aggregate.html).
- [Martin Fowler: Domain Event](https://martinfowler.com/eaaDev/DomainEvent.html).
