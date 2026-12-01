---
id: KAFKA-TIMED-RETENTION
title: 'Retención temporal en Kafka: observar cuándo avanza el inicio del log'
published: 2026-10-21T12:15:00Z
locale: es
translationKey: kafka-timed-retention-log-start
slug: kafka-retencion-temporal-segmentos-offsets
draft: true
status: draft
level: intermedio
prerequisites: [P051]
description: 'Observa la limpieza de un topic de Kafka de corta duración y aprende a interpretar sus offsets sin confundir retención con TTL por mensaje.'
author: 'Luis Ramírez Calle'
series: 'Kafka: logs, consumidores y reconstrucción de estado'
tags: [kafka, event-streaming, retencion, sistemas-distribuidos]
---

Un consumidor se detiene durante unas horas y, cuando vuelve, la posición que guardó ya no está disponible. Aunque leer un evento no lo elimine, la política de retención sí puede retirar el historial que ese consumidor necesitaba.

En [Kafka y el log retenido](/posts/kafka-topics-log-retencion-replay) avanzamos el inicio de una partición con `DeleteRecords` para simular una historia incompleta. Ahora observaremos una segunda situación: un broker local elimina registros mediante su **limpieza temporal**, sin ejecutar esa operación administrativa.

## Qué vamos a configurar

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kafka-streaming/tests/retention.test.mjs) inicia un broker desechable Apache Kafka 3.9.1 con un solo nodo. Crea un topic de nombre aleatorio, una partición y factor de replicación uno. La prueba configura y consulta:

| Configuración | Valor | Función en el experimento |
| --- | --- | --- |
| `cleanup.policy` | `delete` | Permite eliminar segmentos según retención. |
| `retention.ms` | 4.000 ms | Define una retención temporal corta para el topic de prueba. |
| `segment.ms` | 1.000 ms | Reduce el intervalo configurado de rotación de segmentos. |
| `segment.bytes` | 512 bytes | Favorece la rotación con los cinco registros de prueba. |
| `log.retention.check.interval.ms` | 500 ms | Frecuencia configurada de comprobación en este broker local. |

Estas cifras buscan hacer observable la limpieza en un laboratorio. No son recomendaciones de producción. La retención depende de segmentos y de la ejecución de la limpieza: **4.000 ms no es un temporizador exacto por registro**. La [documentación de configuración de topics de Kafka](https://kafka.apache.org/39/configuration/topic-level-configs/) describe estas propiedades.

## De low cero a low cinco

Publicamos cinco registros para un envío ficticio, cada uno con un contenido de 182 bytes. Después consultamos los límites de la partición y repetimos la consulta hasta observar que cambia el inicio, con un timeout de 60 segundos.

<img src="/assets/visuals/kafka-timed-retention/offsets.svg" alt="Antes de la limpieza, el rango disponible va desde low cero hasta high cinco; después low y high son cinco y no quedan registros disponibles en ese rango." width="880" height="320" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/kafka-timed-retention/offsets.svg).

En la [ejecución registrada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/kafka-streaming/evidence/retention.json) observamos:

| Momento | Inicio disponible `low` | Final `high` |
| --- | ---: | ---: |
| Tras publicar cinco registros | 0 | 5 |
| Tras observar la limpieza | 5 | 5 |

`high` representa la posición final, no el offset del último registro. En esta prueba no hubo nuevas escrituras después de las cinco iniciales. Al coincidir inicio y final, ninguno de los cinco registros seguía disponible para leer en esa partición.

La observación ocurrió aproximadamente **29.422 ms** después de iniciar el envío del primer registro. Ese intervalo incluye publicar los cinco registros y consultar repetidamente el broker. No demuestra el instante exacto en que se borró cada registro ni cuánto tardaría la limpieza en otra ejecución.

## El código comprueba el avance, no un tiempo exacto

Este fragmento de `tests/retention.test.mjs` consulta los límites hasta que el inicio supera cero:

```js
while (performance.now() < deadline) {
  const offsets = (await admin.fetchTopicOffsets(name))[0]
  if (BigInt(offsets.low) > 0n) { observed = offsets; break }
  await setTimeout(100)
}
assert.ok(observed, 'No se observó avance del inicio antes del timeout')
```

La prueba comprueba antes la configuración efectiva y que el rango inicial sea `0..5`. Después verifica que `high` siga en 5. Un resultado distinto o un timeout deben investigarse; aumentar el tiempo límite sin revisar el broker no demuestra por qué ocurrió.

## Cómo reproducirlo

Necesitas Node.js compatible con el proyecto, pnpm y Docker. Desde la raíz del repositorio de ejemplos:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm --dir packages/kafka-streaming install --ignore-workspace --ignore-scripts --frozen-lockfile
docker pull apache/kafka:3.9.1@sha256:4ceccc577f03f51f6af8dbfda55194d0d892f4fa7913ffbded567ce3895622ed
node packages/kafka-streaming/scripts/broker.mjs up
node --test packages/kafka-streaming/tests/retention.test.mjs
node packages/kafka-streaming/scripts/broker.mjs down
```

El broker se expone solo en `127.0.0.1:19092`, no monta volúmenes del usuario y se elimina al detenerlo. La prueba crea y elimina únicamente su topic aleatorio. Si una ejecución falla, ejecuta el último comando para detener el contenedor del laboratorio.

Dos intentos con un límite de 20 segundos agotaron el tiempo al arrancar un broker nuevo; con 60 segundos la repetición pasó. Kafka programa la limpieza con un retraso inicial además del intervalo entre comprobaciones, como se explica en [KAFKA-16552](https://issues.apache.org/jira/browse/KAFKA-16552). Es una explicación plausible de lo observado, pero no medimos el instante exacto de inicio del scheduler.

La instalación aislada evita ejecutar scripts de preparación de otros paquetes del monorepo. En este entorno KafkaJS emitió `TimeoutNegativeWarning`; la advertencia y su procedencia están documentadas en el README del laboratorio. La prueba solo se considera superada si pasan sus comprobaciones, independientemente de ese aviso.

## Qué implica para un consumidor

Antes de reanudar, una aplicación que necesite historia completa debe saber qué posición requiere y cuál es el inicio todavía disponible. Si su checkpoint quedó por debajo de ese inicio, comenzar desde el primer registro restante puede producir una vista incompleta. Según el caso, puede detenerse y alertar, restaurar un snapshot compatible o aceptar una reconstrucción parcial de forma explícita.

Esta prueba no conecta un consumidor atrasado, no mide su comportamiento de reinicio y no comprueba compaction, réplicas o failover. En una [prueba separada de checkpoint fuera de rango](/posts/kafka-checkpoint-fuera-retencion-recuperacion) observamos el comportamiento de KafkaJS después de truncar el historial con `DeleteRecords`. Solo observa los límites de una partición de un broker local. La política de recuperación necesita pruebas adicionales para el sistema concreto.

## Referencias

- [Apache Kafka 3.9: configuración de topics](https://kafka.apache.org/39/configuration/topic-level-configs/).
- [Apache Kafka 3.9: configuración del broker](https://kafka.apache.org/39/configuration/broker-configs/).
- [KafkaJS: consulta de offsets](https://kafka.js.org/docs/admin#fetchtopicoffsets).
