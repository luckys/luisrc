---
id: P013-PROTOTYPES
title: 'Dos instancias, un array heredado: diagnosticar estado compartido en JavaScript'
published: 2026-12-06T11:02:00Z
locale: es
translationKey: javascript-prototypes-class-property-lookup
slug: javascript-prototipos-clases-busqueda-propiedades
draft: true
status: draft
level: intermedio
prerequisites: [P013-VALUES]
description: 'Reproduce un array mutable compartido por prototipo y comprueba cuándo una asignación crea una propiedad propia y cuándo no.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, fundamentos, oop]
---

Dos carritos independientes terminan mostrando el mismo producto. Al inspeccionar cada uno, `cart.lines` existe y parece normal; sin embargo, la propiedad que lo contiene pertenece a un prototipo compartido. El fallo no requiere dos hilos ni acceso simultáneo: basta una mutación y una lectura posterior.

La lección `10.command-dispatcher/02.cycle-2-prototypes` del curso de JavaScript desarrolla búsqueda y sombreado de propiedades. Aquí partimos de una incidencia de estado compartido y probamos además dos excepciones a la regla simplificada de que asignar siempre crea una propiedad propia.

## Reproducir la contaminación

Archivo: `examples/javascript-prototipo-estado/experiment.mjs`, versión reducida del caso.

```js
class Shared {}
Shared.prototype.lines = [];
const first = new Shared();
const second = new Shared();

first.lines.push('libro');
console.log(second.lines);                  // ['libro']
console.log(Object.hasOwn(first, 'lines'));  // false
console.log(first.lines === second.lines);  // true
```

La lectura `first.lines` busca primero en la instancia y después en su prototipo. Allí encuentra el array. `push` modifica ese objeto; no asigna una propiedad `lines` a `first`.

```text
first ── [[Prototype]] ──┐
                         ├──> Shared.prototype.lines ──> ['libro']
second ─ [[Prototype]] ──┘
```

En este caso las instancias comparten la misma referencia al array, no solo dos arrays con contenido igual. `Object.hasOwn` ayuda a localizar la propiedad, pero una propiedad propia también podría contener un objeto compartido por otra vía. Comprobar propiedad e identidad responde a preguntas distintas.

## Mutar no es lo mismo que asignar

Con la propiedad de datos ordinaria y escribible creada arriba, `first.lines = ['bolígrafo']` crea una propiedad propia en `first`. A partir de entonces la lectura encuentra esa propiedad antes que la heredada. `second` sigue viendo `['libro']`: la asignación no sustituyó el array del prototipo.

| Operación | ¿`first` tiene `lines` propia? | ¿Qué ve `second`? |
| --- | --- | --- |
| `first.lines.push('libro')` | No | `['libro']` |
| Después, `first.lines = ['bolígrafo']` | Sí | `['libro']` |

<iframe src="/assets/interactive/javascript-prototipo-estado/explorer.html" title="Resultados de propiedades heredadas y estado por instancia" loading="lazy" width="100%" height="360" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/javascript-prototipo-estado/explorer.html). Muestra resultados guardados del laboratorio con Node.js 22.22.0.

## Compartir comportamiento, no necesariamente datos

Archivo: `examples/javascript-prototipo-estado/experiment.mjs`, alternativa probada.

```js
class Separate {
  constructor() { this.lines = []; }
  add(line) { this.lines.push(line); }
}
```

Cada llamada al constructor crea un array nuevo, mientras que las instancias encuentran `add` en el prototipo. En el test `x.add === y.add` es `true`, pero `x.lines === y.lines` es `false`: llamar al método compartido con `x.add(...)` utiliza `x` como receptor y modifica sus líneas. Si el constructor recibe un array externo, asignarlo directamente no crea una copia; la propiedad propia puede seguir apuntando a datos compartidos.

Esta alternativa protege la independencia de los arrays creados por ese constructor. No vuelve inmutables sus elementos ni protege frente a código que recibe una referencia al array. La entrega sobre [instantáneas y aislamiento](/posts/javascript-valores-referencias-coercion) explora esas fronteras.

## Una asignación puede activar un setter o fallar

La regla de sombreado anterior tiene condiciones. Si el prototipo define `set lines(value)`, la asignación a `instance.lines` puede invocar ese setter con la instancia como `this`; el setter decide qué hacer y no tiene por qué crear `lines`. Si la propiedad de datos heredada es no escribible, la asignación ordinaria falla; en el módulo ES estricto del experimento lanza `TypeError`.

El laboratorio verifica ambos controles. No generalices tampoco a `Proxy`: sus trampas pueden alterar la operación. Para diagnosticar un caso real, inspecciona el descriptor con `Object.getOwnPropertyDescriptor` en el objeto donde se encontró la propiedad y considera también la extensibilidad del receptor. El algoritmo ordinario está definido en [ECMAScript: OrdinarySetWithOwnDescriptor](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinarysetwithowndescriptor).

## Reproducir y decidir

Desde la raíz del blog, con Node.js 22:

```bash
node examples/javascript-prototipo-estado/run.mjs
node --test examples/javascript-prototipo-estado/experiment.test.mjs
```

Las cuatro pruebas cubren la contaminación, el sombreado, los arrays independientes con método compartido y las dos excepciones de asignación. El experimento utiliza objetos ordinarios; no compara rendimiento, memoria ni comportamientos de proxies o navegadores.

Si la colección debe ser independiente, créala por instancia o copia la entrada según el contrato. Si el estado debe ser compartido deliberadamente, haz visible esa relación y define quién puede mutarlo. Congelar el prototipo no congela automáticamente un array al que apunta: las garantías de inmutabilidad requieren examinar el grafo completo y sus tipos.

**Ejercicio:** elimina `first.lines` después de la asignación del ejemplo compartido. Comprueba que deja de ser propia y que vuelve a verse `['libro']`; añade un test que falle si también se ha modificado la propiedad del prototipo. Después pasa el mismo array externo a dos instancias y verifica que tener propiedades propias no implica independencia.

## Referencias

Consultadas el 21 de diciembre de 2026: [ECMAScript: operaciones ordinarias de asignación](https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html#sec-ordinarysetwithowndescriptor) y [MDN: cadena de prototipos](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain).
