---
id: P014-STRUCTURAL
title: 'TypeScript y tipos estructurales: por qué un campo interno puede terminar en una respuesta JSON'
published: 2026-12-07T10:00:00Z
locale: es
translationKey: typescript-structural-types-serialization-boundary
slug: typescript-tipos-estructurales-filtracion-datos
draft: true
status: draft
level: intermedio
prerequisites: []
description: 'Sigue una propiedad desde la comprobación estática hasta JSON.stringify y descubre por qué asignar un tipo público no elimina datos.'
author: 'Luis Ramírez Calle'
series: 'TypeScript y tipos seguros'
tags: [typescript, seguridad, tipos, javascript]
---

Un endpoint devuelve un objeto de usuario. Para evitar exponer un token interno, alguien asigna ese objeto a un tipo que solo declara el identificador. El compilador lo acepta; la respuesta sigue incluyendo el token.

La causa está en la frontera entre dos procesos distintos: el comprobador de **TypeScript** razona sobre tipos durante el desarrollo y `JSON.stringify` recorre propiedades del objeto JavaScript durante la ejecución. Para decidir dónde proteger los datos necesitamos seguir ambas operaciones por separado.

## El tipo describe una vista; no transforma el objeto

```ts
interface PublicUser {
  id: string;
}

const user = { id: '42', token: 'secret' };
const publicUser: PublicUser = user;

console.log(JSON.stringify(publicUser));
// {"id":"42","token":"secret"}
```

La asignación es válida porque TypeScript usa **compatibilidad estructural**: comprueba que `user` tenga al menos las propiedades requeridas por `PublicUser`, con tipos compatibles. Tener `token` no impide esa asignación. `user` y `publicUser` siguen apuntando al mismo objeto; no se ha hecho ninguna copia.

```text
Comprobación estática                 Ejecución JavaScript

{ id, token } → ¿tiene id? → sí       user ─────┐
PublicUser requiere id                          ├→ { id, token } → JSON
                                       publicUser ┘
```

`JSON.stringify` serializa las propiedades propias, enumerables y con clave de texto que sean serializables, según sus reglas; no consulta la interfaz. Por ejemplo, valores `undefined` como propiedades de objetos se omiten, mientras que métodos `toJSON` y un *replacer* pueden modificar el resultado. No hay que convertir este ejemplo en la regla de que siempre se serializan todas las propiedades.

## Por qué un literal sí puede producir un error

```ts
// Error: el literal declara una propiedad que PublicUser no conoce.
const direct: PublicUser = { id: '42', token: 'secret' };
```

En esta posición TypeScript aplica una **comprobación de propiedades sobrantes** al literal recién creado. Ayuda a detectar errores como una clave mal escrita, pero no convierte `PublicUser` en un tipo exacto que elimine campos. Al pasar primero por `user`, como en el ejemplo anterior, la asignación estructural es válida.

Tampoco sirve cambiar la anotación por `as PublicUser`: una aserción comunica una suposición al comprobador; no filtra propiedades. La [documentación sobre compatibilidad de tipos](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) explica la relación estructural y sus concesiones de seguridad.

## Qué ocurre entre el código TypeScript y la respuesta

```text
archivo .ts → comprobación y emisión → JavaScript → JSON.stringify → respuesta
              tipos y diagnósticos    objeto real   datos serializados
```

Las interfaces y anotaciones de este ejemplo desaparecen del JavaScript emitido. El código sigue ejecutándose en un motor JavaScript, por ejemplo V8 en Node.js; TypeScript no supervisa los valores al serializarlos. Algunos elementos de TypeScript pueden generar código JavaScript, así que no debe confundirse la eliminación de anotaciones con afirmar que toda construcción de TypeScript desaparece.

Además, según la configuración del compilador, pueden emitirse archivos incluso si existen errores de tipos. Una compilación que emite JavaScript y una comprobación de tipos satisfactoria son resultados diferentes; para bloquear la emisión ante errores existe `noEmitOnError`.

## Crear una frontera de salida explícita

Si la respuesta solo debe contener `id`, construye el objeto que realmente quieres enviar:

```ts
interface PublicUser {
  id: string;
}

function toPublicUser(user: { id: string }): PublicUser {
  return { id: user.id };
}

const user = { id: '42', token: 'secret' };
console.log(JSON.stringify(toPublicUser(user)));
// {"id":"42"}
```

Ahora sí hay un objeto nuevo con la propiedad permitida. Una prueba de la respuesta serializada puede comprobar que el token no aparece; comprobar solo el tipo de retorno no detectaría el primer fallo. Si `id` procede de una fuente no fiable, su validación es otro paso: este mapper asume que ya recibió un valor con la forma indicada.

En objetos anidados hay que decidir también qué campos copiar en cada nivel. Las respuestas construidas con una lista explícita de campos suelen ser más fáciles de revisar que copiar el objeto completo y eliminar unas pocas propiedades sensibles, sobre todo cuando el modelo interno incorpora campos nuevos.

## Una proyección superficial puede filtrar datos anidados

El [laboratorio](https://github.com/luckys/luisrc-blog/tree/main/examples/typescript-frontera-json) añade un perfil con `displayName` e `internalNote`. Las tres funciones siguientes declaran el mismo retorno `PublicUser`, que solo incluye `id` y `profile.displayName`. Los datos y el token del ejemplo son ficticios.

Archivo: `examples/typescript-frontera-json/boundary.mts`.

```ts
export function narrow(user: InternalUser): PublicUser { return user; }
export function shallow(user: InternalUser): PublicUser {
  return { id: user.id, profile: user.profile };
}
export function project(user: InternalUser): PublicUser {
  return { id: user.id, profile: { displayName: user.profile.displayName } };
}
```

La primera devuelve el objeto original. La segunda crea una raíz nueva, pero pasa el perfil interno tal cual. La tercera construye también el perfil público. Compilamos con TypeScript **5.9.3**, `strict` y `noEmitOnError`, y ejecutamos con Node **22.22.0**:

| Estrategia | `token` en JSON | `profile.internalNote` en JSON |
| --- | --- | --- |
| Anotación de tipo | Sí | Sí |
| Proyección solo de raíz | No | Sí |
| Proyección de ambos niveles | No | No |

<iframe src="/assets/interactive/typescript-frontera-json/explorer.html" title="Campos serializados según la estrategia de proyección" loading="lazy" width="100%" height="430" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/typescript-frontera-json/explorer.html). Enseña JSON generado por el experimento, no procesa datos del lector. La proyección protege únicamente las propiedades omitidas en esta ruta: también hay que revisar listas anidadas, logs, errores, otras respuestas y cualquier `toJSON` que intervenga. No sustituye autorización ni valida datos externos.

El curso de TypeScript ya aborda compatibilidad estructural y validación de JSON **de entrada** en `12.api-router`. La diferencia de este caso es la **salida**: incluso con un objeto interno ya tipado, el valor serializado puede contener más datos que la interfaz pública. Para una aplicación real también puedes utilizar un serializador o esquema que proyecte la salida, siempre que pruebes su comportamiento concreto ante campos desconocidos y objetos anidados; un validador que solo acepte la forma mínima sin eliminar extras no garantiza esa proyección.

## Reproducir la comprobación y el JSON

Desde la raíz del blog, tras instalar sus dependencias:

```bash
node examples/typescript-frontera-json/run.mjs
node --test examples/typescript-frontera-json/boundary.test.mjs
```

El test compila el archivo en un directorio temporal con el TypeScript instalado por el proyecto y comprueba el JSON, no solo el tipo. El archivo incluye además un literal con `@ts-expect-error`: la comprobación falla si deja de producirse el error esperado. Tres pruebas observan las dos filtraciones y la proyección; no prueban una ruta HTTP ni una política completa de seguridad.

**Ejercicio:** añade `profile.preferences` con una propiedad pública y otra interna. Modifica la proyección para incluir únicamente la pública y escribe una prueba que compare el JSON completo. Debe fallar si reutilizas el objeto interno de preferencias.

## Cuándo importa esta diferencia

La tipificación estructural resulta cómoda para integrar objetos y bibliotecas de JavaScript. El coste es que una vista más estrecha no demuestra que el valor real carezca de datos adicionales. La misma distinción importa al registrar logs, publicar eventos o pasar datos a otra capa.

La comprobación de tipos detecta muchos errores antes de ejecutar el programa. La protección de una frontera necesita, además, código que construya o valide el dato real y pruebas que observen lo que cruza esa frontera. El laboratorio se comprobó con TypeScript 5.9.3 en modo estricto y Node.js 22.22.0; no depende de un framework HTTP.

Para profundizar, consulta la [documentación de propiedades sobrantes](https://www.typescriptlang.org/docs/handbook/2/objects.html#excess-property-checks) y las [reglas de JSON.stringify](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify).

Fuentes primarias consultadas el 21 de diciembre de 2026: [compatibilidad de tipos de TypeScript](https://www.typescriptlang.org/docs/handbook/type-compatibility.html), [propiedades sobrantes](https://www.typescriptlang.org/docs/handbook/2/objects.html#excess-property-checks) y [ECMAScript: JSON.stringify](https://tc39.es/ecma262/multipage/structured-data.html#sec-json.stringify).
