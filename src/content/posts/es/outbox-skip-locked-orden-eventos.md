---
id: DIST-OUTBOX-SKIP-LOCKED
title: 'Outbox y SKIP LOCKED: por qué ordenar la consulta no garantiza ordenar los eventos'
published: 2026-10-17T03:05:30Z
locale: es
translationKey: outbox-skip-locked-event-order
slug: outbox-skip-locked-orden-eventos
draft: true
status: draft
level: intermedio
prerequisites: [DIST-OUTBOX, DB-CONCURRENCY]
description: 'Dos sesiones PostgreSQL muestran cómo un relay puede seleccionar un evento posterior mientras el anterior está bloqueado.'
author: 'Luis Ramírez Calle'
series: 'Sistemas distribuidos ante fallos reales'
tags: [outbox, postgresql, concurrencia, eventos, sistemas-distribuidos]
---

Un pedido genera los eventos «creado» y «enviado». El relay consulta la Outbox por orden de identificador. Parece suficiente para publicar primero «creado», hasta que otro relay mantiene bloqueada esa fila y la consulta usa `SKIP LOCKED`.

En [Transactional Outbox e Inbox](/posts/transactional-outbox-inbox-eventos) vimos cómo conservar un evento junto al cambio local y tolerar publicaciones repetidas. Ahora veremos otra pregunta: ¿qué pasa con el orden cuando varios procesos seleccionan pendientes al mismo tiempo?

## Qué hace SKIP LOCKED

`FOR UPDATE` intenta bloquear las filas seleccionadas durante la transacción. Con **`SKIP LOCKED`**, PostgreSQL omite las filas que no puede bloquear inmediatamente por un conflicto de bloqueo de fila y continúa buscando otras.

Esto puede ser útil para repartir trabajo entre consumidores de una tabla de pendientes. También significa que cada consumidor puede ver una selección que no incluye algunas filas existentes. La [documentación de PostgreSQL](https://www.postgresql.org/docs/17/sql-select.html) advierte de esa vista inconsistente y señala su utilidad para tablas tratadas como colas.

## Dos versiones de una misma entidad

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/outbox-skip-locked-order) crea una Outbox mínima en PostgreSQL con dos filas del mismo pedido:

| ID | Entidad | Versión |
| ---: | --- | ---: |
| 1 | order-1 | 1 |
| 2 | order-1 | 2 |

Dos sesiones reales realizan una secuencia controlada. La primera inicia una transacción y bloquea la fila 1. Solo cuando confirma al controlador que ha adquirido el lock, la segunda ejecuta esta consulta:

```sql
SELECT id FROM outbox
ORDER BY id
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

La segunda sesión obtiene **2**. La fila 1 es anterior según `ORDER BY`, pero está bloqueada y se omite. Después la primera sesión hace rollback y la misma consulta vuelve a obtener **1**.

<img src="/assets/visuals/outbox-skip-locked-order/order.svg" alt="La sesión A bloquea la versión uno, la sesión B omite esa fila y selecciona la versión dos; después del rollback de A vuelve a seleccionarse la versión uno." width="900" height="340" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/outbox-skip-locked-order/order.svg).

El resultado se observó en PostgreSQL **17.12**. El controlador comprueba que la primera transacción sigue abierta cuando la segunda recibe su resultado. No hay un broker ni se publica ningún mensaje: la prueba demuestra que la selección permite que un relay procese la versión 2 antes de la 1; **no observa una publicación fuera de orden**.

## ORDER BY ordena candidatos, no coordina todos los relays

En esta muestra elegimos IDs que coinciden con el orden de versión para aislar el comportamiento. En una aplicación real también hay que definir cómo se asignan las versiones y qué ocurre si varias transacciones confirman en un orden distinto al de sus identificadores. No basta con asumir que una secuencia global de IDs representa el orden de negocio.

Si la versión 2 llega primero al consumidor, el efecto depende de su contrato. Una proyección que exige transiciones consecutivas puede detectar un hueco y esperar o rechazar el evento. Una proyección que aplica valores absolutos y compara versiones podría usar otra regla. Ninguna de esas políticas aparece automáticamente por usar Inbox: **deduplicar un ID y respetar un orden son problemas distintos**.

## Qué opciones hay si el orden por entidad importa

Una opción es coordinar la selección para que solo pueda haber un evento en curso por entidad y que una versión anterior impida avanzar a la siguiente. Esa coordinación debe cubrir qué ocurre si un relay cae y cómo se recupera su reclamación; de lo contrario, una entidad puede quedar detenida indefinidamente.

También se puede transportar una versión por entidad y diseñar el consumidor para detectar huecos, almacenar eventos pendientes y recuperarlos. Esto desplaza parte de la complejidad al lado de lectura y requiere definir límites de espera y resolución de errores.

Una clave de partición en el broker puede ayudar a mantener juntos los eventos de una entidad, pero solo conserva el orden en que llegan a esa partición bajo las condiciones del productor y del broker. Si los relays publican primero la versión 2, la clave por sí sola no vuelve atrás el orden de publicación. La [serie de Kafka](/posts/kafka-particiones-claves-orden-eventos) trata esa frontera con más detalle.

No hemos implementado ninguna de estas soluciones en el laboratorio. Elegir entre ellas requiere comprobar la infraestructura y los requisitos de cada consumidor.

## Ejecutar la prueba

El script crea un contenedor PostgreSQL sin red ni volúmenes del usuario, abre dos sesiones y lo elimina al terminar. Necesita Docker Engine, Python 3 y la imagen fijada:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
docker pull postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
python3 packages/outbox-skip-locked-order/experiment.py
```

El código comprueba que la segunda selección devuelve 2 y que, tras el rollback, vuelve a obtener 1. No prueba leases, caídas, múltiples brokers, publicación ni carga. El contenedor y sus datos son desechables.

Como ejercicio, añade un tercer evento para otro pedido y diseña un protocolo que permita procesarlo mientras el primer pedido espera, sin permitir que su versión 2 adelante a la 1. En [coordinación de Outbox por entidad](/posts/outbox-coordinacion-entidad-locks-recuperacion) probamos una parte de esa selección y explicamos qué queda pendiente para recuperar publicaciones reales.

## Referencias

- [PostgreSQL 17: SELECT y SKIP LOCKED](https://www.postgresql.org/docs/17/sql-select.html).
- [AWS: patrón Transactional Outbox y orden de eventos](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
