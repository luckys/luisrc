---
id: P012-OBJECTS
title: 'Objetos y composición: proteger el estado sin complicar el diseño'
published: 2026-12-06T10:01:00Z
locale: es
translationKey: programming-paradigms-objects-composition
slug: paradigmas-objetos-encapsulacion-composicion
draft: true
status: draft
level: inicial
prerequisites: [P012-STATE]
description: 'Compara un carrito con estado encapsulado y funciones sin estado, y entiende cuándo la composición y el polimorfismo pueden ayudar.'
author: 'Luis Ramírez Calle'
series: 'Paradigmas y diseño de código'
tags: [javascript, fundamentos, oop]
---

Una función que recibe todas las líneas y devuelve un total es cómoda para hacer un cálculo aislado. ¿Qué ocurre si queremos construir el carrito paso a paso y evitar que el código que lo usa introduzca un precio inválido?

En la [entrega anterior](/posts/paradigmas-programacion-estado-funciones-puras) definimos la regla del descuento. Aquí usaremos esa misma regla con un objeto que conserva su estado. No estamos cambiando el resultado esperado: estamos cambiando dónde vive la información y quién puede modificarla.

## Encapsular es ofrecer operaciones que protegen reglas

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/programming-paradigms/cart.mjs) guarda las líneas en un campo privado de JavaScript:

```js
export class Cart {
  #lines = [];

  add(cents) {
    validate([cents]);
    const next = [...this.#lines, cents];
    validate(next);
    this.#lines = next;
  }

  total() {
    return totalFunctional(this.#lines);
  }
}
```

`#lines` solo es accesible desde el cuerpo de la clase. `add` valida primero el precio individual y después el posible nuevo conjunto, incluida su suma; únicamente sustituye el estado si las dos comprobaciones pasan. Por eso, una adición inválida no deja el carrito a medio actualizar.

```text
add(5000) ──> validar ──> [5000]
add(-1)   ──> rechazar ──> [5000]  (sin cambios)
```

`total()` reutiliza la misma función del artículo anterior. Crear un objeto no obliga a convertir todos los cálculos en métodos con efectos: aquí se combinan un estado encapsulado y una regla que no modifica sus entradas. Si el carrito está vacío, `total()` lanza el mismo error que la función.

El campo privado impide el acceso directo desde fuera de la clase. Aun así, la clase podría exponer su estado por accidente si devolviera una referencia mutable a sus líneas. La encapsulación depende también de lo que permite hacer su interfaz, no solo de usar `#`.

## Identidad y estado: una diferencia práctica

Dos arrays con los mismos precios permiten calcular el mismo total. Dos objetos `Cart` distintos pueden contener los mismos precios y seguir siendo instancias diferentes. Si después añadimos una línea a uno, el otro conserva su estado.

Un objeto facilita agrupar las operaciones que mantienen una regla a lo largo del tiempo. A cambio, quien lea el código necesita seguir la secuencia de llamadas para saber cuál es su estado. Para una transformación puntual puede bastar una función; para una interacción con varias operaciones relacionadas, un objeto puede expresar mejor esa continuidad. Ninguna de las dos formas exige una capa adicional por defecto.

## La protección también tiene un coste que se puede contar

La implementación anterior construye un array candidato con `[...]` y valida su contenido completo **en cada adición**. En la inserción número `i`, copia `i−1` líneas anteriores y recorre `i` líneas para comprobarlas; `validate` también las recorre para sumar. Además, cada `add` valida el precio nuevo por separado.

Para `n` adiciones válidas desde un carrito vacío, el número lógico de líneas candidatas comprobadas es `1 + 2 + … + n = n(n+1)/2`; el número de líneas anteriores copiadas es `0 + 1 + … + (n−1) = n(n−1)/2`. Con 1.000 adiciones son **500.500** y **499.500**, respectivamente. La pasada que suma vuelve a visitar 500.500 líneas candidatas; las validaciones individuales añaden 1.000 comprobaciones de precio.

<iframe src="/assets/interactive/carrito-coste-estado/explorer.html" title="Recuentos de copias y validaciones al añadir líneas a un carrito" loading="lazy" width="100%" height="430" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/carrito-coste-estado/explorer.html). Estos son recuentos del modelo de código, no tiempos, bytes asignados ni accesos de hardware. El [modelo del visor](/assets/interactive/carrito-coste-estado/model.mjs) y sus pruebas contrastan las fórmulas con una suma paso a paso; se ejecutan con `node --test tests/carrito-coste-estado.test.mjs`.

El crecimiento acumulado cuadrático puede ser aceptable para carritos pequeños y simplifica conservar el estado anterior cuando una validación falla. Si una carga real lo justifica, mantener un subtotal validado e insertar la nueva línea podría evitar recorrer todas las anteriores en cada paso, pero introduce otra invariante: el subtotal almacenado debe coincidir con las líneas incluso tras errores y cambios futuros. Exigiría pruebas de desbordamiento, fallo sin mutación y consistencia antes de sustituir la implementación. No hemos medido cuál es más rápida ni implementado esa alternativa aquí.

Este coste pertenece a **esta implementación**, no a los objetos, la programación funcional o la inmutabilidad en general. Y `total()` vuelve a validar el carrito cuando se llama: su frecuencia también afecta al trabajo total, aunque el recuento anterior solo cubre las adiciones.

## Herencia, polimorfismo y composición

El **polimorfismo** permite trabajar con distintas implementaciones mediante un contrato común. Por ejemplo, un cálculo podría recibir una política de descuento que exponga `apply(subtotal)`. Una política sin descuento y otra con descuento por umbral podrían cumplir el mismo contrato, siempre que respeten sus precondiciones y el significado del resultado.

**Composición** significa construir una solución a partir de colaboradores: el carrito podría recibir una política sin tener que saber cómo está implementada. Esto facilita cambiarla en una prueba o añadir una variante, pero también introduce una dependencia y obliga a definir qué ocurre si la política devuelve un importe inválido.

La **herencia** comparte o especializa comportamiento mediante una relación entre clases. Puede ser apropiada cuando la sustitución tiene sentido y se mantiene el contrato; una jerarquía creada solo para reutilizar unas líneas puede acoplar cambios que deberían evolucionar por separado. No necesitamos ninguna jerarquía para la regla de este ejemplo.

Para el caso actual, compartir la función de cálculo mantiene una sola definición del descuento. En la [siguiente entrega](/posts/politicas-descuento-composicion-closures) implementamos y probamos políticas intercambiables por separado.

## Comprobar el comportamiento, no la implementación privada

Con Node.js 20 o posterior, ejecuta las [pruebas del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/programming-paradigms):

```bash
cd packages/programming-paradigms
node --test cart.test.mjs
```

La prueba del objeto añade dos precios de 5000 céntimos, comprueba el total de 9000 y verifica que una adición negativa falla sin cambiar el total. No necesita acceder a `#lines`. Las otras pruebas comparan el comportamiento de las dos funciones en el umbral y con datos inválidos.

Como ejercicio, escribe una prueba para dos carritos independientes. Después considera una política de descuento inyectable: define primero qué resultados acepta, quién valida sus entradas y cómo trataría una política defectuosa.

Para ampliar, consulta [encapsulación y orientación a objetos en MDN](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Advanced_JavaScript_objects/Object-oriented_programming) y [campos privados de JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Classes/Private_elements).
