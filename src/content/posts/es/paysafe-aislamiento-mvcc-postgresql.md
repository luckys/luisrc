---
id: "PS03-MVCC"
title: "PaySafe: qué ve cada transacción con MVCC y aislamiento en PostgreSQL"
published: "2026-12-16T13:00:00Z"
locale: "es"
translationKey: "paysafe-isolation-mvcc-postgresql"
slug: "paysafe-aislamiento-mvcc-postgresql"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PS01-ACID", "PS02-INTEGRITY"]
description: "Intercala dos sesiones PostgreSQL para observar instantáneas, lectura no repetible y write skew bajo distintos niveles de aislamiento."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["postgresql", "mvcc", "aislamiento", "concurrencia", "pagos"]
---

Dos transacciones consultan una regla, ambas deciden que pueden continuar y las dos confirman. Cada una hizo lo que su código decía; juntas dejan el sistema en un estado que el equipo no quería permitir.

En [PS02](/posts/paysafe-integridad-constraints-dinero) protegimos algunas filas con restricciones. Ahora estudiaremos qué observa una transacción mientras otra modifica datos. Usaremos PostgreSQL 18.4 y dos conexiones reales; PaySafe sigue siendo un laboratorio ficticio, sin proveedor de pagos ni cobros reales.

## Una instantánea no es una copia permanente de la base

PostgreSQL utiliza **MVCC** (*multiversion concurrency control*): conserva versiones de filas y decide cuáles son visibles para una consulta según su instantánea. Esto permite que una lectura ordinaria no necesite esperar a una escritura concurrente en muchos casos. No significa que las versiones antiguas se conserven indefinidamente ni que toda operación esté libre de esperas.

Una instantánea responde, simplificando, a «qué cambios confirmados eran visibles para esta lectura». En **Read Committed**, cada `SELECT` ordinario obtiene una instantánea al empezar esa sentencia. En **Repeatable Read** de PostgreSQL, la instantánea de la transacción se fija al ejecutar su primera consulta o sentencia que la necesita, no necesariamente en el instante exacto de `BEGIN`, y se reutiliza para lecturas posteriores.

![Comparación de instantáneas para dos lecturas y un commit concurrente](/assets/visuals/paysafe/ps03-mvcc.svg)

Los detalles de visibilidad y las reglas de escritura son más complejos que una fotografía: una transacción también ve sus propios cambios y un `UPDATE` puede esperar por otra escritura. La [introducción a MVCC de PostgreSQL](https://www.postgresql.org/docs/18/mvcc-intro.html) describe cómo conviven lecturas y escrituras.

## Dos sesiones y una lectura no repetible

Para aislar el mecanismo creamos una tabla didáctica `provider_routes`: dos rutas ficticias, `alpha` y `beta`, empiezan habilitadas. No es el modelo completo de un PSP. La sesión A lee `alpha`; B la deshabilita y confirma; A vuelve a leerla sin terminar su transacción.

| Paso | Sesión A | Sesión B |
| --- | --- | --- |
| 1 | `BEGIN`; lee `alpha = true` | — |
| 2 | — | `BEGIN`; actualiza `alpha = false`; `COMMIT` |
| 3 | Vuelve a leer `alpha` | — |

Con `READ COMMITTED`, la segunda lectura de A devuelve `false`: es una **lectura no repetible**. Con `REPEATABLE READ`, devuelve `true` dentro de esa transacción porque A conserva la instantánea establecida por la primera consulta. Después de que A confirme y empiece otra transacción, puede ver el `false` de B.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe/experiments/ps03-isolation) incluye los bloques SQL para dos terminales. Las pruebas automatizadas esperan cada paso en orden: no dependen de pausas arbitrarias para intentar provocar el intercalado.

## Las anomalías no son sinónimos

- **Dirty read:** leer un cambio de otra transacción que aún no se ha confirmado. PostgreSQL no lo permite ni siquiera cuando se solicita `READ UNCOMMITTED`; lo trata como `READ COMMITTED`.
- **Non-repeatable read:** volver a leer una fila y obtener un valor distinto tras el commit de otra transacción. Es lo observado en el primer recorrido.
- **Phantom read:** repetir una consulta por predicado y encontrar un conjunto de filas distinto porque otra transacción confirmó inserciones o cambios. En otra prueba, el recuento de rutas activas pasa de 2 a 3 en `READ COMMITTED`; permanece en 2 dentro de `REPEATABLE READ` en PostgreSQL.
- **Lost update:** una escritura termina sobrescribiendo una modificación concurrente que debía conservarse. Su aparición depende de cómo se lean y actualicen los datos, de bloqueos y del motor; no equivale automáticamente al caso siguiente.
- **Write skew:** dos transacciones leen una condición compartida y modifican filas distintas. Cada actualización individual puede ser válida, pero el resultado conjunto puede violar la condición que ambas creían respetar.

La última situación es una anomalía de serialización. El estándar SQL y las implementaciones no son intercambiables: en particular, `REPEATABLE READ` de PostgreSQL evita lecturas fantasma en el sentido de su tabla de aislamiento, aunque el estándar permite esa anomalía en ese nivel. Conviene consultar la [matriz oficial para PostgreSQL 18](https://www.postgresql.org/docs/18/transaction-iso.html), no memorizar una tabla genérica para todos los motores.

| Nivel solicitado en PostgreSQL 18 | Dirty read | Lectura no repetible | Fantasmas | Anomalía de serialización |
| --- | --- | --- | --- | --- |
| `READ UNCOMMITTED` | No; funciona como Read Committed | Posible | Posible | Posible |
| `READ COMMITTED` | No | Posible | Posible | Posible |
| `REPEATABLE READ` | No | No | No en PostgreSQL | Posible |
| `SERIALIZABLE` | No | No | No | No entre transacciones que se confirman correctamente bajo ese nivel |

La tabla describe garantías del motor bajo sus condiciones, no el resultado de todas las combinaciones probadas por este laboratorio.

## Write skew: cada fila es válida; el conjunto no

Supongamos una regla inventada para la tabla de demostración: **debe quedar al menos una ruta habilitada**. Ambas sesiones leen que existen dos rutas activas. A deshabilita `alpha`; B deshabilita `beta`. Cada una actualiza una fila distinta:

```text
A: lee 2 activas → deshabilita alpha → COMMIT
B: lee 2 activas → deshabilita beta  → COMMIT
Resultado conjunto si ambos commits prosperan: 0 activas
```

Con `REPEATABLE READ`, en la ejecución archivada ambos commits prosperaron y quedaron **cero** rutas habilitadas. Ninguna clave primaria ni `CHECK` por fila expresaba la regla sobre el conjunto. Una instantánea estable hizo que cada transacción viera datos coherentes para ella, pero no garantizó que su decisión conjunta fuera serializable.

Con `SERIALIZABLE` y el mismo intercalado, una transacción confirmó y la otra terminó con **`SQLSTATE 40001`**; quedó una ruta activa. El motor puede rechazar una de las transacciones para evitar una ejecución no equivalente a algún orden serial. No hay que depender de que siempre falle la misma sesión o de que el error aparezca necesariamente en la misma sentencia.

## Un error de serialización exige una decisión del llamador

Ante `40001`, la aplicación puede volver a intentar **toda la transacción**, incluidas sus lecturas y decisiones, con un número de intentos y una política de espera apropiados. Repetir solo el último `UPDATE` con las decisiones tomadas desde la instantánea anterior no reconstruye correctamente la operación.

No se debe reintentar indiscriminadamente cualquier excepción. También hay que decidir qué ocurre con efectos externos que ya se hayan ejecutado: repetir una transacción local no deshace una llamada HTTP. El laboratorio solo observa el error; **no implementa un bucle de reintentos ni llama a un PSP**. La [guía de PostgreSQL sobre fallos de serialización](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) trata la necesidad de repetir la lógica completa.

`SERIALIZABLE` no es un gran bloqueo global que obligue a procesar todo de uno en uno. PostgreSQL detecta dependencias potencialmente incompatibles y puede abortar trabajo; eso implica coste de seguimiento y reintentos. El nivel apropiado depende de la invariante, la contención, la latencia tolerable y el coste de recuperar una operación.

## MVCC y bloqueos resuelven problemas relacionados

Una lectura ordinaria con MVCC y una actualización tienen comportamientos distintos. PostgreSQL también ofrece bloqueos de fila, como `SELECT ... FOR UPDATE`, y restricciones únicas para coordinar escrituras. Un bloqueo puede hacer esperar a otra transacción; mantenerlo durante una llamada externa puede alargar esa espera. Hay que medir y diseñar el alcance, no elegir un mecanismo por su nombre.

En PS02 comprobamos que el índice único impide duplicar un ID externo conocido en el ámbito definido, incluso si dos sesiones consultaron antes que no existía. Esa restricción protege **esa unicidad local** en los niveles utilizados; no protege por sí sola la regla inventada de «al menos una ruta activa» ni un efecto de cobro externo. Para la regla entre filas podrían estudiarse serialización con reintento o un diseño de coordinación explícita, siempre que todos los caminos relevantes respeten el protocolo. Una transacción serializable no inventa la regla: la aplicación debe leerla y aplicarla correctamente.

## Reproducir el experimento

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con Node, pnpm, Docker y la imagen PostgreSQL indicada en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-ps03.sh
```

El script crea un contenedor desechable y cada prueba usa un esquema aislado. Las siete pruebas cubren visibilidad de cambios confirmados y no confirmados, inserciones bajo dos niveles y el caso de write skew. La [salida archivada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps03-isolation.txt) conserva lo observado en PostgreSQL 18.4. No es una prueba de carga ni demuestra todas las invariantes del futuro sistema.

Conocer la instantánea explica por qué una comprobación puede quedar obsoleta. La siguiente pregunta es práctica: **qué mecanismo usamos para impedir que dos peticiones creen o cambien el mismo pago?** En PS04 compararemos restricciones, actualizaciones atómicas y formas explícitas de coordinar escrituras.
