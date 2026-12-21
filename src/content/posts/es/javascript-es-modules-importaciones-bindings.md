---
id: P013-MODULES
title: 'El mismo archivo, dos módulos: cómo una URL puede dividir el estado en Node.js'
published: 2026-12-06T11:03:00Z
locale: es
translationKey: javascript-es-modules-live-bindings
slug: javascript-es-modules-importaciones-bindings
draft: true
status: draft
level: avanzado
prerequisites: [P013-CLOSURES]
description: 'Compara dos importaciones del mismo archivo con URL distintas y sigue su estado, sus clases y una dependencia compartida.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, nodejs, modulos]
---

Un módulo mantiene un contador y registra un componente al inicializarse. Dos partes de la aplicación lo importan desde el mismo archivo, pero cada una ve un contador distinto; además, el registro contiene dos entradas. El archivo no se ha duplicado en disco. En Node.js, las URL resueltas de las importaciones son distintas.

El [curso de JavaScript](https://github.com/Learning-Hard-Yourself/learning-hard-yourself-mooc/blob/main/content/es/00.javascript-fundamentals/21.module-plugin-loader/01.cycle-1-dynamic-esm.md) explica *live bindings* y cómo se reutiliza un módulo con la misma URL. Aquí investigaremos el caso contrario y una sutileza: duplicar la instancia del módulo principal no necesariamente duplica sus dependencias.

## Dos URL para un mismo archivo

El [laboratorio](https://github.com/luckys/luisrc/blob/posts-series/examples/node-esm-identidad/component.mjs) contiene un módulo con un contador local y una clase:

```js
// component.mjs
import { registrations } from './registry.mjs';

const variant = new URL(import.meta.url).searchParams.get('variant');
registrations.push(variant);
let count = 0;
export const registry = registrations;
export class Ticket {}
export function add() { count++; }
export function read() { return count; }
```

Un proceso Node importa dos URL del archivo y vuelve a importar la primera:

```js
const aUrl = new URL('./component.mjs?variant=a', import.meta.url);
const bUrl = new URL('./component.mjs?variant=b', import.meta.url);
const a = await import(aUrl.href);
const sameA = await import(aUrl.href);
const b = await import(bUrl.href);
a.add();
```

Con Node.js 22.22.0 y el cargador estándar, `a === sameA` es `true`, mientras que `a !== b` es `true`. Los valores de `a.read()`, `sameA.read()` y `b.read()` son `1`, `1` y `0`. Se ha evaluado el código del componente para cada una de esas dos URL; volver a importar la primera reutiliza su instancia en este proceso.

[Node documenta](https://nodejs.org/api/esm.html#file-urls) que los módulos ES con URL `file:` se cargan de nuevo cuando cambia la query o el fragmento. Esto describe las reglas del cargador de Node, no una promesa de que cualquier empaquetador o plataforma resuelva todas las rutas del mismo modo.

## Compartir archivo no implica compartir identidad de clase

Cada evaluación también crea su propia clase `Ticket`:

```js
const ticket = new a.Ticket();
console.log(ticket instanceof a.Ticket); // true
console.log(ticket instanceof b.Ticket); // false
```

Ambas clases proceden del mismo texto de archivo, pero son funciones constructoras distintas en este experimento. Un registro por clase, una comprobación `instanceof` o una comparación por identidad pueden producir resultados inesperados si se asumía una única instancia del módulo.

Eso no significa que `instanceof` sea una validación de datos suficiente ni que dos objetos con el mismo contenido sean equivalentes para todas las operaciones. La decisión depende del contrato entre componentes: a veces es más apropiado intercambiar datos explícitos o una interfaz que dependa menos de la identidad de un constructor.

## La dependencia puede seguir siendo compartida

`component.mjs` importa `./registry.mjs` sin query. En estas dos importaciones la dependencia se resuelve a la misma URL de `registry.mjs`: el parámetro del componente no se añade automáticamente a la referencia relativa. Por eso `a.registry === b.registry` es `true` y el registro contiene `['a', 'b']`.

![Dos URL de component tienen contadores separados; ambas apuntan a la misma URL de registry y comparten el registro](/assets/visuals/node-esm-identidad/grafo.svg)

El experimento muestra una situación mixta: **estado local separado y dependencia compartida**. Introducir una nueva URL para un módulo no equivale a recrear todo su grafo. Si el código de nivel superior registra callbacks, abre recursos o modifica una dependencia compartida, volver a evaluarlo puede repetir esos efectos. Hay que diseñar explícitamente su inicialización y limpieza.

<iframe src="/assets/interactive/node-esm-identidad/explorer.html" title="Comparar contadores, clases y dependencia compartida entre dos URL de módulo" loading="lazy" width="100%" height="430" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/node-esm-identidad/explorer.html). Muestra una captura del proceso Node; el navegador no ejecuta esos módulos.

## Qué comprobar al diagnosticar el problema

Compara las URL resueltas, incluidos query y fragmento, y sigue también las dependencias relevantes. En Node puedes registrar `import.meta.url` desde el módulo y examinar cómo se construyen los especificadores. Si necesitas cargar una ruta de sistema de archivos como URL, la [documentación de Node](https://nodejs.org/api/esm.html#file-urls) recomienda considerar `pathToFileURL`, entre otras razones por la codificación de caracteres especiales.

No uses un parámetro cambiante en cada `import()` como solución general de recarga: puede crear numerosas identidades de módulo y no garantiza aislamiento del grafo ni limpieza de efectos. La [referencia de `import()` de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import) también advierte sobre la retención de módulos al generar especificadores únicos.

Si la aplicación necesita varios contadores deliberadamente, una fábrica que cree instancias explícitas puede hacer visible quién posee cada estado. Si necesita una única instancia, revisa la resolución y evita inicializaciones con efectos globales inesperados. Ninguna de las dos decisiones resuelve por sí sola el ciclo de vida de recursos externos.

## Reproducir el experimento

Desde la raíz del proyecto, con Node.js:

```bash
node examples/node-esm-identidad/experiment.mjs
node --test tests/node-esm-identidad.test.mjs tests/node-esm-identidad-view.test.mjs
```

La prueba inicia un proceso nuevo y comprueba namespaces, contadores, identidad de clase y registro compartido. La segunda compara los valores funcionales con la captura del visor. Las URL son locales y fijas; no se hace red.

No hemos probado navegadores, CommonJS, loaders personalizados, múltiples procesos ni empaquetadores. Tampoco medimos memoria o demostramos que una instancia pueda descargarse: esas preguntas necesitan experimentos y contratos propios del entorno.
