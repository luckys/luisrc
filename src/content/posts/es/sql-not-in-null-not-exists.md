---
id: P033-ANTI-JOIN-NULL
title: 'Por qué NOT IN puede ocultar clientes sin pedidos cuando aparece NULL'
published: 2026-12-21T13:30:00Z
locale: es
translationKey: sql-not-in-null-not-exists
slug: sql-not-in-null-not-exists
draft: true
status: draft
level: intermedio
prerequisites: [DB-SQL]
description: 'Compara NOT IN y NOT EXISTS con claves nulas a ambos lados y con una subconsulta vacía.'
author: 'Luis Ramírez Calle'
series: 'Bases de datos y persistencia'
tags: [sql, 'null', consultas, bases-de-datos]
---

Necesitas encontrar clientes sin pedidos. La consulta con `NOT IN` funcionaba hasta que una fila de pedidos llegó sin clave de cliente; ahora no devuelve un cliente que sabes que no tiene pedidos. La fila nula no coincide con él, pero tampoco permite afirmar que sea diferente.

La entrega sobre [joins, NULL y agregaciones](/posts/sql-joins-null-agregaciones) menciona esta situación. Aquí seguiremos el valor de cada predicado, incluida una clave exterior nula y una subconsulta vacía, para decidir qué consulta expresa la regla de negocio.

## El predicado puede ser desconocido

SQL utiliza tres resultados lógicos: verdadero, falso y desconocido (`UNKNOWN`). Una comparación ordinaria con `NULL` no dice que dos valores sean iguales o distintos: produce desconocido. `WHERE` conserva únicamente las filas para las que el predicado es verdadero.

![Un predicado puede ser TRUE, FALSE o UNKNOWN; WHERE conserva TRUE y descarta FALSE y UNKNOWN](/assets/visuals/sql-antijoin-null/tres-valores.svg)

Para entender el caso concreto, piensa en `2 NOT IN (1, NULL)` como la condición `2 <> 1 AND 2 <> NULL`. La primera comparación es verdadera; la segunda es desconocida. `TRUE AND UNKNOWN` sigue siendo desconocido, de modo que la fila no pasa `WHERE`.

Si la clave buscada es `1`, existe una coincidencia y el resultado es falso aunque la subconsulta también contenga `NULL`. Un nulo en la subconsulta no convierte **todos** los resultados en desconocidos. La [referencia de subconsultas de PostgreSQL 18](https://www.postgresql.org/docs/18/functions-subquery.html) describe estos casos para `NOT IN`.

## Tres candidatos y dos pedidos

El laboratorio usa una columna de clave nullable para ilustrar el caso; no es una clave primaria de cliente:

| Candidato | Clave de cliente |
| --- | ---: |
| Ana | 1 |
| Beto | 2 |
| Sin clave | NULL |

La tabla de pedidos contiene dos claves: `1` y `NULL`. Antes de aplicar `WHERE`, observamos estas expresiones:

```sql
SELECT c.name, c.customer_key,
       c.customer_key NOT IN (
         SELECT o.customer_key FROM orders o
       ) AS not_in,
       NOT EXISTS (
         SELECT 1 FROM orders o WHERE o.customer_key = c.customer_key
       ) AS not_exists
FROM candidates c;
```

| Candidato | `NOT IN` | `NOT EXISTS` |
| --- | --- | --- |
| Ana, clave 1 | FALSE | FALSE |
| Beto, clave 2 | UNKNOWN | TRUE |
| Sin clave | UNKNOWN | TRUE |

`NOT EXISTS` pregunta si existe alguna fila para la que `o.customer_key = c.customer_key` sea verdadera. Para Beto no la hay. Para la fila sin clave tampoco: `NULL = NULL` no es verdadero. Eso **no demuestra** que la persona sin clave no tenga pedidos; indica que la comparación no encontró uno identificable con esa regla.

## Elegir una política para los valores ausentes

Si la pregunta es «clientes con clave conocida que no tienen un pedido con esa clave», podemos excluir explícitamente la clave exterior nula:

```sql
SELECT c.name
FROM candidates c
WHERE c.customer_key IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM orders o WHERE o.customer_key = c.customer_key
  );
```

En el ejemplo devuelve solo Beto. Si el negocio necesita investigar las filas sin clave, trátalas como un grupo distinto en vez de llamarlas automáticamente clientes sin pedidos. Si tanto el esquema como la regla permiten afirmar que las claves deben existir, un `NOT NULL` o una restricción de integridad apropiada puede evitar parte de la ambigüedad en origen.

Otra opción es filtrar los nulos del lado derecho de `NOT IN`:

```sql
WHERE c.customer_key NOT IN (
  SELECT o.customer_key FROM orders o WHERE o.customer_key IS NOT NULL
)
```

Con al menos un pedido de clave conocida, esta forma recupera a Beto, pero la clave exterior `NULL` sigue produciendo `UNKNOWN`. Si la subconsulta filtrada queda vacía, el resultado cambia: incluso `NULL NOT IN (subconsulta vacía)` es verdadero en el experimento. Por eso conviene decidir por separado qué hacer con nulos a ambos lados y qué significa no tener filas.

<iframe src="/assets/interactive/sql-antijoin-null/explorer.html" title="Comparar NOT IN y NOT EXISTS con claves nulas y una tabla vacía" loading="lazy" width="100%" height="470" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/sql-antijoin-null/explorer.html). Cambia los pedidos entre `1 y NULL`, `solo 1` y `tabla vacía`. La tabla muestra los valores del predicado antes de `WHERE`, no una consulta nueva en tu base de datos.

## Comprobar la semántica antes de comparar rendimiento

El [laboratorio](https://github.com/luckys/luisrc/blob/posts-series/examples/sql-antijoin-null/query.py) crea las tablas en SQLite en memoria y ejecuta las cuatro expresiones de la visualización. Los resultados archivados se obtuvieron con SQLite 3.45.1, donde los booleanos aparecen como `1`, `0` y `NULL`.

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/sql-antijoin-null/query.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/sql-antijoin-null -v
node --test tests/sql-antijoin-null.test.mjs
```

Las pruebas comprueban coincidencias, nulos en ambos lados, duplicados y conjunto vacío. La prueba del visor compara sus filas archivadas con una nueva ejecución SQLite. **No hemos ejecutado PostgreSQL ni medido planes o tiempos**; la documentación de [PostgreSQL](https://www.postgresql.org/docs/18/functions-subquery.html) y la de [SQLite](https://www.sqlite.org/lang_expr.html#the_in_and_not_in_operators) permiten contrastar las reglas de las expresiones utilizadas.

No elijas `NOT EXISTS` por una promesa general de velocidad. Primero define la semántica de nulos y revisa que ambas consultas sean equivalentes para tu esquema. Después mide con el motor, índices, datos y carga reales. La [guía de operadores lógicos de PostgreSQL](https://www.postgresql.org/docs/18/functions-logical.html) muestra cómo se combinan `TRUE`, `FALSE` y `NULL`.
