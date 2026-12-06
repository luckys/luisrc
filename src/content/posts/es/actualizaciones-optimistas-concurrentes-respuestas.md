---
id: P069-OPTIMISMO
title: 'Actualizaciones optimistas concurrentes: cuando las respuestas llegan en otro orden'
published: 2026-10-17T05:02:30Z
locale: es
translationKey: concurrent-optimistic-updates
slug: actualizaciones-optimistas-concurrentes-respuestas
draft: true
status: draft
level: intermedio
prerequisites: [P069]
description: 'Dos cambios pendientes pueden hacer que un rollback o una respuesta antigua sobrescriban la vista. Explora un modelo pequeño y sus límites.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, concurrencia, estado, javascript]
---

Un contador muestra cero. Pulsas dos veces «añadir» y la interfaz muestra dos sin esperar al servidor. Las operaciones se confirman, pero la respuesta de la primera llega la última. Si la interfaz acepta ese valor antiguo, el contador vuelve a uno aunque el servidor ya haya aplicado las dos.

En el [artículo anterior](/posts/estado-cliente-servidor-optimismo-races) limitamos el ejemplo a un guardado pendiente. Ahora permitiremos dos para ver por qué guardar una copia anterior y restaurarla no siempre es suficiente.

## El orden de las respuestas no es el orden de aplicación

Llamemos **A** y **B** a dos incrementos de uno. En este escenario ficticio, el servidor aplica primero A y luego B:

| Momento | Valor confirmado en el servidor | Operaciones incluidas |
| --- | ---: | --- |
| Antes de A | 0 | Ninguna |
| Después de A | 1 | A |
| Después de B | 2 | A y B |

La respuesta de B puede llegar antes que la de A. Las redes y los procesos intermedios pueden introducir esperas distintas; que una respuesta llegue después no implica que represente una versión más reciente.

<img src="/assets/visuals/optimistic-concurrency/secuencia.svg" alt="El servidor aplica A y B. La respuesta de B con versión 2 llega primero y se acepta; después llega la versión 1 de A y se ignora." width="900" height="500" loading="lazy" style="width:100%;height:auto" />

[Abre el visor interactivo](/assets/interactive/optimistic-concurrency/index.html), elige el orden de las respuestas y avanza paso a paso. La simulación conserva el mismo orden de aplicación en el servidor; solo cambia el orden de llegada.

## Por qué un snapshot para cada operación puede fallar

Supongamos que A guarda como copia anterior el valor cero y muestra uno. Después B guarda uno y muestra dos. Si A recibe un rechazo y restaura su copia completa, la pantalla vuelve a cero y borra también el cambio pendiente de B.

El mismo problema aparece al aceptar a ciegas una respuesta antigua. Además, conservar simplemente «valor confirmado más todas las operaciones pendientes» tiene una trampa: si el valor confirmado ya incluye B, pero el cliente sigue considerándola pendiente, la sumará dos veces.

Necesitamos responder a dos preguntas diferentes: **qué versión del servidor es más reciente** y **qué operaciones locales ya están incluidas en esa versión**. Una versión por sí sola no responde a la segunda.

## Separar la base confirmada de las operaciones pendientes

El [modelo del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/optimistic-concurrency/model.mjs) guarda un valor confirmado, su versión y una lista de operaciones. El valor visible se calcula a partir de ambos:

```javascript
export function visible(state) {
  return state.pending.reduce(
    (value, operation) => value + operation.amount,
    state.value,
  );
}
```

Con base cero y A y B pendientes, el valor visible es dos. Si llega una confirmación de A con base uno, retiramos A de pendientes y volvemos a calcular: uno confirmado más uno pendiente sigue dando dos.

Para que esto funcione, nuestro servidor **hipotético** devuelve un snapshot con versión creciente e identificadores de las operaciones incluidas. Su respuesta de B contiene `{ value: 2, version: 2, appliedIds: ['a', 'b'] }`. No todos los servicios ofrecen ese contrato. Si tu API solo devuelve un número y una versión, no puedes deducir automáticamente qué operaciones locales incorpora.

Archivo: `packages/optimistic-concurrency/model.mjs`, recepción de un snapshot:

```javascript
export function receive(state, snapshot) {
  if (snapshot.version <= state.version) return state;
  const incorporated = new Set(snapshot.appliedIds);
  return {
    value: snapshot.value,
    version: snapshot.version,
    pending: state.pending.filter(operation => !incorporated.has(operation.id)),
  };
}
```

Si llega primero la versión dos, aceptamos el valor dos y retiramos A y B. Cuando llega la versión uno, la ignoramos. Si llega primero la versión uno, solo retiramos A y conservamos B como pendiente hasta recibir la versión dos. Ambos recorridos terminan con el mismo valor visible.

Esta comparación presupone un único historial de versiones comparable y snapshots coherentes. Los IDs deben identificar operaciones de forma única y el snapshot debe incluir todas las operaciones pendientes de este cliente que ya estén aplicadas. El servidor también necesita definir cuánto tiempo conserva esos IDs; este ejercicio no lo implementa.

## Un rechazo confirmado y un timeout necesitan tratamientos distintos

Si el servidor confirma que rechazó A y garantiza que no la aplicó, podemos retirar solo A de la lista. B permanece visible. La función `reject` del laboratorio representa exclusivamente ese caso.

Un **timeout** no confirma el rechazo. El servidor podría haber aplicado A y perderse la respuesta. Retirarla como si supiéramos que falló puede mostrar una cifra incorrecta. Según el contrato, puede hacer falta consultar el estado de la operación, reconciliar con el servidor o mostrar que el resultado sigue pendiente. La [entrega sobre resultados desconocidos](/posts/fallos-parciales-timeout-resultado-desconocido) profundiza en esa distinción.

Tampoco conviene repetir automáticamente cualquier operación. [HTTP define métodos idempotentes](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2), pero un POST puede necesitar un contrato específico de idempotencia. Una clave en el cliente no evita duplicados si el servidor no la reconoce y conserva según las reglas acordadas.

## Cuándo elegir una solución más sencilla

Permitir varias operaciones pendientes no siempre compensa. Para un campo de edición poco frecuente, deshabilitar Guardar mientras hay una petición y recuperar el valor del servidor al terminar puede ser más fácil de razonar. Para un contador con interacción rápida, quizá merezca la pena representar cada operación pendiente.

Una biblioteca puede evitar parte de la infraestructura de interfaz. Por ejemplo, [`useOptimistic` de React](https://react.dev/reference/react/useOptimistic) permite recalcular estado optimista con un reducer cuando cambia el valor base. Eso no inventa la información que falta en el contrato de la API ni elimina la necesidad de decidir qué hacer ante un resultado desconocido. [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) describe otras opciones para actualizaciones y recuperación de datos.

El modelo aquí solo suma enteros pequeños. Dos cambios de nombre, una transferencia o una reserva pueden requerir reglas de negocio, orden y conflictos distintos. No trasladaría este reducer directamente a una operación irreversible.

## Prueba los dos órdenes

Con Node.js 24 o superior, desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/optimistic-concurrency):

```bash
node --test packages/optimistic-concurrency/tests/*.test.mjs
```

Las seis pruebas pasan localmente: dos operaciones pendientes, ambos órdenes de respuesta, un rechazo confirmado, un identificador duplicado y los seis órdenes de respuesta de tres operaciones. Una prueba adicional recorre los dos órdenes del visor con Playwright 1.56.1 y Chromium Headless Shell 141 en Linux; sus instrucciones están en el README del laboratorio. El visor sigue representando solo A y B. La simulación no usa red, base de datos ni un servidor real. Tampoco prueba persistencia, varias pestañas o ejecución exactamente una vez.

## Ejercicio: una tercera operación

El laboratorio añade C, otro incremento de uno, y comprueba los seis órdenes de llegada de las respuestas. En todos, el valor visible permanece en tres y al final no quedan operaciones pendientes.

Como ampliación, parte de A, B y C pendientes y simula un rechazo **confirmado** de B antes de recibir un snapshot de A. Define qué IDs debe contener ese snapshot y comprueba que C sigue visible. No uses un timeout como si fuera ese rechazo confirmado.

En la siguiente entrega podemos pasar de la coherencia a otra pregunta: [qué hace lenta una interacción y cómo medirla](/posts/rendimiento-frontend-medir-antes-optimizar).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [React: `useOptimistic`](https://react.dev/reference/react/useOptimistic).
- [TanStack Query: actualizaciones optimistas](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates).
- [RFC 9110: métodos idempotentes](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2).
