---
id: DIST-OUTBOX-ENTITY-LOCK
title: 'Outbox por entidad: coordinar dos relays sin saltar al siguiente evento'
published: 2026-10-17T03:05:45Z
locale: es
translationKey: outbox-entity-coordination-locks
slug: outbox-coordinacion-entidad-locks-recuperacion
draft: true
status: draft
level: avanzado
prerequisites: [DIST-OUTBOX-SKIP-LOCKED]
description: 'Usa dos sesiones PostgreSQL para observar una selección coordinada por entidad y entender qué garantías se pierden al liberar un lock.'
author: 'Luis Ramírez Calle'
series: 'Sistemas distribuidos ante fallos reales'
tags: [outbox, postgresql, concurrencia, eventos, recuperacion]
---

Un relay está procesando el primer evento de un pedido. Queremos que otro relay pueda trabajar con pedidos distintos, pero no que seleccione el segundo evento del pedido ocupado antes de terminar el primero.

En [Outbox y SKIP LOCKED](/posts/outbox-skip-locked-orden-eventos) comprobamos que bloquear filas individuales no garantiza esa selección. Ahora probaremos una alternativa limitada: bloquear una fila que representa a cada entidad y seleccionar después su evento pendiente más antiguo.

## Un lock para cada entidad, no para cada evento

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/outbox-entity-coordination/experiment.py) crea dos tablas pequeñas: `entity_locks`, con una fila por pedido, y `outbox`, con sus versiones pendientes. El fixture contiene:

| Entidad | Versiones pendientes |
| --- | --- |
| order-1 | 1 y 2 |
| order-2 | 1 |

Cada sesión busca primero una entidad con eventos pendientes y trata de bloquear su fila en `entity_locks`. Si otra sesión ya la mantiene bloqueada, `SKIP LOCKED` permite elegir otra entidad. Una vez elegida, la consulta devuelve la menor versión pendiente de esa entidad.

```sql
WITH chosen AS (
  SELECT e.entity FROM entity_locks e
  WHERE EXISTS (
    SELECT 1 FROM outbox o
    WHERE o.entity = e.entity AND NOT o.published
  )
  ORDER BY e.entity
  LIMIT 1 FOR UPDATE OF e SKIP LOCKED
)
SELECT o.entity, o.version
FROM outbox o JOIN chosen USING (entity)
WHERE NOT o.published
ORDER BY o.version
LIMIT 1;
```

La consulta real añade el PID de la sesión para coordinar la prueba. El lock protege la selección **mientras esa transacción siga abierta y las otras sesiones utilicen el mismo protocolo**. Un proceso que consulte o modifique la Outbox sin bloquear la entidad puede saltarse esta coordinación.

## Qué ocurre con dos sesiones

La primera sesión abre una transacción, obtiene el lock de `order-1` y selecciona su versión 1. El controlador espera a recibir ese resultado antes de ejecutar la segunda selección. Mientras la primera transacción permanece abierta, la segunda sesión obtiene `order-2`, versión 1: omite la entidad bloqueada, no solo el evento bloqueado.

<img src="/assets/visuals/outbox-entity-coordination/locks.svg" alt="Una sesión bloquea el primer pedido y selecciona su primera versión; otra elige el segundo pedido. Al terminar la primera sesión, su pedido vuelve a estar disponible." width="900" height="380" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/outbox-entity-coordination/locks.svg).

Para observar la liberación, el controlador termina la sesión de base de datos que tenía el lock mediante `pg_terminate_backend`. La siguiente selección vuelve a obtener `order-1`, versión 1. PostgreSQL libera los locks de fila al terminar la transacción; lo explica su [documentación de bloqueos](https://www.postgresql.org/docs/17/explicit-locking.html).

| Momento | Selección observada |
| --- | --- |
| Primera sesión | order-1, versión 1 |
| Segunda sesión mientras la primera sigue abierta | order-2, versión 1 |
| Nueva selección tras terminar la primera sesión | order-1, versión 1 |

La ejecución se hizo con PostgreSQL 17.12. La segunda sesión termina su propia consulta después de seleccionar; no simulamos dos envíos de larga duración ni medimos throughput.

## Liberar un lock no resuelve una publicación incierta

La prueba no publica en ningún broker ni cambia `published`. Si el relay terminara su transacción antes de publicar, liberaría el lock y otro relay podría elegir la misma versión. Si publicara primero y después cayera antes de marcarla, la publicación podría repetirse.

Mantener la transacción y el lock abiertos durante una llamada al broker evita que **otros participantes de este protocolo** bloqueen la misma entidad durante esa transacción, pero introduce tiempo de bloqueo y sigue dejando una ventana de duplicación ante una caída. El broker y PostgreSQL no comparten automáticamente un commit atómico.

Un protocolo con una reclamación durable y un **lease** puede evitar mantener una transacción abierta durante toda la llamada. A cambio necesita decidir expiración, renovación y qué ocurre si el propietario anterior continúa trabajando después de perder el lease. Debe protegerse también frente a duplicados y resultados inciertos. No implementamos ni probamos ese protocolo aquí.

Además, el ejemplo presupone que las versiones ya existen y están ordenadas correctamente. No prueba cómo se crean eventos concurrentes ni impide que un escritor ajeno inserte una versión anterior después de la selección. La asignación de versiones, los límites del agregado y las reglas de escritura necesitan su propio diseño.

## Reproducir el experimento

Necesitas Python 3, Docker Engine y la imagen fijada. El script crea un contenedor sin red ni volúmenes del usuario y lo elimina al finalizar:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
docker pull postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
python3 packages/outbox-entity-coordination/experiment.py
```

Los asserts comprueban las tres selecciones y que la terminación de la sesión haya sido aceptada. La prueba termina la **sesión PostgreSQL creada por el experimento**, no un relay de producción. No hay publicación, marca durable, consumidores, leases ni prueba de carga.

Para llevar la idea a un sistema real, define primero qué orden necesita cada consumidor y qué debe ocurrir cuando falta una versión. Después diseña y prueba el protocolo completo de publicación, confirmación y recuperación ante fallos parciales. La [Outbox y la Inbox](/posts/transactional-outbox-inbox-eventos) ayudan a resolver partes de ese recorrido, pero no sustituyen ese contrato.

## Referencias

- [PostgreSQL 17: bloqueos explícitos](https://www.postgresql.org/docs/17/explicit-locking.html).
- [PostgreSQL 17: SELECT y SKIP LOCKED](https://www.postgresql.org/docs/17/sql-select.html).
- [AWS: patrón Transactional Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
