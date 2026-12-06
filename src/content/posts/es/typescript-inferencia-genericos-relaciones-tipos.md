---
id: P014-GENERICS
title: 'Inferencia y genéricos en TypeScript: conservar la relación entre los tipos'
published: 2026-12-06T12:02:00Z
locale: es
translationKey: typescript-inference-generics-relationships
slug: typescript-inferencia-genericos-relaciones-tipos
draft: true
status: draft
level: intermedio
prerequisites: [P014-UNIONS]
description: 'Aprende cuándo TypeScript infiere tipos y cómo un genérico relaciona un objeto, una clave y el valor que devuelve.'
author: 'Luis Ramírez Calle'
series: 'TypeScript y tipos seguros'
tags: [typescript, fundamentos, tipos]
---

Queremos una función que lea una propiedad de un objeto. Para un cliente debería aceptar `name` y devolver un texto; para otro objeto podría aceptar `active` y devolver un booleano. Si declaramos que siempre devuelve `string | boolean`, perdemos la relación entre la clave elegida y el resultado.

Los **genéricos** permiten expresar esa relación. Antes de usarlos conviene entender la inferencia: muchas veces TypeScript ya puede deducir un tipo sin que lo escribamos.

## La inferencia deduce tipos a partir del contexto

```ts
const name = 'Ana'; // TypeScript puede inferir el literal 'Ana'
let count = 0;      // number: la variable puede cambiar
count = 1;
```

La inferencia reduce anotaciones repetidas, pero no conoce todos los requisitos de negocio. Un `number` no significa automáticamente que sea positivo, ni que represente céntimos enteros seguros. En una frontera pública puede ser útil anotar parámetros y retornos para comunicar el contrato; en datos externos también hay que [validar en ejecución](/posts/typescript-unknown-zod-validacion-runtime).

El contexto influye en la inferencia y algunos literales se amplían para permitir cambios posteriores. Comprueba el tipo en el editor o con el compilador, especialmente con arrays, objetos y uniones.

## Un genérico relaciona entrada y salida

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/typescript-payment/src/generics.ts) incluye esta función:

```ts
export function readField<T extends object, K extends keyof T>(item: T, key: K): T[K] {
  return item[key];
}
```

`T` representa el tipo del objeto y `K` una de sus claves. `keyof T` obtiene las claves conocidas; `T[K]` representa el tipo de la propiedad seleccionada. No estamos convirtiendo datos: estas expresiones sirven al análisis estático.

```text
{ name: string, active: boolean } + 'name'   ──> string
{ name: string, active: boolean } + 'active' ──> boolean
```

```ts
const customer = { name: 'Ana', active: true };
const name = readField(customer, 'name');     // string
const active = readField(customer, 'active'); // boolean
// readField(customer, 'phone');              // error: clave desconocida
```

TypeScript infiere `T` y `K` a partir de los argumentos de estas llamadas. La restricción no comprueba que un valor recibido de la red tenga realmente esa forma; tampoco impide que JavaScript sin comprobar o una aserción incorrecta llame a la función con otros datos.

## Una restricción no es una validación de negocio

`T extends object` limita qué tipos acepta el compilador, pero no exige una clase concreta ni valida propiedades específicas. Una restricción más precisa puede requerir una capacidad, por ejemplo `T extends { id: string }`, si la función realmente necesita leer `id`.

No hace falta convertir cada función en genérica. Si una operación solo trabaja con un tipo fijo, una firma concreta puede ser más fácil de entender. Un genérico aporta valor cuando conserva una relación entre tipos que de otro modo se perdería.

## Comprobar el contrato

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/typescript-payment
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace test
```

El compilador comprueba que `name` devuelve `string` y que una clave desconocida produce un error esperado. La prueba de ejecución comprueba la lectura de un texto y un booleano. Se usó TypeScript 5.9.2 en modo estricto; las pruebas no sustituyen la validación de entradas externas.

Como ejercicio, añade una propiedad numérica a `customer` y comprueba el tipo inferido de su lectura. Después continúa con [mapped types para errores de formulario](/posts/typescript-mapped-types-errores-readonly). La [guía de genéricos de TypeScript](https://www.typescriptlang.org/docs/handbook/2/generics.html) amplía restricciones e inferencia.
