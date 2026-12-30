---
id: "PS09-OUTBOX"
title: "PaySafe: cómo publicar un evento después del commit sin perder la intención"
published: "2026-12-22T13:00:00Z"
locale: "es"
translationKey: "paysafe-transactional-outbox-events"
slug: "paysafe-transactional-outbox-eventos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS01-ACID", "PS08-WEBHOOKS"]
description: "Reproduce el problema de doble escritura, una outbox transaccional y la deduplicación del consumidor ante entregas repetidas."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["outbox", "eventos", "postgresql", "sistemas distribuidos", "pagos"]
---

El pago cambia a `succeeded` y la base de datos confirma la transacción. Antes de que la aplicación publique `PaymentSucceeded`, el proceso se detiene. El cambio existe, pero el consumidor que prepara el pedido nunca recibe la noticia.

La tentación es publicar primero. Entonces aparece el fallo inverso: el consumidor recibe el evento y después la transacción del pago se revierte. Este es el problema de **doble escritura** entre sistemas con confirmaciones independientes. Una outbox transaccional no hace que PostgreSQL y un broker compartan mágicamente un commit: guarda la intención de publicación junto al cambio local y permite recuperarla.

## El hueco entre base de datos y broker

| Orden | Punto de fallo | Consecuencia posible |
| --- | --- | --- |
| Confirmar DB, después publicar | El proceso cae tras el commit | Hay cambio local sin mensaje publicado |
| Publicar, después confirmar DB | La transacción hace rollback | Hay mensaje sobre un cambio que no se confirmó |
| Estado y outbox en el mismo commit | El proceso cae tras el commit | La intención permanece pendiente para un relay posterior |

La solución presupone que los datos y la outbox se confirman en la **misma transacción de la misma base**, con su configuración de durabilidad. La [descripción de AWS del patrón](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) explica este límite y la necesidad de consumidores preparados para duplicados.

![Secuencia de estado y outbox en una transacción, publicación y deduplicación del consumidor](/assets/visuals/paysafe/ps09-outbox.svg)

## Guardar el cambio y su evento juntos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe) usa una tabla de pagos ficticios y otra de eventos pendientes. Una función bloquea el pago, aplica una transición de la máquina de [PS05](/posts/paysafe-dominio-pagos-maquina-estados), incrementa la versión e inserta una fila en la outbox:

```text
BEGIN
  bloquear y actualizar el pago
  insertar evento con ID estable y versión del pago
COMMIT
```

Si ocurre una excepción inyectada antes del commit, la prueba observa que se revierten tanto el estado como el evento. Si se confirma, existe la intención de publicar aunque el relay todavía no haya hecho nada. El evento guarda un ID propio, el ID y la versión del pago y el tipo de transición. Este esquema didáctico no define aún un contrato público versionado ni contiene información sensible.

La outbox demuestra la atomicidad de **estas escrituras locales**. Si otro camino cambia el pago sin insertar el evento, la tabla no corrige esa omisión. Hay que diseñar la aplicación, los permisos y las pruebas para que todos los cambios pertinentes pasen por el mismo límite.

## Un relay reclama trabajo pendiente

El relay selecciona una fila sin `published_at`, la bloquea y la entrega al broker ficticio. Tras recibir confirmación, marca la fila como publicada y confirma su transacción. El `SELECT ... FOR UPDATE SKIP LOCKED` permite que otro relay salte una fila bloqueada y reclame otra:

```sql
SELECT event_id, payment_id, payment_version, event_type
FROM outbox_events
WHERE published_at IS NULL
ORDER BY created_at, event_id
FOR UPDATE SKIP LOCKED
LIMIT 1;
```

La prueba coordina dos relays para mantener la primera fila bloqueada mientras el segundo publica otra. `SKIP LOCKED` proporciona una vista intencionadamente incompleta y sirve para acceder a tablas con comportamiento de cola, no para consultar un estado global coherente; así lo señala la [documentación de PostgreSQL](https://www.postgresql.org/docs/18/sql-select.html).

El ejemplo mantiene el bloqueo y la transacción abiertos durante la publicación para hacer visible el mecanismo. En un sistema real, una llamada lenta puede retener conexiones y bloqueos durante demasiado tiempo. Una estrategia de reclamación con *lease* reduce esa duración, pero añade caducidad, recuperación y protección frente a trabajadores antiguos. No está implementada aquí.

## El duplicado después de publicar es normal

Supongamos que el broker acepta el mensaje y el relay falla antes de marcar `published_at`. Al recuperar la fila, otro intento volverá a publicar el mismo ID. El laboratorio fuerza ese punto de fallo y observa **dos entregas con el mismo ID**.

El consumidor utiliza una inbox con clave `(consumer, event_id)`. Inserta el marcador y un efecto local ficticio en una misma transacción; si recibe otra vez el ID, devuelve `duplicate`. En la prueba hay dos entregas, un registro de efecto. Si falla antes de confirmar el consumidor, se revierten marcador y efecto y la siguiente entrega puede intentarlo de nuevo.

Esta deduplicación protege el efecto local mostrado siempre que todas las escrituras relevantes respeten esa transacción. No cubre automáticamente una llamada HTTP, un correo o cualquier otro efecto externo. Para cada uno hay que diseñar su propia garantía. Tampoco equivale a *exactly-once* global: la publicación y el consumo pueden repetirse, perderse o retrasarse fuera de los límites probados.

## Una prueba que conecta la inbox y la outbox

Además de las pruebas aisladas, un recorrido integra el receptor de PS08, la máquina de PS05, la outbox y este consumidor. La transición, el marcado de la inbox y la inserción de la outbox se confirman juntos. Una inserción fallida revierte el estado y deja el evento entrante pendiente; una notificación tardía rechazada no produce otro evento de salida. Después, una publicación duplicada conserva el mismo ID y el consumidor aplica un solo efecto local. El [test integrado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/inbox-outbox-flow.test.ts) muestra los pasos y la configuración opcional usada.

## Qué demuestra realmente el broker ficticio

El broker del experimento es un objeto en memoria que conserva las entregas mientras vive el proceso de prueba. Puede simular una excepción antes de aceptar y registrar dos entregas tras el fallo del relay, pero **no es durable**. Si se pierde después de que la outbox se marque publicada, este laboratorio no recupera esa entrega. Una garantía de entrega de extremo a extremo dependería de confirmaciones y durabilidad reales del broker, política de reintentos, retención y consumidores.

Las cinco pruebas de PostgreSQL observan:

- Rollback previo al commit: ni cambio del pago ni evento.
- Cambio confirmado sin relay: evento pendiente hasta que se publica.
- Error del broker: el evento sigue pendiente.
- Fallo inyectado tras publicar: dos entregas del mismo ID y un efecto del consumidor.
- Dos relays con una fila bloqueada: cada uno publica una fila distinta.

El test del consumidor también revierte un marcador y su efecto cuando se inyecta un fallo antes del commit. No se mata un proceso, no se simula una pérdida del broker ni se prueba una recuperación tras desastre.

## Orden, backlog y operación

`ORDER BY` en la selección no garantiza que varios relays entreguen en ese orden: uno puede bloquear un evento y otro saltarlo. Si importa el orden por pago, hay que definirlo de extremo a extremo, por ejemplo con versiones, particionado y una política para huecos o eventos atrasados. El laboratorio registra una versión y restringe su unicidad por pago, pero **no implementa ni prueba entrega ordenada**.

Polling periódico es sencillo de entender, pero añade consultas y latencia entre commit y publicación. CDC puede leer cambios desde el registro de la base y reducir algunas consultas, a cambio de infraestructura y reglas de operación distintas. Ninguno elimina la necesidad de considerar duplicados y consumo idempotente.

Una implementación operativa necesita medir pendientes, edad del evento más antiguo, fallos y reintentos; definir retención y limpieza, alertas, recuperación de mensajes problemáticos y una política de dead-letter apropiada. La outbox de esta prueba no programa reintentos, no tiene dead-letter ni proceso de limpieza. Los fallos no desaparecen porque exista una tabla: deben poder observarse y resolverse.

## Ejecutar el experimento

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con dependencias y PostgreSQL desechable descritos en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-integration.sh ps09
```

Prueba a comparar los dos IDs entregados tras el fallo y el número de efectos del consumidor. La siguiente pregunta ya no es solo de entrega: ¿cómo detectamos un pago que sigue incierto porque nunca llegó una confirmación concluyente?
