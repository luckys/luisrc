---
id: "PS01-ACID"
title: "PaySafe: qué protege una transacción cuando fallan dos escrituras"
published: "2026-12-14T13:00:00Z"
locale: "es"
translationKey: "paysafe-acid-transactions-postgresql"
slug: "paysafe-transacciones-acid-postgresql"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["DB-ACID", "DB-TRANSACTIONS"]
description: "Reproduce con PostgreSQL un fallo entre la creación de un pedido y su registro de pago, y delimita las garantías ACID."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["postgresql", "transacciones", "acid", "typescript", "pagos"]
---

La aplicación crea un pedido, falla antes de guardar su registro de pago y devuelve un error. ¿Se ha deshecho el pedido? Depende de si ambas escrituras pertenecían a una misma transacción.

Esta es la primera entrega de **PaySafe**, una plataforma de entrenamiento en construcción para estudiar sistemas de pagos fiables. En este paso solo guardamos registros ficticios en PostgreSQL: no hay tarjetas, proveedor externo ni cobros reales. Vamos a provocar el fallo y observar la base de datos antes de atribuirle una garantía.

## El pedido y el pago interno son dos registros

Una persona solicita un pedido. La aplicación necesita registrar el pedido y crear un `Payment` que indique que existe un intento de gestión del pago. **Ese registro interno no significa que un proveedor haya cobrado**. Más adelante la serie tratará las llamadas externas, sus resultados inciertos y la conciliación.

Para este primer experimento proponemos una regla local: al finalizar la operación de creación, o se conservan ambos registros o no se conserva ninguno. Un pedido sin su registro de pago no viola necesariamente la clave foránea: esta impide que un pago apunte a un pedido inexistente, pero no obliga a que todo pedido tenga pago. Es una inconsistencia respecto a la regla propuesta para esta operación, no una fila huérfana de clave foránea.

```mermaid
sequenceDiagram
    participant App as Aplicación
    participant DB as PostgreSQL
    App->>DB: INSERT pedido
    DB-->>App: sentencia completada
    Note over App: Fallo antes de INSERT pago
    App->>DB: ¿qué registros quedaron?
```

![Comparación visual de las escrituras sin transacción y con rollback](/assets/visuals/paysafe/ps01-atomicidad.svg)

## Una sentencia no agrupa automáticamente la siguiente

El [esquema del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/db/migrations/001_init.sql) contiene dos tablas con identificadores de texto y una clave foránea. Es intencionalmente mínimo; todavía no representa importes, monedas, intentos ni estados completos del dominio.

Si el cliente no abre un bloque con `BEGIN`, PostgreSQL ejecuta cada sentencia en su propia transacción implícita. En el primer camino hacemos un `INSERT` del pedido y simulamos un error antes de insertar el pago:

```ts
await client.query(
  'INSERT INTO orders (id, description) VALUES ($1, $2)',
  [orderId, 'informe ficticio'],
);
throw new Error('injected failure after order');
```

El primer `INSERT` se completó antes de lanzar el error de la aplicación. La base no sabe que otra sentencia debía venir después y el pedido permanece. PostgreSQL explica el comportamiento de cada sentencia fuera de un bloque explícito en su [tutorial de transacciones](https://www.postgresql.org/docs/18/tutorial-transactions.html); algunas bibliotecas pueden gestionar las fronteras de otra forma, así que también hay que revisar el cliente utilizado.

## BEGIN, COMMIT y ROLLBACK delimitan la unidad local

Con una conexión de `node-postgres`, el segundo camino agrupa las escrituras:

```ts
await client.query('BEGIN');
try {
  await client.query('INSERT INTO orders (id, description) VALUES ($1, $2)', [orderId, description]);
  await client.query('INSERT INTO payments (id, order_id, status) VALUES ($1, $2, $3)', [paymentId, orderId, 'created']);
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
}
```

`BEGIN` abre la transacción; `COMMIT` confirma sus cambios; `ROLLBACK` descarta los cambios aún no confirmados. En la prueba inyectamos el mismo error después de insertar el pedido y, esta vez, ejecutamos `ROLLBACK`. Las dos consultas deben usar **el mismo cliente**: solicitar otra conexión del pool para cada sentencia puede ejecutar partes de la operación en sesiones diferentes. La [documentación de node-postgres](https://node-postgres.com/features/transactions) exige conservar el mismo cliente durante la transacción.

El ejemplo completo deja la adquisición y liberación de la conexión a quien llama. En una aplicación habría que liberarla incluso si ocurre un error y tratar por separado los fallos de conexión. En particular, si se pierde la respuesta de `COMMIT`, el cliente puede no saber si el servidor confirmó: lanzar una excepción no demuestra por sí solo que el commit no ocurrió.

## Qué observamos en PostgreSQL 18.4

Las pruebas crean un esquema aislado por caso y cuentan filas antes y después:

| Recorrido | Antes: pedidos / pagos | Después: pedidos / pagos |
| --- | ---: | ---: |
| Sin transacción, fallo entre escrituras | 0 / 0 | 1 / 0 |
| Con `ROLLBACK`, mismo fallo | 0 / 0 | 0 / 0 |
| Con `COMMIT`, sin fallo | 0 / 0 | 1 / 1 |

La [salida archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps01-atomicity.txt) procede de PostgreSQL `18.4` y cinco pruebas de integración. Además de los tres recorridos, las pruebas comprueban un error de clave foránea y la recuperación mediante `SAVEPOINT`. Los tiempos de ejecución mostrados en la salida no son un benchmark.

## Atomicidad: todas las escrituras del bloque o ninguna

La **atomicidad** agrupa los cambios de la transacción: si el bloque se revierte, PostgreSQL no conserva sus escrituras parciales como resultado confirmado. No significa que una función de aplicación sea atómica por sí misma. Tampoco incluye automáticamente una segunda base de datos, un mensaje publicado o una API externa.

Un error de SQL dentro del bloque deja la transacción en estado abortado. En la prueba, una clave foránea inválida produce `23503`; un `SELECT` posterior falla con `25P02` hasta ejecutar `ROLLBACK`. Es distinto del error de aplicación que inyectamos antes: este no aborta PostgreSQL por sí solo, por lo que el código debe decidir y ejecutar el rollback.

`SAVEPOINT` permite marcar un punto dentro del bloque. Si una sentencia posterior falla, `ROLLBACK TO SAVEPOINT` descarta los cambios posteriores a ese punto y permite continuar la transacción. **No confirma de forma independiente** lo anterior: el `COMMIT` final confirma lo que permanezca en el bloque y un rollback completo todavía podría descartarlo.

## Consistencia: la base protege las reglas que hemos expresado

La **consistencia** de ACID presupone que una transacción lleva la base de un estado válido a otro conforme a las reglas definidas. PostgreSQL puede comprobar una clave foránea o una restricción `CHECK`, pero no adivina todas las reglas de negocio. Nuestra clave foránea no impide crear un pedido sin pago, ni comprueba si un cobro externo ocurrió realmente.

Algunas reglas corresponden a constraints persistentes; otras necesitan validación de dominio, coordinación o evidencia externa. En la siguiente entrega añadiremos restricciones y veremos cómo se complementan, sin suponer que una validación previa sustituye una garantía de la base de datos.

## Aislamiento: concurrencia no equivale a ejecución serial perfecta

El **aislamiento** define cómo interactúan transacciones concurrentes. Los cambios no confirmados de una transacción no deben presentarse como confirmados a otra, pero eso no implica que todos los niveles eviten todas las anomalías. PostgreSQL ofrece distintos niveles con reglas específicas; el predeterminado habitual es `Read Committed`.

Las pruebas de esta entrega no intercalan dos transacciones para estudiar anomalías, así que no prueban protección contra carreras o dobles efectos. La serie profundizará en MVCC y aislamiento en PS03. Mientras tanto, la [documentación de PostgreSQL sobre aislamiento](https://www.postgresql.org/docs/18/transaction-iso.html) detalla el comportamiento por nivel.

## Durabilidad, WAL y el límite de la observación

La **durabilidad** se refiere a conservar lo confirmado frente a determinados fallos, bajo las condiciones de configuración y almacenamiento del sistema. PostgreSQL utiliza **write-ahead logging** (WAL): registra información necesaria para recuperar cambios antes de depender de que las páginas de datos estén escritas. Su [documentación de WAL](https://www.postgresql.org/docs/18/wal-intro.html) explica el mecanismo.

La configuración importa. Opciones como `synchronous_commit` y `fsync`, así como las garantías reales del almacenamiento, afectan al comportamiento ante fallos. Nuestro contenedor se elimina al terminar y **no hemos probado una caída de energía ni recuperación tras un crash**. Las pruebas de commit y rollback no bastan para demostrar durabilidad frente a todos los fallos de hardware.

## Una llamada al proveedor queda fuera del rollback SQL

Imagina que entre los dos `INSERT` llamamos por HTTP a un proveedor de pagos. Si el proveedor aplica un cargo y luego falla la conexión, un `ROLLBACK` local no puede deshacer ese efecto remoto. Mantener la transacción abierta durante la llamada tampoco convierte los dos sistemas en una sola transacción.

La operación puede quedar con un resultado desconocido. Más adelante necesitaremos definir identificadores, idempotencia dentro del contrato del proveedor y reconciliación; este laboratorio todavía no los implementa. La atomicidad local es una herramienta necesaria para algunas invariantes, no una promesa de cobro exactamente una vez.

## Reproducir el experimento

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con Node, pnpm, Docker y la imagen PostgreSQL indicada en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-ps01.sh
```

El script crea un contenedor desechable y un puerto local aleatorio, espera a que PostgreSQL esté listo y lo elimina al finalizar. Cada prueba crea y elimina su propio esquema. El [README](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe) detalla el entorno y las limitaciones; no uses una base con datos reales para este ejercicio.

Hemos protegido dos escrituras locales frente al fallo elegido. La siguiente pregunta es distinta: **aunque la transacción sea atómica, quién impide que se confirmen importes inválidos o referencias inexistentes?** Para responder hay que diseñar y probar las reglas de integridad, no solo añadir otro `BEGIN`.
