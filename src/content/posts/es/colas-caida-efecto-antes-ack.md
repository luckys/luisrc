---
id: P050-CRASH-AFTER-EFFECT
title: 'Un worker cae después del efecto y antes del ACK: ¿qué repite el siguiente intento?'
published: 2026-12-21T13:45:00Z
locale: es
translationKey: queue-crash-after-effect-before-ack
slug: colas-caida-efecto-antes-ack
draft: true
status: draft
level: avanzado
prerequisites: [DIST-QUEUES]
description: 'Interrumpe un proceso después de confirmar un incremento local y comprueba la repetición con y sin una Inbox transaccional.'
author: 'Luis Ramírez Calle'
series: 'Arquitectura y sistemas distribuidos'
tags: [colas, idempotencia, sqlite, recuperacion]
---

Un worker recibe un mensaje, guarda su efecto y termina antes de confirmar el trabajo. La cola sigue considerando pendiente ese mensaje. Cuando se entrega otra vez, ¿el consumidor sabe que ya lo aplicó?

En [colas, ACK y leases](/posts/colas-ack-leases-trabajos-duplicados) dejamos este escenario como ejercicio. Ahora lo reproduciremos terminando un proceso hijo después del commit y antes del ACK. Compararemos un incremento sin deduplicación con otro que registra el mensaje y aplica el cambio en la misma transacción.

![El worker recibe un mensaje, confirma el efecto en la base, muere antes del ACK y después se reintenta el mismo mensaje](/assets/visuals/cola-efecto-ack/linea-tiempo.svg)

## El punto de fallo determina lo que se repite

La práctica crea un archivo SQLite temporal con tres tablas: una cola local que representa el estado del mensaje, un contador y una Inbox. Hay un solo mensaje, `msg-1`, y su efecto consiste en incrementar el contador en una unidad.

1. El proceso hijo confirma el efecto en la base y avisa al controlador con `COMMIT_OK`.
2. El controlador termina **ese proceso hijo** con `SIGKILL` antes de que ejecute el ACK.
3. Un proceso abre de nuevo el archivo y observa la cola pendiente.
4. El controlador entrega manualmente el mismo mensaje a otro intento y este confirma el ACK.

La señal permite situar el fallo después del commit; no dependemos de adivinar un intervalo con `sleep`. La cola se modela mediante una fila en la misma SQLite, y el controlador decide cuándo reentregar. No hay un broker real, visibility timeout ni recuperación automática.

## Sin Inbox, el incremento se aplica dos veces

En la primera variante cada ejecución hace `total = total + 1`. La primera deja el contador en 1, pero muere antes de actualizar la fila de la cola. El siguiente intento vuelve a incrementar:

| Momento | Contador | Cola | Filas en Inbox |
| --- | ---: | --- | ---: |
| Tras terminar el primer worker | 1 | pendiente | 0 |
| Tras reintento y ACK | 2 | confirmada | 0 |

Confirmar la cola antes del efecto evitaría este caso concreto de repetición, pero abriría el fallo opuesto: una interrupción después del ACK y antes del efecto podría perder el trabajo. El orden de esas dos operaciones no crea por sí solo una transacción entre sistemas distintos.

## Registrar la entrega junto con el efecto local

En la segunda variante, la tabla Inbox tiene una clave única `(consumer, message_id)`. La transacción intenta registrar el mensaje; solo si la inserción es nueva incrementa el contador:

```python
with sqlite3.connect(path) as db:
    db.execute('BEGIN IMMEDIATE')
    inserted = db.execute(
        'INSERT INTO inbox VALUES (?, ?) ON CONFLICT DO NOTHING',
        ('projection', MESSAGE_ID),
    ).rowcount
    if inserted:
        db.execute('UPDATE totals SET total = total + 1 WHERE id = 1')
```

La salida normal del bloque confirma ambas escrituras en SQLite. El [código completo](https://github.com/luckys/luisrc/blob/posts-series/examples/cola-efecto-ack/worker.py) mantiene el ACK en una operación posterior y comprueba el modo elegido.

Tras terminar el primer proceso hay una entrada de Inbox y el contador vale 1. Al reintentar el mismo ID para el mismo consumidor, la inserción no crea otra fila, por lo que no se repite el incremento. Después se confirma el mensaje:

| Momento | Contador | Cola | Filas en Inbox |
| --- | ---: | --- | ---: |
| Tras terminar el primer worker | 1 | pendiente | 1 |
| Tras reintento y ACK | 1 | confirmada | 1 |

Una prueba adicional lanza una excepción **antes** del commit y comprueba que tanto la fila de Inbox como el incremento se revierten. Esa prueba usa una excepción controlada; no mata el proceso durante la escritura ni simula un corte eléctrico. La [documentación de SQLite](https://www.sqlite.org/atomiccommit.html) describe el alcance y las hipótesis de sus commits atómicos.

<iframe src="/assets/interactive/cola-efecto-ack/explorer.html" title="Comparar el estado antes y después del reintento con y sin Inbox" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/cola-efecto-ack/explorer.html). Muestra el resultado archivado de ambas ejecuciones locales; no manipula una cola.

## Qué protege y qué queda fuera

Esta Inbox protege **el incremento de esta base local** siempre que el registro y el efecto se confirmen en la misma transacción y se conserve una identidad estable del mensaje. La clave incluye el consumidor: dos proyecciones distintas pueden necesitar procesar el mismo mensaje una vez cada una.

El ejercicio supone que `msg-1` siempre representa el mismo contenido. En una aplicación real hay que definir qué ocurre si se reutiliza el ID con otro payload, durante cuánto tiempo se conservan los registros y cómo se coordinan varios workers. La práctica no prueba concurrencia, expiración ni limpieza de Inbox.

Tampoco protege por sí sola un correo, un cobro o una llamada HTTP: esos efectos ocurren fuera de la transacción SQLite. Para ellos hay que diseñar la frontera concreta, por ejemplo con una referencia estable aceptada por el proveedor y reconciliación cuando el resultado es incierto. [SQS documenta](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html) que una cola estándar puede volver a entregar mensajes; no estamos ejecutando SQS en este laboratorio.

## Reproducir la interrupción

Desde la raíz del proyecto, en un sistema POSIX con Python:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/cola-efecto-ack/demo.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/cola-efecto-ack -v
node --test tests/cola-efecto-ack.test.mjs
```

El controlador crea un directorio temporal, espera la señal del proceso hijo, lo termina y comprueba su código de salida. Las pruebas verifican ambos resultados, el rollback controlado y el rechazo de un modo desconocido. La prueba del visor compara los datos archivados con una nueva ejecución. No se conectan servicios externos y los archivos temporales se eliminan al terminar.

Para seguir, [Transactional Outbox e Inbox](/posts/transactional-outbox-inbox-eventos) desarrolla la publicación de eventos y la deduplicación desde otra frontera. La [guía de AWS sobre Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) explica por qué la publicación puede duplicarse y exige consumidores preparados para repetir.
