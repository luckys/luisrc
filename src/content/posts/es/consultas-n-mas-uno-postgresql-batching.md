---
id: DB-N-PLUS-ONE
title: 'Consultas N+1 en PostgreSQL: cómo detectarlas y agrupar lecturas'
published: 2026-10-17T00:09:00Z
locale: es
translationKey: database-n-plus-one-batching
slug: consultas-n-mas-uno-postgresql-batching
draft: true
status: draft
level: intermedio
prerequisites: [DB-SQL, DB-PLANS]
description: 'Reproduce consultas N+1 con PostgreSQL y compara el resultado con una lectura por lotes, incluyendo paginación, clientes sin pedidos y límites de consistencia.'
author: 'Luis Ramírez Calle'
series: 'Fundamentos de bases de datos'
tags: ['postgresql', 'sql', 'rendimiento', 'backend', 'observabilidad']
---

Una pantalla muestra 25 clientes con sus pedidos. La consulta que obtiene los clientes es rápida y la consulta que obtiene los pedidos de uno también. Sin embargo, la pantalla tarda más de lo esperado porque la segunda consulta se ejecuta 25 veces.

Este patrón se conoce como **N+1**: una consulta inicial devuelve N elementos y después se hace otra consulta por cada uno. Un plan de ejecución puede mostrar que una de esas consultas es barata, pero no revela por sí solo cuántas veces la aplicación la repite.

En esta entrega de **Fundamentos de bases de datos** partimos de [JOIN y agregaciones](/posts/sql-joins-null-agregaciones) y de [EXPLAIN ANALYZE](/posts/explain-analyze-postgresql). Compararemos dos formas de obtener los mismos datos y verificaremos la diferencia con PostgreSQL.

## De dónde salen las 26 consultas

La primera consulta obtiene una página de clientes. Después, un bucle pide los pedidos de cada cliente por separado:

```js
const customers = await db.query(
  'SELECT id, name FROM customers ORDER BY id LIMIT $1',
  [25],
)

for (const customer of customers.rows) {
  const orders = await db.query(
    'SELECT id, customer_id, amount_minor FROM orders WHERE customer_id = $1 ORDER BY id',
    [customer.id],
  )
  // Asociar orders.rows al cliente.
}
```

Para una página con 25 clientes, el total es `1 + 25 = 26`. Si la página contiene 10, son 11. No confundas el tamaño máximo de página con el número real de filas devueltas. El código usa parámetros en lugar de construir SQL con valores interpolados.

<img src="/assets/visuals/database-series/n-plus-one.svg" alt="Comparación: 25 clientes producen 26 consultas con N más uno y dos con lectura por lotes." width="1000" height="360" loading="lazy" style="width:100%;height:auto" />

En el ejemplo las consultas se esperan una detrás de otra. Lanzarlas en paralelo puede reducir parte de la espera en ciertas condiciones, pero mantiene el número de consultas y puede aumentar la presión sobre el pool y la base de datos. Conviene medir antes de elegir.

## Agrupa los identificadores de la página

En lugar de pedir los pedidos de uno en uno, podemos obtenerlos con una segunda consulta para todos los identificadores de la página:

```js
const ids = customers.rows.map((customer) => customer.id)
if (ids.length === 0) return []

const orders = await db.query(
  `SELECT id, customer_id, amount_minor
   FROM orders
   WHERE customer_id = ANY($1::int[])
   ORDER BY customer_id, id`,
  [ids],
)
```

En PostgreSQL, `ANY` compara `customer_id` con los elementos del array. El parámetro sigue siendo un valor, no una cadena de SQL construida con IDs. Después agrupamos las filas por `customer_id` y asignamos una lista vacía a quien no tiene pedidos. [Comparaciones con arrays en PostgreSQL](https://www.postgresql.org/docs/17/functions-comparisons.html) y [consultas parametrizadas de node-postgres](https://node-postgres.com/features/queries).

```js
const byCustomer = new Map(ids.map((id) => [id, []]))
for (const order of orders.rows) {
  byCustomer.get(order.customer_id).push(order)
}
const result = customers.rows.map((customer) => ({
  ...customer,
  orders: byCustomer.get(customer.id),
}))
```

El resultado conserva el orden de clientes de la primera consulta. El orden de pedidos procede del `ORDER BY` de la segunda. Sin un orden explícito, no debemos depender del orden en que PostgreSQL entregue las filas.

## Compruébalo con una base de datos real

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/n-plus-one) utiliza datos ficticios, Node.js y PostgreSQL en Docker. Crea 25 clientes; 24 tienen tres pedidos cada uno y el último no tiene ninguno. Una prueba compara los objetos completos devueltos por las dos estrategias y cuenta las llamadas realizadas por cada una.

En Linux, con Docker Compose, Node.js y pnpm instalados:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/n-plus-one
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
./run.sh
```

El script crea un proyecto Compose aislado y lo elimina al terminar. Necesita que el host pueda acceder a la red bridge de Docker; en Docker Desktop puede requerir adaptar la conectividad. El setup elimina el esquema ficticio del laboratorio, así que no lo conectes a una base de datos real.

| Comprobación | Resultado observado |
| --- | --- |
| Clientes y pedidos obtenidos | 25 clientes y 72 pedidos en ambas estrategias |
| Consultas N+1 | 26 |
| Consultas por lotes | 2 |
| Cliente sin pedidos | Lista vacía en ambas respuestas |
| Página vacía con batching | 1 consulta, sin buscar pedidos |

La cuenta incluye las lecturas instrumentadas, no la creación del dataset. La prueba usa una conexión y datos sin escrituras concurrentes. No mide la latencia de una API real, el tráfico entre máquinas ni el comportamiento bajo carga.

## Qué pasa con la paginación y los cambios concurrentes

Primero seleccionamos una página de clientes y después buscamos sus pedidos. Si aplicáramos `LIMIT 25` directamente a un `JOIN`, limitaríamos filas combinadas: un cliente con muchos pedidos podría ocupar buena parte de la página. Un join sigue siendo una opción, pero la paginación debe aplicarse al conjunto correcto, por ejemplo en una subconsulta o CTE.

Dos lecturas separadas pueden observar cambios entre una y otra. Si una escritura modifica los pedidos mientras se prepara la respuesta, el resultado depende de las garantías que necesite el producto y del aislamiento usado. En PostgreSQL, **READ COMMITTED** permite que sentencias distintas vean instantáneas distintas, incluso dentro de la misma transacción. Si necesitas una instantánea estable, estudia una transacción con el nivel adecuado y sus costes. [Aislamiento de transacciones](https://www.postgresql.org/docs/17/transaction-iso.html).

En una aplicación con tenants o permisos también hay que aplicar los filtros de autorización en las consultas correspondientes. Agrupar IDs no es un control de acceso. Y si una página puede contener miles de clientes o millones de pedidos, un lote enorme puede consumir demasiada memoria o transferir más datos de los necesarios: limita, pagina o divide el trabajo según el caso.

## Cómo detectarlo en una aplicación

Cuenta las consultas por petición o sigue una traza con los spans de acceso a datos. Busca patrones repetidos con el mismo SQL y distintos parámetros, y compara ese número con la cantidad de elementos devueltos. Al registrar parámetros, evita exponer datos personales o secretos.

Después verifica que la nueva consulta devuelve el mismo resultado, incluidos elementos sin relaciones y casos de paginación. Mide el tiempo completo, el número de filas y el volumen transferido. Reducir consultas es una hipótesis de mejora útil, no una garantía de que cualquier lote o join será más rápido.

Si el problema aparece en resolvers, continúa con [GraphQL y N+1](/posts/graphql-resolvers-n-mas-uno-dataloader), donde se estudia el alcance de la caché y el batching por operación.

## Referencias

- [PostgreSQL 17: comparaciones con arrays](https://www.postgresql.org/docs/17/functions-comparisons.html).
- [PostgreSQL 17: aislamiento de transacciones](https://www.postgresql.org/docs/17/transaction-iso.html).
- [node-postgres: consultas parametrizadas](https://node-postgres.com/features/queries).
