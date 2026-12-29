---
id: "PS02-INTEGRITY"
title: "PaySafe: qué impide que una transacción confirme datos inválidos"
published: "2026-12-15T13:00:00Z"
locale: "es"
translationKey: "paysafe-integrity-constraints-money"
slug: "paysafe-integridad-constraints-dinero"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PS01-ACID"]
description: "Diseña y prueba reglas de integridad en PostgreSQL y TypeScript, incluidos importes, claves foráneas e identificadores externos."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["postgresql", "integridad", "typescript", "pagos", "constraints"]
---

Una transacción confirma un pedido y su registro de pago juntos. Ambos quedan guardados, pero el importe es negativo y la moneda está vacía. La operación fue atómica; el resultado sigue siendo incorrecto para las reglas que queríamos aplicar.

En [PS01](/posts/paysafe-transacciones-acid-postgresql) agrupamos escrituras locales. Ahora vamos a decidir qué datos puede rechazar PostgreSQL, qué validamos antes en TypeScript y qué no podemos deducir sin conocer el proveedor. PaySafe sigue siendo un laboratorio ficticio: no procesa cobros ni datos reales de tarjetas.

## Una regla necesita un lugar donde hacerse cumplir

Una **invariante** expresa una condición que debe cumplirse dentro de un alcance definido. Para este ejercicio proponemos que una representación monetaria tenga un entero de unidades menores no negativo y una moneda con un formato explícito. También queremos que cada intento apunte a un pago existente y que un identificador externo conocido no se repita dentro del ámbito elegido.

Esas son decisiones del ejemplo, no reglas universales de todos los proveedores. Un cargo de cero podría ser inválido para una operación de negocio y válido para otra; por eso aquí permitimos representarlo y dejamos la decisión de cada operación para el dominio. La forma `EUR` tampoco garantiza que el código exista, que la moneda esté soportada ni cuántas unidades menores corresponden a una unidad.

![Capas de validación en aplicación, PostgreSQL y proveedor](/assets/visuals/paysafe/ps02-integridad.svg)

## Tres objetos que no significan lo mismo

- **Order:** la solicitud interna, con su importe total y moneda.
- **Payment:** el registro local de una operación de pago asociada al pedido.
- **PaymentAttempt:** un intento asociado al pago, con proveedor, cuenta del proveedor e identificador externo cuando se conozca.

El [código del dominio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/packages/domain/src/models.ts) define estas formas como interfaces TypeScript. Las interfaces ayudan a expresar expectativas mientras desarrollamos, pero no validan por sí solas datos que llegan por HTTP ni filas insertadas por otra aplicación. Los estados y sus transiciones se diseñarán más adelante.

```text
Order 1 ──→ varios Payment ──→ varios PaymentAttempt
                            proveedor + cuenta + ID externo opcional
```

Esta relación es la del esquema didáctico. No afirma que todos los PSP usen estos nombres ni que una operación pueda cobrarse varias veces sin consecuencias.

## Enteros, moneda y límites de representación

Usamos `bigint` en PostgreSQL y `bigint` en TypeScript para contar unidades menores sin depender de coma flotante binaria. El objeto `Money` acepta valores entre `0` y `9.223.372.036.854.775.807`, el máximo del `bigint` con signo de PostgreSQL, y exige tres letras ASCII mayúsculas para la moneda:

```ts
const price = Money.fromMinor(1250n, 'EUR');
price.toDatabase(); // { amountMinor: '1250', currency: 'EUR' }
```

El entero se pasa a la base como cadena decimal para no perder precisión al convertirlo a `number`. El ejemplo rechaza `1` como `number`: la interfaz pide `1n` o una conversión explícita y validada antes de construir el objeto. JSON no serializa `bigint` directamente; una API real necesitaría definir su formato de entrada y validación. Tampoco basta con dividir siempre por 100 para mostrar importes: la escala depende de la moneda y del contrato utilizado.

`Money` rechaza valores negativos, fuera del rango y monedas con forma incorrecta antes de ejecutar SQL. La base vuelve a aplicar sus propias restricciones porque puede recibir escrituras desde otros caminos. Una validación mejora el error al consumidor; la otra protege lo persistido incluso si se omite la primera.

## Constraints: lo que PostgreSQL puede rechazar

La [migración del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/db/migrations/002_integrity.sql) amplía las tablas y crea los intentos:

```sql
ALTER TABLE payments
  ADD COLUMN amount_minor bigint NOT NULL,
  ADD COLUMN currency text NOT NULL,
  ADD CONSTRAINT payments_amount_nonnegative CHECK (amount_minor >= 0),
  ADD CONSTRAINT payments_currency_shape CHECK (currency COLLATE "C" ~ '^[A-Z]{3}$');
```

La clave primaria identifica cada fila; la clave foránea de `payment_attempts.payment_id` exige que exista el pago. `NOT NULL` exige un valor y `CHECK` comprueba la expresión. Son complementarios: en PostgreSQL un `CHECK` que evalúa a desconocido por un `NULL` no lo rechaza por sí solo. La [documentación oficial de constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) explica sus reglas.

Las pruebas ejecutadas con PostgreSQL 18.4 observaron estos errores:

| Intento ficticio | Resultado esperado | SQLSTATE |
| --- | --- | --- |
| Pago con pedido inexistente | Violación de clave foránea | `23503` |
| Importe negativo o moneda vacía | Violación de `CHECK` | `23514` |
| Moneda `NULL` | Violación de `NOT NULL` | `23502` |
| ID externo repetido en el mismo ámbito | Violación de unicidad | `23505` |

Los [SQL de ejemplo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/experiments/ps02-constraints/invalid-data.sql) están preparados para ejecutarse **por separado** en un esquema desechable. Si se agrupan en una transacción, un error SQL aborta el bloque hasta hacer rollback o volver a un savepoint, como vimos en PS01.

## Un identificador externo necesita un ámbito

El ID de un proveedor no tiene por qué ser global entre todos sus clientes. En este ejercicio suponemos que su ámbito es la combinación `(provider, provider_account, provider_operation_id)`. Antes de usarla en una integración real habría que comprobar el contrato del proveedor y si existen otros ámbitos, como tenant o entorno de pruebas.

```sql
CREATE UNIQUE INDEX payment_attempts_provider_operation_unique
  ON payment_attempts (provider, provider_account, provider_operation_id)
  WHERE provider_operation_id IS NOT NULL;
```

Un **índice único parcial** solo incluye filas que cumplen su condición. Aquí permite guardar varios intentos sin identificador externo conocido y rechaza dos filas con el mismo ID cuando proveedor y cuenta coinciden. El mismo texto en otra cuenta o en otro proveedor se admite según esta hipótesis.

Por defecto, una restricción `UNIQUE` ordinaria de PostgreSQL también permite varios `NULL` porque los considera distintos; existe `NULLS NOT DISTINCT` cuando se necesita otra semántica. El índice parcial hace explícito que solo indexamos IDs conocidos. Ni la ausencia de ID ni la unicidad local demuestran que un proveedor no haya aplicado un efecto: esa es una cuestión de idempotencia y conciliación que todavía no implementamos. [PostgreSQL documenta](https://www.postgresql.org/docs/18/indexes-partial.html) el alcance de los índices parciales.

## Por qué consultar antes no evita una carrera

Un servicio puede preguntar si existe el ID y, si no encuentra nada, insertar. Pero dos transacciones pueden hacer esa consulta antes de que cualquiera confirme:

```text
Sesión A                         Sesión B
SELECT → 0                       SELECT → 0
INSERT ID externo
COMMIT
                                 INSERT mismo ID → 23505
```

En la prueba, ambas sesiones observaron cero filas antes de insertar. Una confirmó; la otra recibió `23505`; al final quedó una fila para esa combinación. La comprobación previa puede ser útil para responder mejor en casos habituales, pero el índice protege la unicidad cuando las peticiones compiten. La aplicación debe tratar el conflicto y decidir qué respuesta corresponde; no debería convertir cualquier error de base de datos en «pago realizado».

Esta prueba verifica una propiedad local del índice con dos conexiones y un caso concreto. No demuestra idempotencia de la operación completa, tratamiento de timeouts ni efectos externos únicos.

## Qué permite todavía el esquema

Las restricciones no conocen todas las reglas del negocio. Una prueba inserta otro pago con importe y moneda distintos a los del pedido, y la base lo acepta. Eso no decide si la operación es válida: podría haber reglas de pagos parciales o conversión aún no definidas. Si el producto exige una relación concreta entre filas, primero hay que especificarla y después elegir dónde y cómo protegerla bajo concurrencia.

También siguen sin implementarse autenticación, permisos, transiciones de estado, envío a un PSP, idempotencia y conciliación. Una transacción puede confirmar datos que cumplen las restricciones actuales y aun así no representar una operación de negocio correcta.

## Una migración también es una decisión de compatibilidad

`002_integrity.sql` se aplica después de PS01 **sobre un esquema vacío**. Añade columnas obligatorias sin inventar un importe para pedidos anteriores. La prueba intenta aplicarla a un esquema con un pedido antiguo y obtiene `23502`; tras hacer rollback, el pedido anterior sigue presente.

En una base con datos reales haría falta una estrategia por fases: añadir campos compatibles, determinar y completar valores fiables, medir registros pendientes y endurecer restricciones cuando los consumidores y datos estén preparados. No hemos implementado ese backfill ni un despliegue sin interrupciones. La [entrega sobre evolución de esquema](/posts/migraciones-base-datos-sin-romper-aplicacion) desarrolla el problema de compatibilidad.

## Reproducir y decidir qué falta

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con las dependencias y la imagen indicadas en su README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-ps02.sh
```

El script levanta PostgreSQL desechable en un puerto local aleatorio y lo elimina al finalizar. Las seis pruebas cubren validación monetaria, restricciones, ámbito de IDs, concurrencia, límites del esquema y migración sobre datos anteriores. La [salida archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps02-constraints.txt) conserva lo observado; no usa datos reales.

Hemos expresado algunas reglas y comprobado cómo reacciona PostgreSQL. Queda una pregunta: **aunque el esquema impida esos valores y duplicados, qué ve cada transacción mientras otra modifica los mismos registros?** La siguiente entrega estudiará aislamiento y MVCC.
