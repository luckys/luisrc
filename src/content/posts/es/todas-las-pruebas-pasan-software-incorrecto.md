---
id: VDE-01
title: "Introducción a Verification-Driven Engineering: ¿qué nos convence de que un cambio funciona?"
published: 2026-12-23T12:01:00Z
locale: es
translationKey: vde-01
slug: todas-las-pruebas-pasan-software-incorrecto
draft: false
status: published
description: "Presento VDE, un experimento para decidir qué comprobar antes de aceptar un cambio. Empezamos con un error de inventario que se les escapa a seis pruebas."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, testing, mutation-testing, sqlite, calidad-de-software]
---

A veces llego al final de una revisión de código y me quedo un rato pensando antes de aprobar el cambio. Entiendo la solución y todas las pruebas pasan. Lo que me cuesta explicar es qué error podría haberse colado sin que ninguna de ellas lo detectara.

De esa duda nace esta serie sobre **Verification-Driven Engineering (VDE)**, o ingeniería guiada por verificación. Es el nombre provisional que le he dado a un experimento. Quiero averiguar qué cambia en la forma de diseñar software cuando, antes de escribir la solución, intentamos describir un error plausible y cómo nos daríamos cuenta de que lo hemos cometido.

A lo largo de diez artículos vamos a probar esa idea en situaciones distintas. ¿Cómo sabemos si una pantalla muestra los datos más recientes cuando las respuestas llegan desordenadas? ¿Qué tendríamos que observar para saber si un reintento provocó un segundo cobro? Al final de la serie volveremos sobre una duda que todavía tengo abierta. ¿Cuándo compensa el tiempo que dedicamos a verificar un cambio?

Para empezar, quise poner a prueba mi propio criterio. Preparé seis pruebas para una operación de reserva de inventario. Cubrían casos como dos clientes que compiten por la última unidad, una respuesta perdida y un fallo en la base de datos. Después introduje un error a propósito para ver cuál de las seis lo detectaba.

Las seis pasaron. Te propongo que veamos juntos qué se me escapó.

## Qué le pedimos a una reserva

Imagina una tienda que vende cuadernos. Cuando alguien reserva dos, retiramos esas unidades de las disponibles y conservamos un registro de la operación. Si el navegador pierde la respuesta, el cliente puede repetir la misma petición. La tienda debería recordar qué decidió la primera vez.

Para mantener pequeño el ejemplo trabajaremos con una tienda, un producto a la venta y una clave que identifica cada intento de reserva. Hay un segundo producto que debe quedar intacto. Durante el experimento nadie repone mercancía, cancela pedidos ni envía paquetes.

En esas condiciones podemos hacer una cuenta al final de cada prueba. Las unidades disponibles más las que figuran en las reservas aceptadas deben sumar las que teníamos al principio. A esa relación que esperamos conservar al pasar de un estado válido a otro la llamamos **invariante**.

Con tres cuadernos y una reserva de dos, esperamos encontrar uno en el estante y dos en el registro. Si el código devuelve `reserved` pero siguen quedando dos en el estante, acabamos de inventarnos un cuaderno. La respuesta por sí sola resulta insuficiente para descubrirlo.

## El error cabe en un parámetro

En `inventory.py` hay una operación que intenta retirar las unidades solicitadas. Esta es la parte que nos interesa por ahora.

```python
changed = db.execute(
    "UPDATE stock SET units = units - ? WHERE sku = 1 AND units >= ?",
    (quantity, quantity),
).rowcount
```

El primer interrogante representa cuánto vamos a restar. El segundo indica cuánto debe quedar disponible **antes** de hacer la resta para admitir el pedido. En una reserva de dos unidades ambos parámetros valen dos, aunque representan decisiones distintas.

Si la fila se actualiza, registramos la reserva como aceptada. Si no se actualiza, registramos que faltaban existencias. El ejemplo presupone que el producto existe y que la cantidad se ha validado. Si el catálogo admitiese productos eliminados, tendríamos que decidir qué respuesta dar en ese caso.

Ahora cambia mentalmente el par de argumentos por `(1, quantity)`. La tienda sigue rechazando al cliente que pide más unidades de las disponibles. También descuenta correctamente la última unidad cuando dos compradores compiten por ella. El error aparece al aceptar una reserva de varias unidades.

<a href="/assets/visuals/vde/todas-las-pruebas-pasan-software-incorrecto.svg"><img src="/assets/visuals/vde/todas-las-pruebas-pasan-software-incorrecto.svg" width="880" height="510" loading="lazy" alt="Con tres unidades, una reserva de una deja dos en ambos programas. Una reserva de dos deja una en el original y dos en la variante defectuosa." style="max-width:100%;height:auto" /></a>

Prueba a pedir los tres cuadernos. Después pide cuatro. Fíjate en qué situación una entrada más grande deja de ser útil para descubrir este fallo.

<iframe src="/assets/interactive/vde/index.html?lab=1" title="¿Qué pedido distingue los programas?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Por qué las seis pruebas daban el mismo resultado

Antes de añadir otra prueba merece la pena revisar qué distingue cada una. En la tabla he resumido las entradas que llegan a la resta.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · La cantidad que se descuenta" tabindex="0">

| Situación | Qué se comprueba | Cantidad descontada con éxito |
|---|---|---|
| Dos compradores distintos | Sólo uno consigue la última unidad | Una |
| Misma petición concurrente | Se guarda una única decisión | Una |
| Respuesta perdida | Se recuerda el éxito y se rechaza cambiar la cantidad | Una |
| Petición rechazada | Se recuerda el rechazo | Ninguna |
| Entradas inválidas | Se rechazan sin escribir | Ninguna |
| Error al registrar la reserva | Se deshace la resta y se puede reintentar | Una al reintentar |

</div>

Había pruebas en las que se pedían dos cuadernos. Ese detalle puede llevarnos a descartar la cantidad como explicación. El problema es que en esas pruebas el cliente pedía más de lo que quedaba o intentaba modificar una reserva anterior. Ninguna llegaba a descontar dos.

Si repetimos mil veces la carrera por la última unidad, quizá descubramos otro problema de concurrencia. Para este error concreto, en todas esas ejecuciones el argumento correcto y el incorrecto seguirán valiendo uno.

La **cobertura de código** puede ayudarnos a localizar instrucciones que nunca se han ejecutado. Aquí la instrucción se ejecuta. Incluso podemos observar tanto una actualización que afecta a una fila como otra que no afecta a ninguna. Para distinguir los dos programas necesitamos que los valores de la resta difieran y que alguien compruebe el resultado.

## Cómo saber qué resultado esperar

En pruebas de software se llama **oráculo** al mecanismo que permite decidir si una observación es correcta. Puede ser una tabla acordada con negocio, otra implementación, una relación matemática o la revisión de una persona. El [estudio de Barr y colaboradores sobre el problema del oráculo](https://web.eecs.umich.edu/~weimerw/2021-481F/readings/testoracles.pdf) explica por qué generar muchas entradas y poder juzgar sus salidas son problemas distintos.

Una tentación al escribir la prueba es reutilizar la función que calcula cuánto descontar. Si esa función empieza a devolver siempre uno, tanto la aplicación como la expectativa pueden cambiar a la vez. Tendremos menos código duplicado a cambio de perder una forma de detectar el defecto.

En esta prueba conozco el resultado sin consultar la implementación. Me basta con contar los cuadernos. En `inventory.py` añadí este método a la clase `Inventory`.

```python
def test_partial_multi_unit_debit(self):
    self.db.execute("UPDATE stock SET units = 3 WHERE sku = 1")
    self.assertEqual(reserve(self.db, "A", 2), "reserved")
    self.verify_state(1, 1, initial=3)
```

Los dos unos de la última línea significan cosas diferentes. Debe quedar una unidad disponible y debe existir un registro de solicitud. El método `verify_state` consulta además el otro producto, suma las cantidades de las reservas aceptadas y comprueba la conservación.

¿Por qué tres y dos cuando podríamos haber usado dos y dos? Quería dejar saldo. Una implementación que vaciase siempre el estante también habría acertado al vender exactamente todo lo disponible. Con tres y dos podemos distinguirla.

## Reproduce las cuatro ejecuciones

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-01/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Necesitas Python 3 con el módulo estándar `sqlite3`. He usado Python 3.12.3 y SQLite 3.45.1. Cada prueba crea una base de datos temporal.

```bash
python3 -B mutation.py
python3 -B inventory.py
```

El primer programa prepara dos copias sucesivas de la implementación en un directorio temporal. Ejecuta cada una con y sin la prueba nueva. Comprueba también qué aserción falla. El segundo programa permite ver los nombres y el resultado de las siete pruebas del original.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · La cantidad que se descuenta" tabindex="0">

| Programa | Selección inicial | Con la reserva de dos |
|---|---|---|
| Resta la cantidad solicitada | 6 de 6 pasan | 7 de 7 pasan |
| Resta siempre uno | 6 de 6 pasan | 6 de 7 pasan |

</div>

La discrepancia está en el saldo del primer producto. La variante deja dos y la prueba esperaba uno. Un error al importar SQLite también habría producido una ejecución fallida, pero nos habría dicho muy poco sobre la capacidad de la prueba.

Este pequeño experimento aplica la idea de las [pruebas de mutación](https://stryker-mutator.io/docs/). Una mutación es un cambio deliberado en el programa. Cuando una prueba consigue distinguir la variante del original decimos que ha detectado el mutante. Si sobrevive, toca investigar. A veces los dos programas son equivalentes para todas las entradas permitidas. Otras veces estamos ante una entrada que nadie había considerado.

## Qué cambiaría en la próxima revisión

Si mañana revisara una operación parecida, empezaría por escribir una pregunta en la propia solicitud de cambios. ¿Qué pedido detectaría que la tienda siempre resta una unidad? Para responder basta con un ejemplo de tres líneas. Automatizar cientos de mutaciones podría tener sentido más adelante, cuando sepamos qué errores interesa buscar y cuánto tarda la batería de pruebas.

La nueva prueba tampoco resuelve todo lo demás. El descuento y el registro podrían funcionar en una conexión y fallar con dos escritores. El proceso de entrega podría enviar un paquete de más. Y si producto admite reservas parciales, tendríamos que revisar incluso la expectativa de esta prueba.

Te propongo otro cambio. En una copia de `inventory.py` sustituye la resta por `units = 0` y conserva un único parámetro `(quantity,)` para el umbral. Antes de ejecutar la batería, predice qué prueba debería fallar y qué saldo observarás. Si sólo obtienes un error de parámetros SQL, todavía no has reproducido el defecto que buscábamos.

Hasta aquí hemos encontrado una debilidad después de implementar la reserva. ¿Qué información habríamos necesitado si hubiéramos querido descubrirla al diseñar la operación?

---

**VDE en pruebas · 01 de 10**

Siguiente · [Verification-Driven Engineering: un experimento para decidir qué verificar antes de programar](/posts/verification-driven-engineering)
