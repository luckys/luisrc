---
id: P013-MODULES
title: 'ES modules: qué se comparte cuando importas un módulo JavaScript'
published: 2026-12-06T11:03:00Z
locale: es
translationKey: javascript-es-modules-live-bindings
slug: javascript-es-modules-importaciones-bindings
draft: true
status: draft
level: intermedio
prerequisites: [P013-CLOSURES]
description: 'Comprende exportaciones, live bindings, estado compartido y ciclos de importación con un ejemplo comprobado en Node.js.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, nodejs, fundamentos]
---

Un módulo exporta un contador y otro lo importa. Después de incrementar el contador, el segundo módulo también observa el nuevo valor. ¿Se copió el número al importar? En los **ES modules**, las importaciones son enlaces vivos a las exportaciones, no una fotografía tomada en ese instante.

Este comportamiento es útil para compartir código, pero puede sorprender cuando un módulo contiene estado mutable. Vamos a seguir un ejemplo pequeño y a separar lo que garantiza el lenguaje de las decisiones del entorno que carga los archivos.

## Exportar un valor y observarlo desde otro módulo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/javascript-runtime/modules) tiene dos archivos. El primero es responsable de cambiar el contador:

```js
// counter.mjs
export let count = 0;
export function increment() { count += 1; }
export function reset() { count = 0; }
```

El segundo importa el enlace y lo consulta cuando se llama a `readCount`:

```js
// reader.mjs
import { count } from './counter.mjs';
export function readCount() { return count; }
```

```text
counter.mjs: count ── export ──> enlace importado en reader.mjs
       │                                   │
   increment() cambia count          readCount() lee el valor actual
```

Si otro archivo llama a `increment()` y después a `readCount()`, obtiene `1`. El importador no puede reasignar directamente el enlace importado: debe usar una operación proporcionada por el módulo que lo exporta. Si el valor exportado fuera un objeto mutable, la imposibilidad de reasignar el enlace no impediría por sí sola modificar propiedades del objeto.

## Compartir módulo no significa evitar todo el estado global

Para la misma identidad de módulo resuelta en una ejecución de Node.js, los importadores del ejemplo observan la misma instancia y su estado. Las pruebas también comprueban una segunda importación dinámica del mismo archivo. Esto no significa que nombres parecidos identifiquen siempre el mismo módulo: el entorno resuelve los identificadores y las URL distintas pueden dar lugar a instancias distintas.

El contador compartido es deliberadamente sencillo. En una aplicación puede hacer que pruebas o peticiones interfieran entre sí si todas cambian el mismo estado. Una alternativa es exportar una función que cree un contador nuevo por cada contexto y pasar esa instancia a quienes la necesiten. La decisión depende de si se busca compartir o aislar ese estado.

## Archivos, exportaciones y ciclos

Las exportaciones con nombre permiten importar partes concretas: `import { increment } from './counter.mjs'`. También existe la exportación `default`, que se importa con otra sintaxis; ninguna de las dos formas determina por sí sola cómo debes organizar un proyecto.

En Node.js, `.mjs` identifica explícitamente un módulo ES y las rutas relativas de `import` requieren la extensión en la resolución habitual. En un navegador, un `<script type="module">` utiliza el cargador del navegador; herramientas de build y otros entornos pueden aplicar reglas de resolución diferentes. Consulta la [documentación de módulos ES de Node.js](https://nodejs.org/api/esm.html) para las reglas de ese runtime.

Dos módulos pueden importarse mutuamente. Un ciclo no falla siempre, pero acceder a un enlace léxico antes de que se inicialice puede producir un `ReferenceError`. Si aparece una dependencia circular difícil de seguir, revisa si una responsabilidad compartida debe extraerse o si se puede invertir una dependencia. Cambiar archivos de lugar sin entender el ciclo puede simplemente trasladar el problema.

## Ejecutar la prueba

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/javascript-runtime
node --test modules.test.mjs
```

La prueba reinicia el contador, llama a `increment`, comprueba el valor mediante ambos importadores y vuelve a reiniciarlo. Una importación dinámica del mismo identificador observa el mismo valor. Se ejecutó en Node.js; no prueba el comportamiento de un bundler ni de varios procesos.

Como ejercicio, crea una función `createCounter` que devuelva un contador independiente y comprueba que incrementar uno no cambia otro. Para ampliar, consulta la [referencia de `import` de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import), que describe los *live bindings*.
