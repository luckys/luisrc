---
id: KAFKA-CHECKPOINT-GAP
title: 'Kafka: qué ocurre cuando un checkpoint queda fuera del historial disponible'
published: 2026-10-21T12:30:00Z
locale: es
translationKey: kafka-checkpoint-out-of-range-recovery
slug: kafka-checkpoint-fuera-retencion-recuperacion
draft: true
status: draft
level: intermedio
prerequisites: [P051, KAFKA-TIMED-RETENTION]
description: 'Observa un checkpoint anterior al inicio de una partición y la respuesta de un consumidor KafkaJS, sin confundir reanudar con reconstruir estado.'
author: 'Luis Ramírez Calle'
series: 'Kafka: logs, consumidores y reconstrucción de estado'
tags: [kafka, event-streaming, offsets, recuperacion, sistemas-distribuidos]
---

Un consumidor guarda que su siguiente lectura debe empezar en el offset 0. Cuando vuelve a conectarse, el broker solo conserva registros desde el offset 2. Puede seguir leyendo lo disponible, pero eso no recupera los eventos que desaparecieron mientras estaba detenido.

En [la prueba de retención temporal](/posts/kafka-retencion-temporal-segmentos-offsets) observamos cómo avanzaba el inicio de un log. Ahora probaremos qué hace un consumidor concreto cuando su checkpoint apunta antes de ese inicio y qué ocurre con una proyección que necesita todas las versiones del evento.

## El checkpoint y el inicio del log son posiciones diferentes

Un **checkpoint** indica la siguiente posición confirmada para una partición y un grupo de consumidores. El **inicio disponible**, o `low`, indica desde dónde conserva datos el broker. El final `high` es la siguiente posición al final del log, no el offset del último registro.

En nuestro caso hay tres eventos ficticios de un envío, con versiones 1, 2 y 3 en los offsets 0, 1 y 2. El grupo tiene checkpoint 0. Luego avanzamos el inicio del log a 2. El rango disponible queda entre `low=2` y `high=3`.

<img src="/assets/visuals/kafka-checkpoint-gap/gap.svg" alt="El checkpoint es cero, pero los offsets cero y uno ya no están disponibles; el registro restante, en el offset dos, contiene la versión tres." width="900" height="320" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/kafka-checkpoint-gap/gap.svg).

El checkpoint está por debajo de `low`: pide datos que ya no están disponibles. Si el checkpoint fuera igual a `high`, sería una posición al final sin registros nuevos en ese momento; no sería, por esa razón, un checkpoint anterior al historial retenido.

## Una prueba con KafkaJS y un broker local

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kafka-streaming/tests/checkpoint-retention.test.mjs) crea un topic y un grupo aleatorios en un broker Kafka 3.9.1 de un nodo. Publica los tres eventos, guarda el checkpoint 0 y utiliza **`DeleteRecords`** para avanzar el inicio a 2. No espera a la limpieza por tiempo en esta prueba.

Antes de leer comprobamos que el broker sigue informando checkpoint 0, `low=2` y `high=3`. Después arrancamos el consumidor KafkaJS 2.2.4 de nuestro laboratorio con `fromBeginning: true` y sin confirmar el registro leído.

| Comprobación | Resultado observado |
| --- | --- |
| Checkpoint antes de la lectura | 0 |
| Inicio y final disponibles | 2 y 3 |
| Primer offset leído | 2 |
| Versión del evento leído | 3 |
| Aplicación a una proyección vacía que exige secuencia | Rechazada por versión inesperada |

La [evidencia archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kafka-streaming/evidence/checkpoint-retention.json) recoge esa ejecución. El consumidor pudo recibir el primer registro que quedaba, pero la vista no pudo reconstruir una secuencia que esperaba empezar por la versión 1.

```js
await admin.setOffsets({ groupId, topic, partitions: [{ partition: 0, offset: '0' }] })
await admin.fetchTopicMetadata({ topics: [topic] })
await admin.deleteTopicRecords({ topic, partitions: [{ partition: 0, offset: '2' }] })
const [{ low, high }] = await admin.fetchTopicOffsets(topic)
```

La prueba completa comprueba también el checkpoint, el registro leído y la validación de la proyección. `DeleteRecords` hace reproducible el hueco; **no demuestra que la limpieza temporal haya ocurrido mientras el consumidor estaba desconectado**. Esa limpieza se observó por separado en el artículo anterior.

## Elegir desde dónde seguir no recupera lo perdido

El cliente Java de Kafka documenta políticas de `auto.offset.reset` para situaciones en las que no hay offset inicial o el guardado ya no existe: puede buscar el inicio disponible, el final o informar de un error, según configuración. La [referencia de Apache Kafka](https://kafka.apache.org/39/configuration/consumer-configs/) describe esas opciones.

Los nombres y controles dependen del cliente. Aquí hemos observado únicamente **KafkaJS 2.2.4 con `fromBeginning: true`**. No hemos probado la alternativa de empezar por el final ni una política que detenga automáticamente la aplicación. Conviene verificar el comportamiento y la configuración del cliente real antes de usarlo como mecanismo de recuperación.

Ir al primer offset disponible puede ser aceptable para una vista que tolere datos parciales o pueda restaurar antes un snapshot compatible. Para una proyección que necesita todas las transiciones, continuar sin detectar el hueco puede dejar un estado incompleto. La validación de versiones del ejemplo hace visible el problema, pero otras aplicaciones necesitarán sus propias invariantes.

## Diseñar una recuperación explícita

Antes de reanudar, una aplicación puede comparar la posición que necesita con el inicio disponible de cada partición y decidir qué hacer si quedó atrás: detenerse y alertar, restaurar una copia coherente o aceptar una reconstrucción parcial bajo una regla documentada.

La comparación previa por sí sola no elimina todas las carreras. La retención puede avanzar después de comprobar el rango o mientras se procesa una reconstrucción larga. También hay que coordinar snapshots, posiciones por partición, cambios de asignación y persistencia de la proyección. Este laboratorio no implementa ese protocolo ni comprueba efectos externos.

Un snapshot solo ayuda si sabemos qué estado contiene, hasta qué posiciones se aplicaron sus eventos y si el historial necesario después de esas posiciones sigue disponible. El checkpoint de Kafka y el estado de una base de datos no se vuelven atómicos automáticamente por estar asociados a la misma aplicación.

## Un snapshot compatible para este caso

La prueba amplía el ejemplo con una alternativa controlada. Antes de eliminar registros, construye en memoria una proyección con los eventos de los offsets `0` y `1`, hasta la versión `2` del envío. Después serializa un snapshot que incluye ese estado, la versión de su esquema, el topic, la partición y el **siguiente offset necesario**, `2`.

Tras `DeleteRecords`, el broker conserva el rango `[2, 3)`. La prueba contrasta el topic, la partición y el rango con los metadatos del snapshot. El registro leído tiene offset `2` y contiene la versión `3`; al aplicarlo al estado recuperado, el envío pasa de `shipped` a `delivered` y el siguiente offset pasa a `3`. En cambio, aplicar esa misma versión a una proyección vacía sigue fallando, porque faltan las versiones anteriores.

```js
const restored = resumeSnapshot(snapshot, { topic, partition: 0, low, high }, record)
// restored: { shipmentId: 's-1', version: 3, status: 'delivered', nextOffset: '3' }
```

Las [pruebas locales](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kafka-streaming/tests/snapshot-example.test.mjs) rechazan, entre otros casos, un inicio disponible posterior al offset necesario, otra partición, otro topic y un evento fuera de secuencia. La prueba con Kafka obtiene el último registro del broker local; el snapshot, en cambio, es un objeto sintético serializado en memoria. **No se guarda en una base de datos ni se actualiza el checkpoint del grupo** durante esta recuperación.

El helper espera un registro concreto para aplicar: si el siguiente offset coincide con `high`, no hay registro nuevo que procesar, aunque esa posición al final pueda ser válida para una lectura futura. En un sistema real habría que validar además procedencia e integridad del snapshot, identidades de eventos ya aplicados, coordinación con el estado durable y todas las particiones implicadas. Comparar rangos no protege frente a una retención que avance después de la comprobación.

## Reproducir el caso

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm --dir packages/kafka-streaming install --ignore-workspace --ignore-scripts --frozen-lockfile
docker pull apache/kafka:3.9.1@sha256:4ceccc577f03f51f6af8dbfda55194d0d892f4fa7913ffbded567ce3895622ed
node packages/kafka-streaming/scripts/broker.mjs up
node --test packages/kafka-streaming/tests/checkpoint-retention.test.mjs packages/kafka-streaming/tests/snapshot-example.test.mjs
node packages/kafka-streaming/scripts/broker.mjs down
```

El contenedor es desechable y solo expone el broker en loopback. La prueba elimina el topic y el grupo que creó. Si falla, ejecuta el último comando para detener el contenedor. No usa un broker remoto ni datos reales.

Como ejercicio, amplía el diseño a dos particiones y un snapshot durable. Indica qué posiciones debe guardar, cómo verificarías que todas corresponden al estado persistido y qué harías si una partición pierde el historial necesario durante la restauración. El ejemplo de este artículo todavía no implementa esas garantías.

## Referencias

- [Apache Kafka 3.9: configuración de consumidores](https://kafka.apache.org/39/configuration/consumer-configs/).
- [KafkaJS: consumo y posición inicial](https://kafka.js.org/docs/consuming).
- [KafkaJS: consulta y modificación de offsets](https://kafka.js.org/docs/admin).
