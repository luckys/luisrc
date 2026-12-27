---
id: P036-CORRELATION
title: 'PostgreSQL estima ocho filas y devuelve mil: qué cambia al conocer la correlación'
published: 2026-12-27T12:00:00Z
locale: es
translationKey: postgresql-estadisticas-correlacion-columnas
slug: postgresql-estadisticas-correlacion-columnas
draft: true
status: draft
level: intermedio
prerequisites: [DB-PLANS]
description: 'Reproduce una estimación de cardinalidad equivocada por columnas correlacionadas y comprueba el efecto de las estadísticas multicolumna.'
author: 'Luis Ramírez Calle'
series: 'Fundamentos de bases de datos'
tags: [postgresql, sql, estadisticas, rendimiento]
---

El plan esperaba ocho filas y devolvió mil. La consulta no estaba mal: lo que falló fue una hipótesis sobre los datos. El estado de un evento dependía de su tenant y las estadísticas de cada columna, consideradas por separado, no describían bien esa relación.

En esta continuación de [EXPLAIN ANALYZE](/posts/explain-analyze-postgresql) reproduciremos esa diferencia y añadiremos estadísticas multicolumna. El objetivo es entender qué cambió en la información disponible para el planner, no afirmar que una estimación más próxima siempre acelera la consulta.

## El dato conjunto cuenta otra historia

Creamos 100.000 eventos repartidos de forma uniforme entre cien tenants. Los mil del tenant 1 tienen estado `pending`; los demás tienen `done`. En conjunto, aproximadamente el 1 % pertenece al tenant 1 y el 1 % está pendiente. Pero son **las mismas filas**.

Si tratáramos ambos filtros como independientes, la intersección estimada sería aproximadamente `100.000 × 0,01 × 0,01 = 10`. La intersección real es 1.000. Esta multiplicación ilustra la intuición del error; no reproduce todos los detalles ni las muestras del optimizador de PostgreSQL.

<img src="/assets/visuals/database-series/estimaciones-correlacion.svg" alt="En 100.000 eventos, los 1.000 del tenant 1 están pendientes. Una ejecución estimó 8 filas con estadísticas por columna y 893 con estadísticas multicolumna; la consulta devolvió 1.000." loading="lazy" style="width:100%;height:auto" />

## Reproduce la diferencia en una base aislada

Con el repositorio de ejemplos y el servicio PostgreSQL de `packages/database-fundamentals` iniciado, abre `psql` como se explica en el artículo anterior. El siguiente bloque **borra el esquema `db_estimates`**: úsalo exclusivamente en la base del laboratorio.

```sql
DROP SCHEMA IF EXISTS db_estimates CASCADE;
CREATE SCHEMA db_estimates;
CREATE TABLE db_estimates.events (
  tenant_id integer NOT NULL,
  status text NOT NULL
);
INSERT INTO db_estimates.events
SELECT n % 100,
       CASE WHEN n % 100 = 1 THEN 'pending' ELSE 'done' END
FROM generate_series(1, 100000) AS n;
ANALYZE db_estimates.events;

EXPLAIN (ANALYZE, TIMING OFF)
SELECT * FROM db_estimates.events
WHERE tenant_id = 1 AND status = 'pending';
```

En una ejecución local del 27 de diciembre de 2026, PostgreSQL 18 estimó **8 filas** y devolvió **1.000**. `TIMING OFF` evita cronometrar cada nodo; `ANALYZE` sigue ejecutando la consulta. La estimación depende de estadísticas muestreadas y puede variar.

## Crear estadísticas no crea un índice

El siguiente objeto indica a PostgreSQL que recopile información conjunta; necesita un `ANALYZE` posterior para poblarla:

```sql
CREATE STATISTICS db_estimates.tenant_status (dependencies, mcv)
ON tenant_id, status FROM db_estimates.events;
ANALYZE db_estimates.events;

EXPLAIN (ANALYZE, TIMING OFF)
SELECT * FROM db_estimates.events
WHERE tenant_id = 1 AND status = 'pending';
```

En la misma ejecución la estimación pasó a **893**, frente a las mismas **1.000 filas reales**. Ambos planes usaron `Seq Scan`. No demostramos una mejora de latencia ni aislamos cuál de los dos tipos de estadística contribuyó: el experimento los activó juntos. `dependencies` registra ciertas dependencias funcionales; `mcv` registra combinaciones frecuentes. Su aplicación tiene límites, descritos en la [documentación de estadísticas del planner](https://www.postgresql.org/docs/18/planner-stats.html) y en [`CREATE STATISTICS`](https://www.postgresql.org/docs/18/sql-createstatistics.html).

El objeto no es un índice y no proporciona una ruta nueva de acceso a las filas. El planner usa las estadísticas para estimar y comparar alternativas; puede elegir el mismo plan con una estimación mejor. Mantener más estadísticas también requiere recopilarlas y almacenarlas: prioriza correlaciones que realmente afecten consultas importantes.

## Comprueba el experimento

En el laboratorio local, desde `packages/database-fundamentals`, ejecuta:

```bash
node --test --test-name-pattern='^planes: estadísticas' tests/lab.test.mjs
```

La prueba reconstruye los datos y comprueba 1.000 filas reales antes y después, además de una estimación posterior más próxima en esa ejecución. No fija las cifras 8 y 893 porque `ANALYZE` utiliza muestras. No mide carga concurrente, mejoras de consulta ni estabilidad de planes en producción. La prueba y el SQL recrean el esquema de demostración.

Para extender el ejercicio, cambia la distribución para que varios tenants tengan ambos estados y compara de nuevo las estimaciones. Anota las filas estimadas y reales para cada consulta, sin dar por buena una mejora en un parámetro como prueba de que todos los demás mejoraron.
