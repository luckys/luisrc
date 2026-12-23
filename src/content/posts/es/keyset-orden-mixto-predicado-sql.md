---
id: P024-MIXED-ORDER
title: 'Paginación keyset con orden mixto: por qué una sola comparación de tuplas no basta'
published: 2026-12-08T02:00:00Z
locale: es
translationKey: keyset-mixed-order-sql-predicate
slug: keyset-orden-mixto-predicado-sql
draft: true
status: draft
level: avanzado
prerequisites: [P024]
description: 'Construye y comprueba el predicado de continuación para prioridad descendente y fecha e ID ascendentes.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [api, sql, paginacion, keyset, sqlite]
---

Una cola de trabajo muestra primero las tareas de mayor prioridad y, dentro de cada prioridad, las más antiguas. La primera página funciona. Al continuar con una comparación de tuplas copiada de otro listado, algunas tareas desaparecen aunque no se haya escrito ni borrado ningún dato.

La clave es que el orden mezcla direcciones. Una comparación lexicográfica simple como `(priority, created, id) < (...)` aplica el mismo sentido de comparación a los tres componentes; no reproduce por sí sola `priority DESC, created ASC, id ASC`. Vamos a construir la frontera y comprobar todas las posiciones de un conjunto pequeño con SQL real.

## El orden define qué significa «después»

La tabla del laboratorio tiene tres columnas no nulas: un `id` único, una `priority` entera y un valor entero `created` que representa un instante ficticio. No es una marca temporal real. El orden publicado es:

```sql
ORDER BY priority DESC, created ASC, id ASC
```

A mayor prioridad, antes aparece la tarea. Si dos prioridades coinciden, la tarea con menor `created` aparece antes. Si también coinciden los instantes, el ID único deshace el empate. Con nuestros siete registros, el orden completo de IDs es `1, 2, 3, 4, 5, 6, 7`.

```text
priority 3:  (created 10, id 1) → (10, 2) → (20, 3)
priority 2:  (created  5, id 4) → ( 5, 5) → (20, 6)
priority 1:  (created 10, id 7)
```

Con tamaño dos, la primera página termina en `(3, 10, 2)`. La siguiente debe comenzar por el ID 3: tiene la misma prioridad y un instante posterior. Después viene el ID 4, porque ya se agotó el grupo de prioridad 3.

## Construir el predicado por el primer componente que cambia

Una fila está después de la frontera cuando se cumple una de estas opciones:

1. Su prioridad es **menor**, porque ese campo es descendente.
2. Su prioridad coincide y su instante es **mayor**, porque ese campo es ascendente.
3. Prioridad e instante coinciden y su ID es **mayor**, para resolver el empate final.

Con los parámetros del último elemento entregado, el predicado es:

```sql
WHERE priority < :priority
   OR (priority = :priority AND created > :created)
   OR (priority = :priority AND created = :created AND id > :id)
ORDER BY priority DESC, created ASC, id ASC
LIMIT :page_size
```

Los valores son parámetros, no fragmentos SQL construidos a partir del cursor. Si añadimos un filtro, por ejemplo `tenant_id = :tenant`, debemos agrupar toda la disyunción: `WHERE tenant_id = :tenant AND ( ... OR ... OR ... )`. Sin esos paréntesis, la precedencia de `AND` y `OR` puede aplicar el filtro solo a parte de las alternativas. Además, el tenant debe proceder de una identidad autorizada, no de un token que el cliente pueda elegir libremente.

La [comparación de filas de PostgreSQL](https://www.postgresql.org/docs/17/functions-comparisons.html#ROW-WISE-COMPARISON) examina los componentes de izquierda a derecha. Para la frontera `(3, 10, 2)`, la expresión `(priority, created, id) < (3, 10, 2)` rechaza `(3, 20, 3)`: al empatar la prioridad, `20 < 10` es falso. Sin embargo, esa fila debe ir después porque `created` es ascendente. Cambiar `<` por `>` tampoco representa todo el orden: entonces las prioridades menores quedarían en el lado equivocado.

## Verificar todas las fronteras, no solo una página

El [visor de resultados archivados](/assets/interactive/keyset-orden-mixto/explorer.html) permite comparar tamaños de página de uno a cuatro. La consulta correcta concatena las páginas en el mismo orden que la consulta completa. Con tamaño dos, la consulta equivocada omite el ID 3 ya en la segunda página. Es un resultado de SQLite en memoria con siete filas fijas, no una medición de PostgreSQL ni una prueba bajo escrituras concurrentes.

[Descarga el laboratorio](/assets/laboratorios/keyset-orden-mixto.zip) y ejecútalo desde la raíz de la extracción con Python 3.12 o posterior:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/keyset-orden-mixto -p 'test_*.py'
PYTHONDONTWRITEBYTECODE=1 python3 examples/keyset-orden-mixto/run.py
```

Las pruebas comparan el recorrido completo para tamaños de uno a ocho, comprueban que no se repiten IDs y contrastan la consulta posterior a **cada fila** con el sufijo esperado del orden completo. También exigen que el ejemplo incorrecto falle para tamaño dos. Esto cubre las fronteras de este conjunto; no prueba todos los datos posibles ni reemplaza pruebas en el motor y la versión utilizados por la aplicación.

## Valores nulos y cambios de datos exigen otras decisiones

El predicado anterior supone que todas las claves son `NOT NULL`. Si una puede ser nula, hay que definir dónde se ordena y cómo se cruza esa parte de la frontera. En SQL, una comparación que necesita decidir usando `NULL` puede devolver desconocido, no verdadero o falso; por tanto, un `WHERE` no selecciona necesariamente esa fila. No extrapoles el predicado sin escribir y probar los casos nulos según el motor y el orden elegido.

El experimento tampoco modifica los registros entre consultas. Si `priority` cambia durante el recorrido, una tarea puede cruzar la frontera y aparecer de nuevo o dejar de verse. El orden correcto no crea un snapshot; la [entrega sobre escrituras entre páginas](/posts/paginacion-escrituras-concurrentes-snapshots) demuestra esa diferencia.

Un índice que acompañe filtros y orden puede ser necesario para un listado grande, pero el predicado correcto no garantiza un plan rápido. Las disyunciones, distribución de datos y motor influyen en la elección del plan. Mide con datos y consultas representativas, como en la [comparación de índices y planes](/posts/paginacion-postgresql-indices-explain-mediciones), antes de prometer un coste.

Como ejercicio, invierte solo la dirección de `created` y escribe primero el orden esperado. Después modifica la segunda alternativa y prueba todas las fronteras, incluidos los empates. No cambies el signo de las otras columnas por reflejo: cada dirección pertenece a su propio componente.

Fuentes: [ordenación de filas en PostgreSQL](https://www.postgresql.org/docs/17/queries-order.html) y [comparación de filas](https://www.postgresql.org/docs/17/functions-comparisons.html#ROW-WISE-COMPARISON), consultadas el 23 de diciembre de 2026.
