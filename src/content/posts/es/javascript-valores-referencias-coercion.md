---
id: P013-VALUES
title: 'Valores y referencias en JavaScript: por qué cambiar una copia puede cambiar el original'
published: 2026-12-06T11:00:00Z
locale: es
translationKey: javascript-values-references-coercion
slug: javascript-valores-referencias-coercion
draft: true
status: draft
level: inicial
prerequisites: [P012-STATE]
description: 'Entiende primitivas, referencias, copias superficiales y conversiones de tipo con ejemplos concretos de JavaScript.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, fundamentos, memoria]
---

Copias una configuración, cambias una opción y descubres que la configuración original también ha cambiado. El problema no está en que JavaScript haya ignorado la copia: probablemente has copiado la referencia de un objeto anidado, no ese objeto.

Comprender qué valor se copia y qué objetos se comparten ayuda a interpretar mutaciones, comparaciones y cierres. Vamos a verlo con ejemplos pequeños antes de examinar la memoria retenida por una closure.

## Las variables guardan valores

JavaScript distingue valores primitivos, como números, cadenas, booleanos, `null`, `undefined`, `bigint` y símbolos, de objetos. Al asignar una variable a otra se copia su valor. Cuando el valor identifica un objeto, ambas variables pueden referirse al mismo objeto:

```js
let first = { retries: 2 };
let second = first;
second.retries = 3;
console.log(first.retries); // 3

second = { retries: 4 };
console.log(first.retries); // 3
```

La asignación inicial copia la referencia al objeto. Modificar una propiedad a través de `second` afecta al objeto compartido. Reasignar `second` después solo cambia el valor de esa variable; `first` sigue apuntando al primer objeto.

```text
antes de reasignar                 después de reasignar
first ──┐                          first ──> { retries: 3 }
        ├──> { retries: 3 }       second ──> { retries: 4 }
second ─┘
```

Es un modelo conceptual: ECMAScript no exige una dirección de memoria concreta ni que un motor almacene todos los valores de la misma manera. Lo que importa para el código es la identidad observable y el comportamiento de las operaciones.

## Una copia superficial no duplica los objetos anidados

```js
const original = { retry: { limit: 2 } };
const copy = { ...original };
copy.retry.limit = 5;
console.log(original.retry.limit); // 5
console.log(copy === original);    // false
console.log(copy.retry === original.retry); // true
```

El operador de expansión crea aquí un objeto exterior distinto, pero copia el valor de la propiedad `retry`, que sigue haciendo referencia al mismo objeto interior. Si queremos cambiar ese límite sin modificar el original, también hay que crear una nueva copia de esa parte:

```js
const updated = { ...original, retry: { ...original.retry, limit: 7 } };
console.log(original.retry.limit); // 5
console.log(updated.retry.limit);  // 7
```

No hay una estrategia de copia profunda adecuada para todos los valores. Por ejemplo, copiar mediante JSON tiene limitaciones con tipos y estructuras; [`structuredClone`](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone) admite más tipos y referencias circulares, pero tampoco copia cualquier valor, como funciones. Elige según los datos y el comportamiento necesario.

## Comparar objetos y convertir tipos

Dos objetos con las mismas propiedades no son el mismo objeto:

```js
console.log({ id: 1 } === { id: 1 }); // false
const item = { id: 1 };
console.log(item === item); // true
console.log('5' == 5);  // true: hay conversión de tipo
console.log('5' === 5); // false: los tipos son distintos
```

`===` compara identidad en el caso de objetos y no convierte tipos diferentes. `==` aplica reglas de conversión que pueden dificultar la lectura; validar y convertir las entradas explícitamente suele hacer más claro el contrato. Hay matices: `NaN === NaN` es `false`, mientras que `Object.is(NaN, NaN)` es `true`. Consulta las [comparaciones de igualdad de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness) antes de generalizar estas reglas a todos los valores.

Convertir tampoco significa validar. Por ejemplo, `Number('')` produce `0`, aunque una entrada vacía quizá deba rechazarse. Comprueba primero el formato y los límites que necesita la aplicación.

## Una referencia compartida también puede prolongar la vida de un objeto

Una función que conserva acceso a un array puede seguir viendo sus modificaciones después de que termine la función que la creó. En la [siguiente entrega](/posts/javascript-closures-memoria-retencion) observaremos esa relación con pruebas y un experimento de memoria, y veremos cuándo capturar un valor pequeño cambia la semántica.
