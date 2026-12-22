---
id: P013-CLOSURES
title: 'Closures y memoria en JavaScript: cuándo una función conserva un array'
published: 2026-12-06T11:01:00Z
locale: es
translationKey: javascript-closures-memory-retention
slug: javascript-closures-memoria-retencion
draft: true
status: draft
level: intermedio
prerequisites: [P013-VALUES]
description: 'Observa cómo una closure conserva acceso a un array y compara esa decisión con capturar solo su longitud.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, nodejs, memoria, closures]
---

Una función necesita mostrar cuántas filas había en un informe. Para hacerlo, conserva una referencia al array completo. Aunque el resto de la aplicación ya no lo use, ese array puede seguir siendo accesible mientras se conserve la función.

No todas las closures son fugas. El problema aparece cuando una referencia mantiene accesibles datos que ya no necesitamos durante más tiempo del previsto. En la [entrega anterior](/posts/javascript-valores-referencias-coercion) vimos cómo se comparten objetos; aquí observaremos una consecuencia con Node.js.

## Una closure conserva acceso a su entorno

```js
function retainedCounter(rows) {
  return () => rows.length;
}

const rows = [1, 2];
const count = retainedCounter(rows);
rows.push(3);
console.log(count()); // 3
```

La función devuelta usa `rows` aunque `retainedCounter` ya haya terminado. No ha guardado una fotografía de la longitud: conserva acceso al array y ve el cambio posterior. La [guía de closures de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures) describe este vínculo con el entorno léxico.

```text
código que conserva count ──> función ──> rows ──> elementos del array
```

Los motores pueden optimizar la representación interna, pero deben respetar ese comportamiento observable. Mientras el array siga siendo alcanzable a través de una referencia necesaria, el recolector no puede tratarlo como un dato inaccesible.

## La pregunta de diagnóstico es quién conserva la función

Una closure no necesita que la función que la creó siga en la pila. Si una estructura de larga vida conserva la función, la información necesaria para resolver sus variables libres también debe seguir disponible mientras pueda observarse. El motor es libre de optimizar cómo la representa: un diagrama de referencias es un modelo de razonamiento, no una promesa sobre los objetos internos exactos de V8.

Por ejemplo, una caché de callbacks que nunca elimina entradas puede conservar una función por cada informe. Si cada una necesita el array correspondiente, liberar la variable local del código que registró el callback no basta:

```text
raíz del programa → caché de callbacks → closure → array → filas
```

La reparación depende de la vida útil deseada. Si el callback ya no debe usarse, eliminarlo de la caché corta esa ruta. Si debe seguir disponible y necesita la longitud actual, quizá haya que cambiar el contrato o limitar la vida del informe: capturar solo una cifra fija cambiaría el resultado. Y si existe otra ruta hacia el array, eliminar el callback por sí solo no hará que el array sea inalcanzable.

Un **heap snapshot** ayuda a investigar estas rutas. En Chrome DevTools se pueden comparar capturas tomadas tras repetir una operación y consultar los *retainers* del objeto sospechoso. El tamaño propio describe el objeto en sí; el tamaño retenido intenta reflejar lo que quedaría liberable si se eliminara ese objeto junto con los objetos que dependen exclusivamente de él. Ninguna de las dos cifras demuestra por sí sola que exista una fuga: hace falta relacionar la ruta con la vida útil esperada y repetir la operación bajo condiciones comparables. La [guía de heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots) explica las vistas disponibles.

## Capturar un número cambia el contrato

Si el requisito es conservar la cantidad **en el momento de crear el contador**, podemos pasar solo ese número:

```js
function countOnly(count) {
  return () => count;
}

const rows = [1, 2];
const count = countOnly(rows.length);
rows.push(3);
console.log(count()); // 2
```

La función ya no necesita el array para devolver la longitud inicial. Sin embargo, no es equivalente a `retainedCounter`: si necesitas la longitud actual, este cambio produce una respuesta distinta. En ese caso revisa quién conserva la función, cuándo deja de ser necesaria y qué otras referencias mantienen vivo el array.

## Medir sin confundir una observación con una garantía

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/javascript-runtime) crea dos millones de números y compara las dos opciones. Necesita Node.js 20 o posterior:

```bash
cd packages/javascript-runtime
node --test closures.test.mjs
node --expose-gc memory.mjs
```

En una ejecución local con Node.js 26.13.1 en Linux, el programa informó estos valores de `process.memoryUsage().heapUsed` tras solicitar una recolección en cada punto:

| Momento | Heap usado observado |
| --- | ---: |
| Inicio | 3,8 MiB |
| Closure que conserva el array | 19,4 MiB |
| Tras eliminar la referencia a esa closure | 4,1 MiB |
| Closure que conserva solo la longitud | 4,1 MiB |

La función que retenía el array devolvió `2000000` antes de eliminar su referencia. En esta ejecución, la caída posterior es coherente con la liberación de ese array. Los valores incluyen otras asignaciones y pueden variar según el motor, la versión y el entorno; no identifican por sí solos cada objeto ni miden toda la memoria del proceso.

Una repetición independiente, con Node **22.22.0** y la salida recogida por otro proceso, registró estas lecturas: `3,5`, `19,1`, `3,8`, `3,8` y `3,8 MiB`, en los mismos cinco momentos. Es una sola ejecución adicional, no una comparación de rendimiento entre versiones.

<iframe src="/assets/interactive/javascript-closures-medicion/explorer.html" title="Lecturas de heap de una ejecución local del experimento de closures" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/javascript-closures-medicion/explorer.html). Muestra los datos de Node 22 guardados en el blog. Con el paquete `javascript-runtime` clonado junto al blog, puedes generar otra captura desde la raíz del blog:

```bash
node examples/javascript-closures-medicion/run.mjs ../luisrc-blog-examples/packages/javascript-runtime
node --test tests/javascript-closures-medicion.test.mjs
```

Ajusta la ruta al lugar donde clonaste el paquete. El comprobador ejecuta el experimento original y registra sus cinco lecturas; no comprueba por sí mismo la identidad de objetos retenidos ni convierte los valores en una garantía del recolector. Las pruebas del propio paquete se repitieron también con Node 22 y pasaron.

`--expose-gc` habilita una función de V8 para el experimento. No es una API estándar de JavaScript ni garantiza que una aplicación de navegador recoja memoria en el mismo momento. `heapUsed` tampoco equivale a RSS ni incluye necesariamente toda la memoria externa. La [guía de gestión de memoria de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Memory_management) y la [documentación de `process.memoryUsage()`](https://nodejs.org/api/process.html#processmemoryusage) explican estas distinciones.

Las tres pruebas comprueban la semántica: observar cambios en el array, conservar solo la longitud inicial y compartir estado entre dos métodos de una closure. No afirman que el recolector deba ejecutarse en un instante concreto.

Antes de cambiar la captura, identifica cuánto tiempo debe vivir el callback y si necesita el valor actualizado o una fotografía. Esa decisión determina si conviene liberar el callback, cambiar lo que conserva o mantener el array y acotar su propietario.

Continúa con [prototipos y búsqueda de propiedades](/posts/javascript-prototipos-clases-busqueda-propiedades) y [ES modules y enlaces vivos](/posts/javascript-es-modules-importaciones-bindings) para completar estos fundamentos del runtime.
