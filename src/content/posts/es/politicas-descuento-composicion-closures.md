---
id: P012-POLICIES
title: 'Composición y polimorfismo: dos descuentos, un mismo contrato'
published: 2026-12-06T10:02:00Z
locale: es
translationKey: programming-paradigms-discount-policies
slug: politicas-descuento-composicion-closures
draft: true
status: draft
level: inicial
prerequisites: [P012-STATE, P012-OBJECTS]
description: 'Construye y prueba políticas de descuento intercambiables con funciones y closures, y define los límites de su contrato.'
author: 'Luis Ramírez Calle'
series: 'Paradigmas y diseño de código'
tags: [javascript, fundamentos, programacion-funcional, oop]
---

Nuestro carrito aplica un descuento del 10 % a partir de 100 euros. Ahora aparece otro caso: algunas compras deben mantener el precio original. Si cada condición se incorpora directamente al carrito, la función que suma precios tendrá que conocer también todas las reglas comerciales.

En las entregas anteriores comparamos [funciones y estado](/posts/paradigmas-programacion-estado-funciones-puras) y vimos cómo un [objeto protege sus datos](/posts/paradigmas-objetos-encapsulacion-composicion). Esta vez separaremos la elección del descuento del cálculo del subtotal, sin dar por hecho que la abstracción será necesaria en todos los proyectos.

## Un contrato antes de una abstracción

La política de este ejemplo es una función síncrona. Recibe un subtotal válido en céntimos y devuelve el total tras aplicar su descuento. Debe devolver un entero seguro entre cero y el subtotal, ambos incluidos. Un carrito vacío o un precio inválido se rechaza antes de llamar a la política.

```text
líneas ── validar y sumar ──> subtotal ── política ──> comprobar total ──> resultado
                                           │
                              sin descuento o descuento por umbral
```

Esta frontera permite que la misma operación utilice políticas diferentes. No contempla recargos, impuestos, cantidades, descuentos acumulables ni redondeo por línea. Si el negocio necesita esas posibilidades, hay que cambiar el contrato y sus pruebas, no asumir que ya están cubiertas.

## Funciones intercambiables y una closure

La primera política devuelve el subtotal sin modificarlo. La segunda recibe un umbral al configurarse y devuelve una función que lo recuerda:

```js
export const noDiscount = subtotal => subtotal;

export function thresholdDiscount(threshold) {
  if (!Number.isSafeInteger(threshold) || threshold < 0) {
    throw new RangeError('Umbral inválido');
  }
  return subtotal => subtotal >= threshold
    ? subtotal - Math.floor(subtotal / 10)
    : subtotal;
}
```

La función devuelta por `thresholdDiscount` es una **closure**: conserva acceso al `threshold` de su entorno léxico. Así, `thresholdDiscount(10000)` construye una política con el umbral de 100 euros; no hay una variable global que deban compartir todas las políticas. La [documentación de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures) explica cómo se conserva ese acceso.

Ambas funciones cumplen la misma forma de uso, aunque su comportamiento difiera. Esa capacidad de utilizar distintas implementaciones mediante un contrato común es una forma de **polimorfismo**. No requiere una jerarquía de clases: en JavaScript una función también puede representar una dependencia intercambiable.

## Validar la salida de una dependencia

El [módulo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/programming-paradigms/policy.mjs) utiliza la validación del carrito anterior y comprueba el resultado de la política:

```js
export function totalWithPolicy(lines, policy) {
  const subtotal = validate(lines);
  if (typeof policy !== 'function') throw new TypeError('Se requiere una política');
  const total = policy(subtotal);
  if (!Number.isSafeInteger(total) || total < 0 || total > subtotal) {
    throw new RangeError('La política devolvió un total inválido');
  }
  return total;
}
```

Para `[5000, 5001]`, `noDiscount` devuelve `10001`; una política con umbral `10000` devuelve `9001`. El descuento es `Math.floor(10001 / 10)`, es decir, 1000 céntimos. La decisión de redondear hacia abajo es una regla de este ejemplo y debería acordarse para un producto real.

La validación detecta, por ejemplo, `NaN`, un importe mayor que el subtotal o una `Promise`, porque el contrato es síncrono. No puede impedir que una función inyectada consulte el reloj, lance una excepción, altere un recurso externo o tarde demasiado. El ejemplo confía en código local; no es un mecanismo para ejecutar políticas de terceros que no sean de confianza.

## Cuándo compensa componer

Si solo existe una regla estable, una función directa con un `if` puede ser más fácil de seguir. Las políticas intercambiables empiezan a ser útiles cuando hay variantes reales que deben seleccionarse y probarse por separado. Su coste es otro concepto que el equipo debe entender, además de un contrato que mantener.

Una clase con un método `apply` también podría expresar el contrato. Sería razonable si la política necesitara identidad o colaboraciones con ciclo de vida propio; para este cálculo, pasar una función basta. Del mismo modo, heredar de una clase base no evita por sí solo devolver un resultado inválido: el contrato y las pruebas siguen siendo necesarios.

## Ejecutar y ampliar las pruebas

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/programming-paradigms
node --test *.test.mjs
```

En la ejecución local pasaron nueve pruebas. Entre ellas, se comprueban las dos políticas, el umbral, los resultados fuera de rango y que no se invoque la política cuando las líneas son inválidas. Estas pruebas no demuestran pureza ni seguridad de políticas arbitrarias.

Como ejercicio, añade una política que descuente una cantidad fija sin bajar de cero. Escribe antes los casos de subtotal menor, igual y mayor que esa cantidad, y decide dónde validarías la configuración de la política.
