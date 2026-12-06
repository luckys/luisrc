---
id: P014-MAPPED
title: 'Mapped types en TypeScript: relacionar errores con campos de un formulario'
published: 2026-12-06T12:03:00Z
locale: es
translationKey: typescript-mapped-types-form-errors-readonly
slug: typescript-mapped-types-errores-readonly
draft: true
status: draft
level: intermedio
prerequisites: [P014-GENERICS]
description: 'Construye un mapa de errores a partir de las claves de un formulario y comprende los límites de readonly y Partial.'
author: 'Luis Ramírez Calle'
series: 'TypeScript y tipos seguros'
tags: [typescript, formularios, tipos]
---

Un formulario tiene los campos `name` y `email`. Queremos devolver errores asociados a esos campos sin mantener otra lista de nombres que pueda quedarse desactualizada. Un **mapped type** puede construir el tipo del resultado a partir de las claves del formulario.

Este recurso ayuda a mantener relacionados los tipos durante el desarrollo. Las reglas que determinan si un dato es válido siguen siendo código que debe ejecutarse y probarse.

## Derivar las claves sin repetirlas

Partimos de un tipo de entrada y transformamos cada una de sus claves en una propiedad opcional que contiene mensajes:

```ts
interface CustomerInput {
  name: string;
  email: string;
}

type FieldErrors<T> = { [K in keyof T]?: string[] };
```

`keyof T` obtiene las claves conocidas, `K in` las recorre al construir el tipo y `?` indica que cada entrada puede faltar. Una validación correcta puede devolver `{}`; si falla un campo, puede aparecer su lista de mensajes.

```text
CustomerInput             FieldErrors<CustomerInput>
  name: string      ──>     name?: string[]
  email: string     ──>     email?: string[]
```

El compilador rechaza un literal como `{ phone: ['Inválido'] }` en este contexto porque `phone` no es una clave conocida de `CustomerInput`. Como TypeScript utiliza tipos estructurales, no conviene interpretar esa comprobación como una garantía general de que ningún objeto en runtime tendrá propiedades adicionales.

## La regla de validación sigue existiendo

En el [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/typescript-payment/src/generics.ts), una función rellena el mapa:

```ts
function validateCustomer(input: CustomerInput): FieldErrors<CustomerInput> {
  const errors: FieldErrors<CustomerInput> = {};
  if (!input.name.trim()) errors.name = ['El nombre es obligatorio'];
  if (!input.email.includes('@')) errors.email = ['El correo debe contener @'];
  return errors;
}
```

La condición del correo solo exige el carácter `@`. Es una regla simplificada para ilustrar el mapa: no verifica toda la sintaxis ni demuestra que la persona controle la dirección. Y si `input` llega de una petición externa, primero debemos comprobar que tiene la forma esperada, como vimos en [validación con Zod](/posts/typescript-unknown-zod-validacion-runtime).

## Partial y readonly tienen límites concretos

TypeScript incluye utilidades como `Partial<T>`, que hace opcionales las propiedades de primer nivel, y `Readonly<T>`, que impide reasignarlas a través de esa vista durante la comprobación de tipos. Son útiles cuando representan el contrato que necesitamos; no modifican el objeto en ejecución.

```ts
const mutable = { name: 'Ana', email: 'ana@example.test' };
const view: Readonly<typeof mutable> = mutable;
// view.name = 'Luis'; // error de tipos
mutable.name = 'Luis';
console.log(view.name); // Luis
```

Ambas variables observan el mismo objeto. `readonly` tampoco congela automáticamente objetos anidados. Si necesitas restricciones en ejecución o copias independientes, decide y prueba ese comportamiento por separado. La [documentación de tipos de objeto](https://www.typescriptlang.org/docs/handbook/2/objects.html#readonly-properties) explica la diferencia.

## Ejecutar y ampliar el ejemplo

En el repositorio de ejemplos, con Node.js 24.19 o posterior y pnpm 12.8.1:

```bash
cd packages/typescript-payment
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace test
```

Las pruebas comprueban un formulario válido y otro con errores en ambos campos. La compilación también verifica los errores esperados para una clave desconocida y para la asignación mediante `Readonly`. El ejemplo no verifica correo ni trata datos externos sin validar.

Como ejercicio, añade un campo `country` y una regla para él. Comprueba que el tipo de errores lo admite sin enumerarlo de nuevo, pero escribe también una prueba para la nueva regla. La [guía de mapped types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html) muestra cómo añadir o quitar modificadores.
