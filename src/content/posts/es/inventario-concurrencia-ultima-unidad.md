---
id: VDE-05
title: "Dos clientes compran la última unidad y el inventario nunca es negativo"
published: 2026-12-23T12:05:00Z
locale: es
translationKey: vde-05
slug: inventario-concurrencia-ultima-unidad
draft: true
status: draft
description: "Reproduce una sobreventa paso a paso. Explora seis órdenes de ejecución, prueba la reserva en SQLite y comprueba qué garantías sobreviven al cambio."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, concurrencia, sqlite, bases-de-datos]
---

Sólo queda un ejemplar de un libro. Ana y Bruno lo reservan casi al mismo tiempo y los dos reciben una confirmación. Abres la tabla de inventario y ves un cero. La restricción que impide almacenar cantidades negativas sigue activa. Tampoco hay errores en las transacciones.

¿Dónde buscarías la unidad que falta?

El dato que permite descubrir el problema está repartido entre dos lugares. El inventario nos dice cuántos libros podemos ofrecer a partir de ahora. Las reservas nos dicen cuántos hemos prometido entregar. Es posible que cada fila, leída por separado, tenga un valor perfectamente razonable.

En esta entrega de **VDE en pruebas** vamos a estudiar la sobreventa de tres maneras complementarias. Primero reconstruiremos los pasos en papel. Después exploraremos los órdenes posibles en un modelo pequeño. Por último veremos qué ocurre cuando dos sesiones reales de PostgreSQL compiten por una fila y cómo cambia el diseño con SQLite.

## Qué ocurrió entre el uno y el cero

Imagina que en la aplicación se ejecuta una consulta para obtener las unidades disponibles. Si quedan suficientes, calculamos en memoria el nuevo saldo, lo escribimos y registramos la reserva. Ana y Bruno quieren una unidad cada uno.

<a href="/assets/visuals/vde/inventario-concurrencia-ultima-unidad.svg"><img src="/assets/visuals/vde/inventario-concurrencia-ultima-unidad.svg" width="880" height="510" loading="lazy" alt="Ana y Bruno leen uno. Bruno escribe cero y confirma una reserva. Ana también escribe cero y confirma otra. Hay dos compromisos sobre una unidad." style="max-width:100%;height:auto" /></a>

La primera resta es correcta. La segunda también lo es para el valor que leyó Ana. Lo que ha dejado de ser válido es utilizar aquel valor para tomar una decisión ahora. Al escribir el mismo cero, la segunda actualización oculta el efecto que deberíamos haber observado en el saldo. Es una forma de **actualización perdida**.

En una tienda sin reposiciones, entregas ni cancelaciones durante la prueba, podemos exigir que la suma de las unidades disponibles y las reservadas siga siendo la inicial. Aquí obtenemos `0 + 2 = 2` y habíamos empezado con una.

Incluso esa condición se queda corta. Una aplicación que rechace a ambos compradores dejará `1 + 0 = 1`. Para este escenario hemos acordado que, si las dos operaciones terminan normalmente, un comprador debe conseguir el libro y el otro recibir una respuesta de falta de existencias. Nos da igual quién gane.

## Seis formas de ordenar dos compras

Vamos a reducir cada operación a dos pasos. La primera vez que aparece una letra, el cliente lee. La segunda intenta confirmar su reserva. En el modelo agrupamos la escritura y el registro en un único paso. Esa simplificación deja fuera posibles fallos entre ambos, que estudiaremos en la base de datos.

Tenemos cuatro huecos. Si elegimos dos para Ana, los otros dos corresponden a Bruno. Hay seis maneras de hacerlo conservando el orden interno de cada comprador. Antes de avanzar el simulador, intenta predecir en qué órdenes el segundo lector verá ya el cero.

<iframe src="/assets/interactive/vde/index.html?lab=5" title="Avanza una operación cada vez" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-05/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Para recorrer todas las combinaciones ejecuta este programa con Python 3.

```bash
python3 -B schedules.py
```

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Dos reservas y una sola unidad" tabindex="0">

| Orden | Usa el saldo leído al principio | Decide y descuenta en un paso |
|---|---|---|
| AABB | Una reserva | Una reserva |
| ABAB | Dos reservas | Una reserva |
| ABBA | Dos reservas | Una reserva |
| BAAB | Dos reservas | Una reserva |
| BABA | Dos reservas | Una reserva |
| BBAA | Una reserva | Una reserva |

</div>

En `schedules.py` la variable `reads` conserva lo que vio cada comprador. La línea que cambia el resultado es `observed = available if recheck else reads[client]`. Cuando usamos el saldo vigente, la decisión y la escritura suceden antes de que el modelo permita avanzar al otro comprador.

Ese último detalle importa. Si en un programa real añadimos otra consulta inmediatamente antes de escribir, otro proceso todavía podría intercalarse entre la segunda consulta y la actualización. Para trasladar la solución necesitamos una operación que conserve la relación entre comprobar y descontar.

Cuatro de los seis órdenes producen una sobreventa en la variante defectuosa. Sería un error concluir que dos de cada tres compras concurrentes en producción fallarán. No hemos medido con qué frecuencia ocurre cada orden, ni hemos representado todas las operaciones del servidor.

## Qué hace PostgreSQL cuando hay un escritor esperando

He preparado un segundo laboratorio con PostgreSQL 18.4 y el nivel de aislamiento `READ COMMITTED`. Necesitas Docker en funcionamiento y Python 3. El script crea un contenedor temporal sin publicar puertos ni montar directorios del equipo. La primera ejecución necesita disponer de la imagen.

```bash
docker pull postgres:18.4
python3 -B postgres.py
```

En `postgres.py` hay dos sesiones `psql`. Ambas leen una unidad. La primera actualiza la fila dentro de una transacción que todavía está abierta. La segunda envía su actualización. Antes de permitir que la primera confirme, el programa consulta `pg_stat_activity` hasta observar que la segunda sesión está esperando un bloqueo. Si no consigue observarlo en el plazo previsto, el ensayo se interrumpe.

¿Por qué tomarse esa molestia en lugar de esperar medio segundo? En una máquina rápida la segunda sesión podría haber llegado a tiempo y en otra seguir arrancando. El tiempo de espera sería una suposición sobre el orden que queremos estudiar. La vista de actividad nos permite observarlo en este entorno controlado.

Esta es la consulta que genera el programa para Ana en la variante que protege el descuento, con el formato adaptado para leerlo.

```sql
WITH taken AS (
    UPDATE stock
    SET units = units - 1
    WHERE id = 1 AND units >= 1
    RETURNING id
)
INSERT INTO reservations SELECT 'A' FROM taken;
```

La expresión `RETURNING` produce una fila por actualización. La inserción consume ese resultado. Si el descuento no encuentra una fila elegible, tampoco se registra una reserva. Es una manera de mantener unidos dos efectos que antes podían divergir.

Para provocar el fallo sustituimos la actualización por `SET units = 0 WHERE id = 1`. El cero representa el cálculo efectuado con la lectura inicial. Al liberarse el bloqueo sigue existiendo una fila con ese identificador. El segundo comprador vuelve a escribir cero y recibe una fila para su reserva.

En la variante condicional, PostgreSQL [vuelve a evaluar la condición sobre la versión actualizada de la fila](https://www.postgresql.org/docs/18/transaction-iso.html#XACT-READ-COMMITTED) después de que el primer escritor confirme. La fila tiene cero unidades y deja de cumplir `units >= 1`. Estos son los resultados observados.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · Dos reservas y una sola unidad" tabindex="0">

| Escritura en PostgreSQL 18.4 | Disponibles | Reservas |
|---|---|---|
| Guardar el cero ya calculado | 0 | 2 |
| Descontar si sigue quedando una unidad | 0 | 1 |

</div>

Los dos casos usan transacciones. El bloqueo ordena las escrituras, pero en la primera variante la segunda sentencia ya ha perdido la información que habría permitido rechazar el pedido.

## El problema adicional de repetir una reserva

Ahora supón que las dos peticiones pertenecen a Ana. La tienda confirmó la reserva pero la respuesta se perdió y su navegador volvió a intentarlo. ¿Debe devolverle que se ha quedado sin libro?

En el ejemplo de SQLite utilizamos una clave estable para identificar la intención. Cada solicitud nueva recibe una decisión y las repeticiones con la misma cantidad recuperan la anterior. Reutilizar la clave para otra cantidad se considera un conflicto. En esta tienda también guardamos los rechazos. Si queremos volver a intentarlo tras una reposición, tendremos que iniciar otra operación.

```bash
python3 -B inventory.py
```

En `inventory.py` se utiliza [`BEGIN IMMEDIATE`](https://www.sqlite.org/lang_transaction.html) para iniciar una transacción de escritura antes de consultar la clave. SQLite admite un escritor a la vez. Si no puede adquirir ese acceso en el tiempo configurado, la aplicación puede recibir un error de contención. Confundir ese error con falta de inventario daría al cliente una respuesta incorrecta.

Las siete pruebas utilizan bases temporales. En una de ellas dos conexiones independientes intentan reservar con la misma clave. Esperamos dos respuestas de éxito y una sola decisión registrada. En otra provocamos un error mediante un [trigger de SQLite](https://www.sqlite.org/lang_createtrigger.html) justo antes de guardar el resultado. La aplicación revierte la operación, comprueba el saldo y permite reintentar.

El ensayo con dos conexiones utiliza una barrera para que los trabajadores estén preparados antes de competir. Seguimos sin controlar todas las decisiones del planificador. Esa es una razón para conservar también el modelo de seis órdenes.

## Qué solución elegiría para la tienda

Si cada compra afecta a una única fila, empezar con una actualización condicional deja la regla cerca del dato que la hace cierta. Cuando necesitemos bloquear varias filas para reservar un conjunto de productos, habrá que decidir en qué orden adquirir los bloqueos y cómo recuperarse de un conflicto. Otra opción es utilizar aislamiento serializable y estar preparados para repetir una transacción abortada. El coste dependerá de la contención y del trabajo que haya que rehacer.

El ejemplo de PostgreSQL cubre dos compradores distintos. Antes de usarlo con reintentos trasladaría también la identidad de la solicitud, el registro de decisiones y las pruebas de recuperación de SQLite. Un resultado favorable en un motor no demuestra el comportamiento de otro adaptador.

Para practicar, cambia el inventario inicial a tres y haz que ambos clientes pidan dos. Define primero la cantidad que se debe registrar en cada reserva y modifica la comprobación que ahora cuenta filas. El resultado correcto dejará una unidad y dos comprometidas. Si tu verificación sigue contando una reserva como si fuera un libro, habrás encontrado un defecto en el propio modelo.

Hasta aquí hemos podido consultar el inventario y las reservas dentro de la misma base de datos. ¿Cómo haríamos esa cuenta si la confirmación del cobro estuviera en los servidores de otra empresa?

---

**VDE en pruebas · 05 de 10**

Anterior · [Cómo comprobar qué acciones debe mostrar una interfaz con un ejemplo de OpenNebula](/posts/verificar-interfaz-permisos-opennebula)

Siguiente · [El cliente ha pagado, pero nuestra aplicación no lo sabe](/posts/pagos-reintentos-respuesta-perdida)
