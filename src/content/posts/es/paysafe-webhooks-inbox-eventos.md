---
id: "PS08-WEBHOOKS"
title: "PaySafe: recibir webhooks sin confiar en el orden ni en una sola entrega"
published: "2026-12-21T13:00:00Z"
locale: "es"
translationKey: "paysafe-webhooks-inbox-events"
slug: "paysafe-webhooks-inbox-eventos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS05-DOMAIN", "PS07-PARTIAL-FAILURES"]
description: "Verifica bytes firmados, guarda una inbox y procesa notificaciones duplicadas o tardías con transacciones PostgreSQL."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["webhooks", "pagos", "postgresql", "seguridad", "eventos"]
---

La respuesta síncrona de un proveedor se perdió, pero minutos después llega una notificación de éxito. Llegan dos copias y, después, una notificación antigua dice que el pago seguía en proceso. Si actualizamos el estado directamente con cada mensaje, podemos ejecutar el mismo efecto dos veces o deshacer una decisión confirmada.

Un webhook es una petición entrante de otro sistema. Hay que autenticarla, relacionarla con la operación correcta y asumir que puede repetirse o llegar fuera de orden. Construiremos una **inbox** didáctica con PostgreSQL y un protocolo de firma ficticio. No es compatible con ningún PSP concreto ni procesa pagos reales.

## Primero verificar los bytes recibidos

La firma debe comprobarse sobre los datos que indica el contrato del proveedor. Si el proveedor firma el cuerpo original, analizar JSON y volver a serializarlo antes de verificar puede cambiar espacios, orden de campos o codificación. El laboratorio recibe un `Buffer`, limita su tamaño a 64 KiB y verifica antes de analizar el JSON.

El protocolo inventado calcula HMAC-SHA-256 sobre `timestamp + "." + cuerpo_crudo`; acepta un timestamp de diez dígitos dentro de una ventana de 300 segundos respecto al reloj facilitado. Después compara la firma con `timingSafeEqual`. El ID de evento está dentro del cuerpo firmado. La ventana limita antigüedad según ese reloj, pero no sustituye la deduplicación: una entrega válida todavía puede repetirse dentro de ella.

Este formato es solo una herramienta pedagógica. Para una integración real hay que usar la documentación y, cuando corresponda, la biblioteca oficial del proveedor: formato de cabecera, bytes firmados, relojes, rotación y tolerancia pueden diferir. [Stripe exige el cuerpo original para su verificación](https://docs.stripe.com/webhooks/signature); [GitHub documenta su propio esquema de firma y comparación](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries). No son protocolos intercambiables.

## Recibido no significa aplicado

![Un receptor verifica, guarda en la inbox y un trabajador aplica o rechaza el evento](/assets/visuals/paysafe/ps08-inbox.svg)

Después de verificar la firma y validar el esquema limitado del mensaje, el receptor inserta el evento en `incoming_events`, con una clave única `(provider, event_id)`. El proveedor lo aporta la configuración del receptor; no se confía en una cadena enviada dentro del cuerpo. El resultado `accepted` solo se devuelve tras completar el `INSERT` autoconfirmado.

En una API real, el adaptador podría responder `2xx` después de esa aceptación durable, sin esperar a que el trabajador termine, siempre que respete el contrato del proveedor y la configuración de durabilidad de la base. Si el almacenamiento falla, no se debe acusar recibo como si se hubiera guardado. **Aquí no hay servidor HTTP receptor ni se prueban códigos ACK**: las pruebas invocan la función de recepción directamente.

Una segunda entrega con el mismo proveedor, ID y contenido validado obtiene `duplicate`. Si reutiliza el ID con otro contenido, el laboratorio devuelve `conflict` para revisión y conserva la primera copia. Los cambios de espacios o el orden de claves JSON no cambian el contenido normalizado; la verificación de cada entrega sigue usando sus bytes originales. Un ID distinto puede representar un evento distinto aunque tenga el mismo resultado de negocio.

## Aplicar una transición en otra transacción

El trabajador busca el evento y bloquea su fila; luego busca y bloquea el pago que coincide en ID local, proveedor y referencia de operación externa. Utiliza la máquina de [PS05](/posts/paysafe-dominio-pagos-maquina-estados) y registra el resultado junto con la actualización del pago en una misma transacción:

| Resultado del trabajador | Significado en el laboratorio |
| --- | --- |
| `applied` | La transición cambió el estado y aumentó su versión |
| `unchanged` | Se admitió un resultado repetido que no cambia el estado |
| `rejected` | El evento no es válido desde el estado actual |
| `unmatched` | No se encontró un pago con esa correlación |
| `already_processed` | Otro trabajador ya completó ese evento |

Dos trabajadores que compiten por el mismo evento serializan el acceso mediante el bloqueo de la fila. Si la actualización del pago o del evento falla antes del commit, la transacción revierte ambas. Una prueba inyecta ese fallo, comprueba que el evento sigue pendiente y después lo procesa de nuevo. No se mata realmente un proceso ni se simula una pérdida de disco.

Un éxito seguido de un fallo o un evento `processing` tardío queda en `succeeded` y el evento tardío se registra como rechazado. Esta es una política del dominio ficticio, no una verdad universal: un proveedor podría comunicar reembolsos, disputas o correcciones que requieren otro modelo y un proceso de reconciliación. Una firma válida tampoco demuestra que el contenido pertenezca a la operación adecuada; por eso comprobamos la referencia externa además de la identidad local.

## Conectar la inbox con la outbox

Un [experimento adicional](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/inbox-outbox-flow.test.ts) activa la escritura de una outbox en el trabajador: la transición del pago, el resultado del evento entrante y el evento de salida se guardan en la misma transacción. Si falla la inserción de la outbox, se revierten los tres cambios. Un evento tardío rechazado no genera un evento de salida.

La prueba continúa con el relay de PS09 y el consumidor ficticio: tras una publicación duplicada se observa un único efecto local. Es un flujo de integración parcial, activado explícitamente en el laboratorio; el broker sigue siendo volátil y esa prueba no conecta la creación de PS06, el proveedor de PS07 ni el scanner de PS10. Un segundo recorrido conecta el proveedor y el scanner, como se explica en PS10.

## Duplicación, orden y recuperación son problemas distintos

La clave de evento evita volver a aplicar la **misma identidad** de evento dentro de su ámbito. No identifica automáticamente dos eventos diferentes que describen el mismo cambio y no resuelve el orden. Para eso hacen falta reglas de dominio, correlación y, en ocasiones, consultar al proveedor. Un timestamp de entrega no es necesariamente una versión del estado de negocio: úsalo como orden solo si el contrato lo garantiza.

El ejemplo marca eventos sin correspondencia o transiciones rechazadas para inspección, pero no tiene cola de revisión, reintentos programados, reconciliación automática ni herramienta de operación. Tampoco detecta referencias equivocadas que coincidan accidentalmente con los identificadores locales y externos suministrados. En un producto real hay que comprobar también cuenta, entorno, importe, moneda y reglas del proveedor según el contrato aplicable.

La [guía de seguridad de webhooks de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html) recoge prácticas sobre verificación, repetición y orden. HTTPS protege el transporte; los secretos deben guardarse y rotarse de forma controlada. Los registros deberían minimizar payloads y evitar secretos o datos de pago. Nada de eso convierte por sí solo un mensaje auténtico en una transición comercial válida.

## Reproducir la recepción y el procesamiento

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con las dependencias y la imagen PostgreSQL indicadas en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
pnpm --filter @luisrc-examples/paysafe test:ps08-signature
packages/paysafe/run-integration.sh ps08
```

Dos pruebas de contrato cubren firma válida, cuerpo alterado, firma incorrecta y timestamps fuera de ventana. Seis pruebas de integración cubren almacenamiento tras verificación, duplicación concurrente, colisión de ID, eventos tardíos, correlación incorrecta y rollback del trabajador. El ejemplo usa tablas sintéticas, una clave configurada para un proveedor ficticio y no implementa rotación de claves. El flujo integrado opcional sí prepara y publica eventos mediante el broker ficticio de PS09.

La inbox resuelve la aceptación local antes de procesar. En la siguiente entrega queda el otro lado del problema: después de confirmar un cambio de estado, ¿cómo anunciamos ese cambio a otros sistemas sin perderlo entre el commit y el envío?
