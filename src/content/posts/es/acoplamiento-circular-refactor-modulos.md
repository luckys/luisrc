---
id: DESIGN-COUPLING
title: 'Acoplamiento entre módulos: cómo romper una dependencia circular sin cambiar la política'
published: 2026-10-17T02:10:00Z
locale: es
translationKey: design-coupling-refactor
slug: acoplamiento-circular-refactor-modulos
draft: true
status: draft
level: intermedio
prerequisites: [P043]
description: 'Sigue un refactor pequeño de descuento y envío, elimina un ciclo de imports y usa pruebas de comportamiento para proteger las reglas existentes.'
author: 'Luis Ramírez Calle'
series: 'Principios de diseño sin sobreingeniería'
tags: ['arquitectura', 'diseno-software', 'acoplamiento', 'refactor', 'testing']
---

Cambiar un descuento parece una tarea pequeña. Sin embargo, al abrir el módulo descubres que importa el cálculo de envío, y que el cálculo de envío vuelve a importar el descuento. Para entender una regla necesitas recorrer las dos en ambas direcciones.

Ese ciclo no demuestra por sí solo que el código falle. Sí es una señal para preguntar qué información necesita cada parte y quién debe coordinar la operación. Después de [cohesión y SRP](/posts/cohesion-srp-razones-cambio), vamos a refactorizar un ejemplo pequeño sin añadir interfaces ni servicios que todavía no necesitamos.

## Acoplamiento significa dependencia

Dos módulos están **acoplados** cuando uno depende de decisiones o comportamientos del otro. Un grado de dependencia es inevitable: una función que coordina un cálculo tiene que conocer sus entradas y salidas.

La pregunta útil es qué sucede cuando cambia una decisión. Si cambiar el modo de reconocer una zona obliga a modificar también la política de descuento, quizá el límite no refleja bien las responsabilidades. Si el envío depende del subtotal después del descuento, esa dependencia de negocio seguirá existiendo aunque eliminemos un `import`.

## El ejemplo y sus reglas

La tienda ficticia calcula importes enteros en céntimos:

- En zona local aplica un descuento del 10 %, redondeado hacia abajo. En zona remota no aplica descuento.
- El envío es gratuito si el subtotal **después del descuento** alcanza 5000 céntimos.
- Si no es gratuito, cuesta 500 céntimos en zona local y 900 en zona remota.
- El total es subtotal menos descuento más envío.

Estas reglas son deliberadamente pequeñas. No representan impuestos, divisas distintas ni tarifas de un proveedor real. Nos sirven para separar un cambio de estructura de un cambio de política.

## Antes: cada módulo llama al otro

En el [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/coupling-refactor), el módulo de descuento importa una función de envío para identificar la zona:

```js
// legacy/discount.mjs
import { isRemote } from './shipping.mjs'

export function discountFor(subtotal, zone) {
  return isRemote(zone) ? 0 : Math.floor(subtotal / 10)
}
```

El módulo de envío importa a su vez el descuento para calcular el subtotal neto:

```js
// legacy/shipping.mjs
import { discountFor } from './discount.mjs'

export function isRemote(zone) { return zone === 'remote' }

export function shippingFor(subtotal, zone) {
  const net = subtotal - discountFor(subtotal, zone)
  return net >= 5000 ? 0 : isRemote(zone) ? 900 : 500
}
```

La cotización también calcula el descuento para obtener el total, así que esta versión ejecuta esa regla dos veces. El ciclo de imports funciona en este ejemplo concreto porque las funciones se usan después de cargar los módulos. No debemos asumir que cualquier ciclo de módulos funcionará igual: el momento de inicialización y la forma de exportar importan. [Módulos ECMAScript en Node.js](https://nodejs.org/api/esm.html).

<img src="/assets/visuals/design-principles/acoplamiento-ciclo.svg" alt="Antes, descuento y envío se importan mutuamente; después, cotización coordina ambos módulos sin imports entre ellos." width="1000" height="320" loading="lazy" style="width:100%;height:auto" />

## Después: la cotización coordina

El descuento ya no necesita importar envío: recibe la zona y decide si le corresponde una rebaja. Envío recibe el subtotal que debe evaluar, sin saber cómo se obtuvo:

```js
// refactored/discount.mjs
export function discountFor(subtotal, zone) {
  return zone === 'remote' ? 0 : Math.floor(subtotal / 10)
}

// refactored/shipping.mjs
export function shippingFor(netSubtotal, zone) {
  return netSubtotal >= 5000 ? 0 : zone === 'remote' ? 900 : 500
}
```

Una función de cotización reúne las piezas en el orden que exige la política:

```js
// refactored/quote.mjs: extracto después de validar la entrada
const discount = discountFor(input.subtotal, input.zone)
const netSubtotal = input.subtotal - discount
const shipping = shippingFor(netSubtotal, input.zone)
return { discount, shipping, total: netSubtotal + shipping }
```

Ahora los imports apuntan desde la cotización hacia las dos reglas. La secuencia sigue siendo importante: calcular el envío antes de aplicar el descuento cambiaría el resultado cerca del umbral. El nombre `netSubtotal` ayuda a hacer visible esa condición en la interfaz de la función.

No hemos convertido cada regla en una clase ni creado una interfaz por si algún día aparece otra implementación. Si surge una variación real, podremos valorar composición o una dependencia inyectada; mientras tanto, dos funciones y un coordinador explican el caso.

## Comprueba que la política sigue siendo la misma

Las pruebas comparan cada versión con resultados esperados independientes, no solo una versión con la otra. Por ejemplo:

| Zona | Subtotal | Descuento | Envío | Total |
| --- | ---: | ---: | ---: | ---: |
| Local | 5554 | 555 | 500 | 5499 |
| Local | 5555 | 555 | 0 | 5000 |
| Remota | 4999 | 0 | 900 | 5899 |
| Remota | 5000 | 0 | 0 | 5000 |

Los importes están en céntimos. Los dos primeros casos muestran por qué el umbral se evalúa sobre el neto. La prueba también cubre subtotal cero y entradas inválidas para ambas versiones.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/coupling-refactor
node --test quote.test.mjs
```

La batería pasa en las dos versiones. Esto da confianza para los casos elegidos, no prueba equivalencia para todas las entradas ni mide cuánto costará mantener el software. Para una migración real, incorpora ejemplos de producción anonimizados cuando estén autorizados y añade pruebas de propiedades si el espacio de casos lo justifica.

## Cuándo detener el refactor

Hemos eliminado un ciclo y evitado calcular el descuento dos veces. A cambio, la cotización conoce la secuencia de negocio. Ese conocimiento tiene que vivir en algún lugar; ocultarlo no elimina la regla.

Una abstracción adicional tendría sentido si ayudara a atender un cambio concreto, como varias políticas de descuento que ya necesitan coexistir. Antes de añadirla, pregunta qué variación debe soportar, cómo se comprobará su contrato y qué complejidad añade. Sigue con [OCP y composición](/posts/ocp-composicion-extension-tarifas) para ver un caso de extensión real dentro de la serie.

## Referencias

- [Node.js: módulos ECMAScript](https://nodejs.org/api/esm.html).
- [TypeScript: organización de módulos](https://www.typescriptlang.org/docs/handbook/2/modules.html).
