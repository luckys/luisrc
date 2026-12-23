---
id: VDE-06
title: "El cliente ha pagado, pero nuestra aplicación no lo sabe"
published: 2026-12-23T12:06:00Z
locale: es
translationKey: vde-06
slug: pagos-reintentos-respuesta-perdida
draft: true
status: draft
description: "Simula respuestas perdidas, reintentos y reinicios con tres registros independientes. Aprende a detectar un cobro duplicado fuera de tu tienda."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, sistemas-distribuidos, idempotencia, ecommerce]
---

Acabas de comprar un libro. La tienda lleva unos segundos mostrando «Estamos procesando el pago» y termina pidiéndote que lo intentes de nuevo. Antes de pulsar el botón ves una notificación del banco con el importe de la compra.

Desde el navegador parece una operación fallida. Desde el proveedor de pagos puede ser una operación completada. Si estás desarrollando el checkout, ¿qué debería hacer ese botón?

La respuesta depende de algo que rara vez aparece en la primera versión del diagrama de una compra. Un sistema puede completar una operación y perder la oportunidad de contárselo al siguiente.

En este laboratorio del experimento **VDE** vamos a separar los datos de la tienda, el proveedor y el almacén. Podremos cortar la ejecución en puntos concretos y comprobar qué observa cada participante al recuperar el pedido.

## El problema empieza al guardar la palabra «fallido»

Imagina un pedido P de 25 euros. La tienda guarda la intención de cobrarlo e identifica el primer intento como `P:1`. El proveedor registra el cargo de 2.500 céntimos. En ese instante se corta la conexión.

<a href="/assets/visuals/vde/pagos-reintentos-respuesta-perdida.svg"><img src="/assets/visuals/vde/pagos-reintentos-respuesta-perdida.svg" width="880" height="510" loading="lazy" alt="El proveedor confirma el cargo P:1 y la tienda pierde la respuesta. El pedido permanece pendiente hasta que la tienda consulta el registro del proveedor." style="max-width:100%;height:auto" /></a>

Una petición que nunca llegó al proveedor podría haber producido el mismo tiempo de espera. A partir de esa observación local la tienda no puede distinguir las dos historias. Si registra un rechazo definitivo, la lógica del checkout podría permitir un nuevo intento con otro identificador. En una de las historias eso sería el primer cobro. En la otra, el segundo.

En el laboratorio el pedido permanece pendiente. El usuario debería poder consultar su estado sin que esa consulta genere otro cobro. Para decidir cuándo pedirle otra forma de pago necesitaríamos información adicional, por ejemplo una respuesta definitiva del proveedor sobre ese intento.

Este es un caso en el que intentar verificar una propiedad modifica el diseño. Si queremos averiguar después qué pasó con un intento, tendremos que poder identificarlo incluso si el proceso que envió la petición desaparece.

## Qué identifica una clave de idempotencia

Una operación es **idempotente** respecto a un efecto cuando repetirla conserva el resultado de aplicarla una vez. Aquí nos importa el número de cargos aceptados para una intención. Los intentos de red, las entradas de log y las respuestas pueden ser varios.

Considera dos compras del mismo libro por la misma persona y al mismo precio. Quizá ha hecho un regalo a dos amigos. Si usásemos el cliente, el producto y el importe para deduplicar, podríamos rechazar una compra legítima. En el otro extremo, generar un identificador nuevo por cada envío HTTP transforma cada reintento en una operación distinta.

Elegimos conservar el identificador de intento mientras estemos resolviendo la misma compra. En nuestro modelo el proveedor guarda el importe asociado y rechaza reutilizar la clave con otro importe. Para poder usar esa estrategia con un proveedor concreto hay que leer qué operaciones cubre, cómo compara los parámetros, qué ocurre con dos llamadas simultáneas y cuánto tiempo guarda la clave. La [documentación de idempotencia de Stripe](https://docs.stripe.com/api/idempotent_requests) es un ejemplo de contrato que conviene revisar antes de integrar una API.

La clave del proveedor tampoco sirve para todo. Un aviso recibido dos veces puede tener el mismo identificador de evento. Dos eventos distintos pueden referirse al mismo objeto. Y el almacén necesita saber si está recibiendo dos veces la instrucción de preparar el pedido. Son tres niveles diferentes de identidad. La [guía de webhooks de Stripe](https://docs.stripe.com/webhooks#handle-duplicate-events) describe también esa distinción entre eventos y objetos.

## Un laboratorio con tres registros que pueden discrepar

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-06/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

En `payments.py` se crean tres archivos SQLite en un directorio temporal. El proceso representa a los tres participantes para que podamos controlar los fallos sin conectarnos a un servicio de pago. Cada archivo confirma sus propias escrituras.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · La respuesta se pierde después del cobro" tabindex="0">

| Participante | Qué conserva | Qué podemos observar |
|---|---|---|
| Tienda | Pedido, importe y estado | Si queda pendiente, listo, enviado o en revisión |
| Proveedor simulado | Intentos aceptados e importe | Cuántos cargos distintos existen |
| Almacén simulado | Órdenes aceptadas por pedido | Cuántas preparaciones se han registrado |

</div>

Los datos se reducen a un pedido que admite un único cobro completo y una única preparación. El precio ya está acordado en euros y la reserva se considera vigente hasta que se cancele o caduque. Dejamos fuera devoluciones parciales, varias monedas, envíos separados y autorizaciones pendientes de captura. Cada una cambiaría la cuenta que estamos a punto de hacer.

Ejecuta los ocho escenarios con Python 3.

```bash
python3 -B payments.py
```

El punto que provoca la incertidumbre está en `Checkout.charge`.

```python
def charge(self, key="P:1", lose=False):
    write_once(self.bank, key, 2500)
    if lose:
        raise TimeoutError("el proveedor ya confirmó")
```

Cuando se lanza la excepción, `write_once` ya ha cerrado la transacción del proveedor. Hacer un rollback en la tienda no puede deshacer esa escritura. Si moviéramos la excepción a la línea anterior, estaríamos probando un fallo distinto.

El control defectuoso vuelve a enviar el cobro como `P:2`. La tienda consulta `P:1`, encuentra un importe correcto y solicita la preparación. El pedido termina aparentemente bien. Para descubrir el segundo cargo tenemos que abrir el registro del proveedor, algo que la propia tienda del ejemplo todavía no sabe hacer para intentos desconocidos.

<iframe src="/assets/interactive/vde/index.html?lab=6" title="Explora los efectos de un reintento" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · La respuesta se pierde después del cobro" tabindex="0">

| Escenario ejecutado | Cargos | Preparaciones | Estado local |
|---|---|---|---|
| Nueva clave tras perder la respuesta | 2 | 1 | Enviado |
| Misma clave y dos avisos | 1 | 1 | Enviado |
| Reintento concurrente con la misma clave | 1 | 1 | Enviado |
| Aviso antes del cargo | 0 | 0 | Pendiente |
| Reinicio tras solicitar preparación | 1 | 1 | Enviado tras recuperar |
| Importe diferente | 1 | 0 | En revisión |
| Reserva caducada | 1 | 0 | En revisión |
| Pedido cancelado | 1 | 0 | En revisión |

</div>

La primera prueba pasa precisamente cuando logra reproducir dos cargos. Es el control que utilizamos para comprobar que el entorno permite observar el defecto. Si te limitas a leer el resumen de pruebas superadas puedes interpretar el resultado al revés.

## Qué significa conciliar un pedido

En este ejemplo tratamos un aviso como una razón para volver a consultar el registro independiente. La **conciliación** consiste en comparar lo que sabemos localmente con lo que consta en otra fuente y decidir cómo resolver las diferencias.

Si el intento aún no aparece, dejamos pendiente el pedido. Si consta un cargo y el importe coincide con el esperado, la tienda puede pasar de pendiente a listo. Si se ha cancelado el pedido, ha caducado la reserva o el importe no coincide, pasa a revisión. Alguien tendrá que decidir si recupera la reserva, devuelve el dinero o investiga la discrepancia.

Es importante que la transición compruebe el estado vigente al escribir. Un proceso puede recibir una respuesta de pago mientras otro cancela el pedido. En el ejemplo sólo se admite cancelar cuando todavía está pendiente. Si el producto permite cancelar después, hará falta acordar cómo detener una preparación ya iniciada. Ese comportamiento queda fuera del laboratorio.

## La segunda respuesta que también podemos perder

Cuando el pedido está listo, la tienda envía una instrucción al almacén y después registra que ya lo ha hecho. ¿Qué ocurre si el proceso se interrumpe entre ambas cosas?

En `test_restart` podemos observar el estado intermedio. El almacén conserva una preparación y la tienda sigue en `ready`. Creamos otra instancia de `Checkout` con los mismos archivos y repetimos la conciliación. El almacén reconoce el identificador del pedido, conserva una sola instrucción y la tienda termina en `sent`. En el ejemplo «enviado» significa que se envió la orden de preparación. El transporte físico sigue fuera del modelo.

Otra estrategia sería marcar el pedido como enviado antes de hablar con el almacén. Ahora una interrupción puede dejarnos con un pedido marcado como enviado y ninguna instrucción recibida. Mover la línea cambia qué fallo es posible. Una cola persistente de trabajo pendiente puede ayudarnos a recuperar el envío, pero seguiremos necesitando decidir qué hace el receptor con las repeticiones.

## Laboratorio de frontend · Qué borrar cuando llega la respuesta

Para separar la experiencia del usuario del contrato de pago, usa este formulario de mensajes. Pulsa Enter dos veces, cambia el texto y confirma la primera petición. Sin la corrección aparecen dos envíos y la respuesta antigua borra lo que acabas de escribir.

<iframe src="/assets/interactive/vde/frontend.html?case=submit&amp;lang=es" title="Doble envío, error y edición pendiente" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

La corrección comprueba en el evento `submit` si hay un envío pendiente y desactiva el botón. Además conserva el número de edición del texto enviado. Cada cambio del campo incrementa ese número. Sólo vaciamos el campo al confirmar si sigue perteneciendo a la misma edición. Comparar únicamente cadenas perdería el caso en que alguien borra un mensaje y vuelve a escribir exactamente lo mismo.

Prueba también **Simular error**. Debes poder reintentar con Enter conservando el borrador y, tras confirmar sin editar, ver el campo vacío. La prueba observa el número de peticiones, el valor del campo y los efectos aceptados. La protección dura mientras viva esta instancia del formulario. Otra pestaña o una recarga siguen necesitando la clave estable del servidor.

Compara los [manejadores del componente](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) con las [comprobaciones del navegador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs). Con Chromium instalado a través de Playwright, ejecuta el ejercicio desde la carpeta del laboratorio.

```bash
node --test --test-name-pattern=submit frontend.test.mjs
```

## Qué falta para confiar en la recuperación

Podemos preguntar si alguna ejecución ha producido dos preparaciones. Es una propiedad de **seguridad** (_safety_). También podemos preguntar si todo pedido cobrado y todavía válido acabará preparado o derivado a revisión. Es una propiedad de **progreso** (_liveness_).

En nuestras pruebas alguien llama explícitamente a `reconcile`. En un servicio real tendría que existir un mecanismo que encuentre pedidos pendientes, pueda volver a consultar al proveedor y detecte los que llevan demasiado tiempo sin resolverse. Si ese mecanismo deja de ejecutarse, podemos evitar todos los duplicados y dejar a todos los clientes esperando.

Hay otra limitación. Aquí inyectamos excepciones y reconstruimos objetos con datos persistidos. Queda por ensayar una caída real del proceso, retardos del proveedor, el transporte de los avisos y los plazos de retención. El contrato de `write_once` es una elección del simulador.

Como ejercicio, elimina la segunda llamada a conciliación después del reinicio. Escribe una comprobación que falle porque el pedido sigue listo y otra que siga pasando porque sólo se ha preparado una vez. Esa diferencia te ayudará a decidir qué métrica mirar además del número de duplicados cuando el sistema esté en producción.

---

**VDE en pruebas · 06 de 10**

Anterior · [Dos clientes compran la última unidad y el inventario nunca es negativo](/posts/inventario-concurrencia-ultima-unidad)

Siguiente · [¿Qué podemos demostrar sobre nuestro inventario con Z3?](/posts/verificacion-formal-inventario-z3)
