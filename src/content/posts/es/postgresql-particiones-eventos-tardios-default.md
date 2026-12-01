---
id: DB-PARTITION-LATE-EVENTS
title: 'PostgreSQL: qué hacer con un evento tardío después de separar una partición'
published: 2026-10-17T00:10:30Z
locale: es
translationKey: database-partition-late-events-default
slug: postgresql-particiones-eventos-tardios-default
draft: true
status: draft
level: intermedio
prerequisites: [DB-PARTITIONING]
description: 'Prueba cómo una partición DEFAULT recibe datos tardíos y por qué puede impedir adjuntar de nuevo el rango correspondiente.'
author: 'Luis Ramírez Calle'
series: 'Fundamentos de bases de datos'
tags: [postgresql, particionado, retencion, bases-de-datos, operacion]
---

Un proceso separa la partición de enero para archivarla. Al día siguiente llega un evento cuya fecha también pertenece a enero. ¿Debe rechazarse, guardarse para revisión o volver a incorporarse a la tabla principal?

No hay una respuesta universal: depende de la política de retención y de la utilidad de los datos tardíos. En [particionado y retención en PostgreSQL](/posts/particionado-retencion-postgresql) dejamos este caso como ejercicio. Aquí probaremos una opción concreta y veremos un detalle que puede sorprender al reabrir el periodo.

## Una partición DEFAULT acepta lo que no encaja en otro rango

Usamos una tabla de eventos particionada por fecha, con rangos para enero y febrero y una partición **DEFAULT**. Primero creamos marzo y comprobamos que una fila del 1 de marzo entra en ese rango. Después separamos enero con `DETACH PARTITION`.

La tabla de enero conserva sus filas, pero deja de formar parte de la tabla padre. Si insertamos ahora un evento fechado el 15 de enero a través de la tabla padre, ya no existe un rango adjunto que lo reciba. Como hemos definido `DEFAULT`, PostgreSQL lo dirige allí.

Sin `DEFAULT`, esa inserción fallaría por no existir una partición compatible. Enviar el dato a `DEFAULT` evita el rechazo inmediato, pero también significa que la aplicación debe vigilar y gestionar lo que se acumula en ella.

<img src="/assets/visuals/partition-late-events/flow.svg" alt="Después de separar enero, un evento tardío entra en DEFAULT; se mueve a cuarentena para adjuntar enero y luego se reinserta en su partición." width="900" height="430" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/partition-late-events/flow.svg).

## Por qué falla el primer intento de ATTACH

Al intentar adjuntar otra vez enero, PostgreSQL necesita que la partición `DEFAULT` deje de contener filas que pertenezcan al rango de enero. En el experimento hay una fila incompatible, así que `ATTACH PARTITION` falla con una violación de constraint.

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/partition-late-events/lab.sql) captura ese error esperado dentro de un bloque PL/pgSQL y verifica que no se ha perdido la fila tardía. El fragmento siguiente representa la operación que falla:

```sql
ALTER TABLE late_lab.events ATTACH PARTITION late_lab.events_jan
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
```

Esto ocurre porque la fila todavía está en `DEFAULT`; adjuntar la tabla no la mueve automáticamente a enero. La [documentación de PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-partitioning.html) explica la validación de la tabla adjuntada y de la partición por defecto.

## Cuarentena, reincorporación y reconciliación

Para esta demostración elegimos una política: guardar temporalmente las filas tardías de enero en otra tabla, volver a adjuntar la partición y reinsertarlas a través de la tabla padre.

```sql
WITH removed AS (
  DELETE FROM late_lab.events_other
  WHERE happened_on >= '2026-01-01' AND happened_on < '2026-02-01'
  RETURNING id, happened_on, body
)
INSERT INTO late_lab.quarantine SELECT * FROM removed;

ALTER TABLE late_lab.events ATTACH PARTITION late_lab.events_jan
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

WITH removed AS (
  DELETE FROM late_lab.quarantine RETURNING id, happened_on, body
)
INSERT INTO late_lab.events SELECT * FROM removed;
```

Al reinsertar, PostgreSQL encuentra de nuevo el rango de enero y dirige la fila a esa partición. En el laboratorio todas las operaciones ocurren dentro de una transacción de una única sesión; al terminar se ejecuta `ROLLBACK`. No estamos describiendo una migración en línea ni una política completa de archivado.

En la ejecución con PostgreSQL **17.12**, las comprobaciones confirman que marzo contiene su evento, enero conserva el original y recibe el tardío, y tanto `DEFAULT` como la cuarentena terminan vacías. La consulta final muestra cuatro filas en total. Antes del reintento, la prueba también comprueba que enero separado conserva su fila original.

## Los locks y las escrituras concurrentes cambian el problema

El ejemplo no incluye otra aplicación insertando datos mientras movemos filas. En un sistema activo hay que decidir cómo impedir que llegue otro enero a `DEFAULT` entre la limpieza y el `ATTACH`, cómo reaccionar si la operación falla y quién valida los datos antes de reinsertarlos.

PostgreSQL puede necesitar examinar la tabla que se adjunta y la partición por defecto para comprobar sus restricciones; esas operaciones pueden tomar locks relevantes. Las constraints `CHECK` adecuadas pueden evitar ciertos escaneos, pero deben ser válidas y demostrar la condición requerida. No hemos medido locks ni duración con tablas grandes: consulta la [documentación de particionado](https://www.postgresql.org/docs/17/ddl-partitioning.html) y ensaya el procedimiento con tu versión y carga.

La cuarentena tampoco resuelve por sí sola el contrato de negocio. Un evento puede estar duplicado, pertenecer a un periodo que ya no debería reabrirse o necesitar autorización para conservarse. La clave primaria de ejemplo incluye fecha e identificador; no garantiza unicidad global del identificador sin la fecha.

## Ejecutar la prueba

El laboratorio usa una imagen fijada de PostgreSQL, sin red ni volúmenes del usuario. Crea un contenedor desechable y lo elimina al finalizar, también si falla un comando:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
docker pull postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
bash packages/partition-late-events/run.sh
```

El script ejecuta [lab.sql](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/partition-late-events/lab.sql) con `ON_ERROR_STOP`. Los bloques de comprobación hacen fallar la ejecución si el enrutamiento, el rechazo o los recuentos no coinciden con lo esperado. El resultado es una demostración funcional local, no una prueba de concurrencia o rendimiento.

Como ejercicio, elimina la partición `DEFAULT` en una copia del laboratorio y comprueba el error al insertar el evento tardío. Después define quién recibe esa señal y cómo conservarías el evento para investigarlo sin volver a activar automáticamente un periodo archivado.

## Referencias

- [PostgreSQL 17: particionado declarativo y ATTACH](https://www.postgresql.org/docs/17/ddl-partitioning.html).
- [PostgreSQL 17: ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html).
