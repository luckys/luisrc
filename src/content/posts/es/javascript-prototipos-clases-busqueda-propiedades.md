---
id: P013-PROTOTYPES
title: 'Prototipos en JavaScript: cómo encuentra un objeto sus métodos'
published: 2026-12-06T11:02:00Z
locale: es
translationKey: javascript-prototypes-class-property-lookup
slug: javascript-prototipos-clases-busqueda-propiedades
draft: true
status: draft
level: intermedio
prerequisites: [P013-VALUES]
description: 'Sigue la búsqueda de propiedades en la cadena de prototipos y comprende qué comparten las instancias de una clase.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, fundamentos, oop]
---

Dos carritos muestran sus líneas con el mismo método, pero cambiar las líneas de uno no cambia las del otro. Para entenderlo conviene distinguir los datos propios de cada instancia del lugar donde JavaScript encuentra el método.

En [valores y referencias](/posts/javascript-valores-referencias-coercion) vimos que dos variables pueden apuntar al mismo objeto. Ahora seguiremos la **cadena de prototipos**, el mecanismo que participa en la búsqueda de propiedades de los objetos.

## Una clase crea instancias con propiedades y un prototipo

El [ejemplo ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/javascript-runtime/prototypes.mjs) define una clase pequeña:

```js
export class Cart {
  constructor(lines) { this.lines = lines; }
  label() { return `${this.lines} líneas`; }
}
```

Al crear `new Cart(2)`, `lines` es una propiedad propia de esa instancia. El método `label`, declarado en el cuerpo de la clase de esta forma, está en `Cart.prototype` y se comparte mediante la cadena de prototipos.

```text
cartA ── [[Prototype]] ──┐
  lines: 2               ├──> Cart.prototype ──> Object.prototype ──> null
cartB ── [[Prototype]] ──┘       label()
  lines: 5
```

`[[Prototype]]` representa un enlace interno, no una propiedad que escribamos literalmente con esa sintaxis. Podemos inspeccionarlo con `Object.getPrototypeOf(cartA) === Cart.prototype`. Las clases utilizan prototipos, aunque también tienen reglas propias; no son simplemente un reemplazo textual de una función constructora.

## La búsqueda comienza en el propio objeto

Cuando evaluamos `cartA.label`, JavaScript busca primero una propiedad propia llamada `label`. Si no existe, continúa por su prototipo y después por los siguientes hasta encontrarla o llegar al final de la cadena. En este ejemplo encuentra el método en `Cart.prototype`.

```js
const a = new Cart(2);
const b = new Cart(5);
console.log(Object.hasOwn(a, 'label')); // false
console.log(a.label === b.label);        // true
console.log(a.label());                 // 2 líneas
console.log(b.label());                 // 5 líneas
```

Se comparte la función, pero al llamar `a.label()` el valor de `this` dentro del método es `a`; al llamar `b.label()` es `b`. Por eso cada llamada lee sus propias líneas. Pasar el método sin su objeto puede cambiar el receptor: en un módulo, `const label = a.label; label()` lanza un error aquí porque `this` es `undefined`. Una opción es pasar `() => a.label()` cuando se necesita conservar esa llamada.

## Una propiedad propia puede ocultar la heredada

```js
const cart = new Cart(2);
cart.label = () => 'personalizado';
console.log(cart.label()); // personalizado

delete cart.label;
console.log(cart.label()); // 2 líneas
```

La asignación crea en este caso una propiedad propia que se encuentra antes que el método del prototipo. Al borrarla, la búsqueda vuelve a alcanzar el método heredado. No hemos eliminado `Cart.prototype.label`.

No todas las asignaciones se comportan igual: descriptores, setters o propiedades no escribibles pueden cambiar el resultado. Y no todos los miembros de clase viven en el prototipo: por ejemplo, un campo de instancia como `label = () => ...` se crea en cada instancia. Evita modificar prototipos incorporados como `Array.prototype` para añadir utilidades generales: puede entrar en conflicto con código ajeno o con futuras versiones del lenguaje.

## Comprobar el modelo

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/javascript-runtime
node --test prototypes.test.mjs
```

Las dos pruebas verifican que las instancias comparten el método, mantienen sus propios datos y recuperan el método heredado después de borrar una propiedad que lo oculta. Requieren Node.js 20 o posterior. El objetivo es observar la semántica, no comparar rendimiento entre clases y funciones.

Como ejercicio, añade una propiedad `label` a una sola instancia y predice el resultado de `Object.hasOwn` antes y después de borrarla. La [guía de prototipos de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain) amplía la búsqueda y la relación con `extends`.
