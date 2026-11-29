---
id: DB-SERIALIZABLE-RETRY
title: 'Reintentar transacciones serializables en PostgreSQL sin repetir decisiones antiguas'
published: 2026-10-17T00:10:00Z
locale: es
translationKey: database-serializable-retry
slug: reintentos-transacciones-serializables-postgresql
draft: true
status: draft
level: intermedio
prerequisites: [DB-ISOLATION, DB-CONCURRENCY]
description: 'Reproduce un error de serialización con dos conexiones y aprende a reintentar la operación completa, con límites y una nueva evaluación de la regla de negocio.'
author: 'Luis Ramírez Calle'
series: 'Fundamentos de bases de datos'
tags: ['postgresql', 'transacciones', 'concurrencia', 'aislamiento', 'backend']
---

Dos personas están de guardia. La regla exige que siempre quede al menos una activa. Ambas consultan el estado al mismo tiempo, ven a dos personas y solicitan abandonar la guardia. Si cada una modifica solo su propia fila sin coordinar la decisión, las dos podrían terminar fuera.

En [aislamiento y MVCC](/posts/aislamiento-mvcc-postgresql) vimos cómo `SERIALIZABLE` puede detectar este conflicto. Ahora seguiremos el paso que falta: qué hace la aplicación cuando PostgreSQL rechaza uno de los intentos y por qué debe volver a tomar la decisión.

## Qué significa el error 40001

PostgreSQL puede devolver **SQLSTATE `40001`**, llamado `serialization_failure`, cuando no puede confirmar una transacción como parte de un resultado serializable. El error puede aparecer durante una sentencia o al confirmar; no conviene programar suponiendo un punto concreto.

El intento que falla debe descartarse. Si se decide reintentar, hay que abrir una transacción nueva y repetir las lecturas y la lógica que decidió qué escribir. PostgreSQL recomienda reintentar la transacción completa porque el motor no conoce todas las decisiones de la aplicación. [Tratamiento de errores de serialización](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html).

<img src="/assets/visuals/database-series/reintento-serializable.svg" alt="Dos solicitudes leen dos personas de guardia. Una confirma, la otra recibe 40001, vuelve a leer y rechaza la baja al quedar una persona activa." width="1020" height="310" loading="lazy" style="width:100%;height:auto" />

Si solo repitiéramos el último `UPDATE`, estaríamos reutilizando la decisión «hay dos personas» después de que el estado haya cambiado. La transacción nueva debe comprobar de nuevo la regla, aunque el resultado sea rechazar la solicitud.

## Una operación completa por intento

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/serializable-retry) usa un cliente de PostgreSQL reservado para cada solicitud. Esta es la parte central de la función; el laboratorio añade una barrera de prueba para coordinar las dos lecturas iniciales:

```js
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
  try {
    const { rows } = await client.query(
      'SELECT id, active FROM retry_lab.on_call ORDER BY id',
    )
    const person = rows.find((row) => row.id === id)
    const active = rows.filter((row) => row.active).length

    if (!person || !person.active || active <= 1) {
      await client.query('ROLLBACK')
      return { outcome: 'rejected', attempt }
    }

    await client.query(
      'UPDATE retry_lab.on_call SET active = false WHERE id = $1',
      [id],
    )
    await client.query('COMMIT')
    return { outcome: 'committed', attempt }
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'Rollback no confirmado')
    }
    if (error.code !== '40001' || attempt === maxAttempts) throw error
  }
}
```

Cada vuelta abre un bloque nuevo y vuelve a leer. El límite evita que la solicitud quede reintentando indefinidamente. Si el rollback falla, el ejemplo comunica ambos errores y deja de usar ese cliente para la operación; con un pool, el código que administra la conexión debe descartarla si no puede asegurar que está sana.

El ejemplo reintenta únicamente `40001`. Un **deadlock** tiene otro código, `40P01`, y puede requerir una política de reintentos propia. Una infracción de unicidad, `23505`, puede representar un conflicto transitorio o un dato definitivamente inválido: no conviene repetirla sin entender el caso. [Códigos y decisiones de reintento](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html).

## Reproduce el conflicto

Con Linux, Docker Compose, Node.js y pnpm, clona el repositorio de ejemplos:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/serializable-retry
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
./run.sh
```

El script crea un PostgreSQL local aislado y lo elimina al terminar. Requiere acceso del host a la red bridge de Docker; Docker Desktop puede necesitar una adaptación. El setup elimina el esquema ficticio `retry_lab`: no lo conectes a una base real.

La prueba detiene las dos transacciones después de leer dos personas activas. Cuando ambas han llegado a la barrera, permite que continúen. La ejecución comprueba:

| Comprobación | Resultado |
| --- | --- |
| Solicitudes simultáneas | Una se confirma y la otra se rechaza en su segundo intento |
| Estado final | Queda una persona activa |
| Dos errores `40001` inyectados con límite de dos | Se agota el presupuesto y se devuelve el error |
| Error `23505` inyectado | Se devuelve sin repetir |

El conflicto concurrente se produce en PostgreSQL; los errores de la última parte se inyectan para probar la política de la aplicación. No se afirma qué solicitud gana ni si el error real ocurre en el `UPDATE` o en el `COMMIT`.

## Qué no resuelve este bucle

No envíes correos, cobres ni llames a un proveedor externo dentro de un bloque que puede repetirse como si esas acciones formaran parte del rollback. La base de datos no puede deshacer una llamada HTTP. Para efectos externos necesitas un diseño explícito de entrega e idempotencia; el [transactional outbox](/posts/transactional-outbox-inbox-eventos) es una opción para estudiar según el problema.

Tampoco confundas un `40001` recibido del servidor con perder la conexión mientras esperas la respuesta de `COMMIT`. En este último caso la aplicación puede no saber si la transacción llegó a confirmarse. Repetir a ciegas podría duplicar una operación; necesitas una forma de identificarla y consultar o reconciliar su resultado.

Bajo contención, varios reintentos inmediatos pueden volver a chocar. En producción considera un presupuesto, un deadline y una espera con **backoff y jitter**, además de medir los abortos. La estrategia debe adaptarse a la operación y no convierte en segura una regla que otros caminos de escritura ignoran.

## Referencias

- [PostgreSQL 17: tratamiento de errores de serialización](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html).
- [PostgreSQL 17: niveles de aislamiento](https://www.postgresql.org/docs/17/transaction-iso.html).
