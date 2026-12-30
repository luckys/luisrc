---
id: "PS04-RACES"
title: "PaySafe: 100 peticiones, una clave y una condición de carrera en PostgreSQL"
published: "2026-12-17T13:00:00Z"
locale: "es"
translationKey: "paysafe-race-conditions-concurrency"
slug: "paysafe-condiciones-carrera-concurrencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PS03-MVCC"]
description: "Reproduce una carrera de 100 tareas y compara la comprobación previa con unicidad y control optimista en PostgreSQL."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["postgresql", "concurrencia", "condiciones de carrera", "pagos"]
---

Cien peticiones comprueban que todavía no existe una operación con la misma clave. Las cien tienen razón en el momento de consultar y, después, las cien insertan una fila. El resultado depende del orden de ejecución, aunque ninguna petición haya tomado una decisión absurda por separado.

En [PS03](/posts/paysafe-aislamiento-mvcc-postgresql) observamos qué ve cada transacción. Ahora seguiremos la decisión desde la lectura hasta la escritura y compararemos una comprobación previa con una restricción de unicidad. PaySafe es un laboratorio ficticio: las filas no representan cobros y no se llama a ningún proveedor de pagos.

## Qué es una condición de carrera

Existe una condición de carrera cuando el resultado depende de un orden de ejecución que el programa no controla. La concurrencia permite que varias tareas progresen durante intervalos solapados; no exige que las instrucciones se ejecuten literalmente al mismo tiempo en procesadores distintos. Basta con intercalar los pasos:

```text
A: SELECT → no existe
B: SELECT → no existe
A: INSERT → creada
B: INSERT → creada otra vez
```

La ventana está entre comprobar y usar el resultado, conocida como *time of check to time of use* (TOCTOU). Poner ambas sentencias en una función tampoco cierra esa ventana. Una transacción, por sí sola, no garantiza que una condición sobre una fila ausente siga siendo cierta frente a otra transacción concurrente: importa el aislamiento y qué mecanismo expresa la regla.

![Comparación de cien comprobaciones previas con cien inserciones protegidas por unicidad](/assets/visuals/paysafe/ps04-race.svg)

## La carrera reproducible: 100 tareas y una barrera

El [experimento PS04](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe/experiments/ps04-races) usa dos tablas sintéticas. La primera acepta varias filas con la misma clave lógica. La segunda declara esa clave `UNIQUE`.

En el caso inseguro, cada tarea consulta la ausencia y espera en una barrera en memoria. Solo cuando terminan las cien consultas se liberan las inserciones. Las tareas no mantienen una conexión ocupada mientras esperan: el pool tiene un máximo de doce conexiones y una se usa para la preparación. Son **100 tareas lógicas**, no una afirmación de 100 conexiones físicas simultáneas. La barrera fuerza un intercalado posible sin depender de un `sleep` oportunista.

| Variante | Resultado de la ejecución registrada |
| --- | --- |
| Consultar ausencia y luego insertar, sin unicidad | 100 comprobaciones de ausencia y 100 filas para la misma clave |
| Insertar bajo `UNIQUE` con `ON CONFLICT` | 1 inserción, 99 conflictos y 1 fila |

Estas cifras muestran el resultado de un escenario controlado, no el rendimiento máximo del sistema ni la frecuencia de este fallo en producción. La prueba no mide latencia, carga sostenida o la interacción con una red externa.

## Por qué `UNIQUE` cambia quién decide

La variante protegida delega el arbitraje de la clave al índice único de PostgreSQL. Cada tarea ejecuta una sentencia equivalente a esta sobre la tabla experimental:

```sql
INSERT INTO guarded_creations (id, logical_key, payload)
VALUES ($1, $2, $3)
ON CONFLICT (logical_key) DO NOTHING
RETURNING id;
```

Si la inserción se realiza, `RETURNING` devuelve su ID. Si otra fila entra en conflicto con la clave indicada, `DO NOTHING` omite esa inserción y no devuelve fila. En nuestro test las sentencias se confirman individualmente y termina quedando una fila. Una excepción por otra restricción que no esté cubierta por ese objetivo de conflicto puede seguir produciendo un error, como `23505` para otra unicidad.

Esto garantiza unicidad **local para la clave y la restricción definidas**, no una operación de pago idempotente completa. Por ejemplo, ¿qué ocurre si se reutiliza la misma clave con importes o monedas diferentes? El laboratorio prueba precisamente que hay conflicto con dos cargas distintas, pero **no compara su equivalencia ni decide qué respuesta corresponde**. Un diseño de idempotencia necesita definir el ámbito de la clave, la comparación de la petición, el estado persistido, la respuesta repetida y la coordinación con el proveedor externo. Una fila única no deshace por sí sola un efecto externo ya realizado. La [documentación de `INSERT`](https://www.postgresql.org/docs/18/sql-insert.html) detalla las reglas de `ON CONFLICT`.

## Control optimista: escribir solo si la versión sigue siendo la esperada

La unicidad resuelve la creación de una clave; actualizar una fila ya existente plantea otra pregunta. Supongamos que dos tareas leen un pago con versión `0` y preparan decisiones distintas. El laboratorio añade una columna de versión y realiza una comparación y actualización en una sola sentencia:

```sql
UPDATE payments
SET status = $1, version = version + 1
WHERE id = $2 AND version = $3
RETURNING version;
```

Ambas tareas intentan escribir con versión esperada `0`. En la prueba una obtiene la versión `1`; la otra no recibe ninguna fila porque ya no coincide la versión. La aplicación puede releer el estado y decidir si la intención sigue teniendo sentido. Repetir a ciegas con la versión nueva podría aplicar una decisión tomada sobre datos obsoletos.

Una respuesta vacía no distingue entre «la fila no existe» y «la versión cambió». Otra lectura puede ayudar a decidir cómo responder, pero también está sujeta a concurrencia; si la distinción debe ser atómica, hay que diseñar explícitamente esa operación y su aislamiento. El ejemplo solo compara versiones. Los estados de prueba son ficticios y **no valida si una transición es legal**. Esa responsabilidad se abordará al modelar el dominio en PS05.

## Cuándo considerar bloqueos de fila

`SELECT ... FOR UPDATE` bloquea las filas seleccionadas hasta el final de la transacción y puede hacer que otra operación incompatible espere. Resulta útil cuando hay que leer y decidir sobre filas existentes antes de modificarlas. No protege por sí solo una fila que aún no existe. Mantener el bloqueo mientras se espera a un servicio remoto amplía la duración de la espera y complica la recuperación.

Para una regla que cabe en una sentencia, a veces puede expresarse la condición en el propio `UPDATE`. Por ejemplo, una reducción hipotética de inventario podría usar `WHERE available > 0` y `RETURNING`, siempre que esa sentencia represente correctamente la invariante. Este ejemplo no está implementado en PaySafe y no resuelve reglas que involucren otras filas o sistemas.

| Mecanismo | Qué expresa | Coste o límite que hay que evaluar |
| --- | --- | --- |
| Restricción única | Una clave no puede repetirse en el ámbito definido | No compara toda la petición ni coordina un PSP |
| Versión en `UPDATE` | La fila debe conservar la versión observada | Hay que resolver el conflicto y validar la regla de negocio |
| Bloqueo de fila | Coordina operaciones incompatibles sobre filas seleccionadas | Esperas y transacciones largas; no bloquea por sí solo una fila ausente |
| Serializable | Evita anomalías de serialización entre transacciones que se confirman bajo ese nivel | Puede abortar trabajo y exige tratar `40001` |

La elección depende de la invariante y de la contención. Conviene verificar los modos y la duración de los bloqueos en la [documentación de PostgreSQL](https://www.postgresql.org/docs/18/explicit-locking.html), especialmente cuando intervienen varias tablas.

## Interbloqueos y reintentos

Imagina que A bloquea la fila 1 y necesita la 2, mientras B bloquea la 2 y necesita la 1. Ninguna puede avanzar sin que la otra libere su bloqueo: se ha formado un interbloqueo. PostgreSQL puede detectarlo y abortar una de las transacciones con `40P01`. Adquirir recursos en un orden consistente y mantener cortas las transacciones reduce oportunidades de interbloqueo, aunque no elimina todos los casos.

Según la operación, puede ser apropiado reintentar de forma acotada **toda la transacción**, también ante `40001`, reconstruyendo sus lecturas y decisiones. Hay que clasificar errores y considerar los efectos externos antes de repetir: un rollback local no revierte una llamada HTTP. El laboratorio PS04 no implementa ni mide interbloqueos, esperas, reintentos o llamadas a proveedores. La [guía de fallos de serialización](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) explica las condiciones de reintento.

Los *advisory locks* son otra herramienta para coordinar por una clave acordada por la aplicación. Sus variantes de sesión y de transacción tienen distinta duración, y solo protegen frente a participantes que usen el mismo protocolo. No sustituyen una restricción que deba cumplirse incluso cuando otro camino de escritura olvide adquirir el bloqueo.

## Ejecutar y comprobar el laboratorio

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con las dependencias y la imagen PostgreSQL indicadas en su README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-ps04.sh
```

El script crea una base desechable y la elimina al terminar; las pruebas no deben apuntar a datos reales. La [salida archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps04-races.txt) recoge una ejecución en PostgreSQL 18.4. Cambia la barrera o elimina la restricción en un entorno desechable y compara el resultado con la invariante que esperabas proteger. La siguiente pregunta es de dominio: incluso si solo gana una escritura, ¿quién determina si el nuevo estado del pago está permitido?
