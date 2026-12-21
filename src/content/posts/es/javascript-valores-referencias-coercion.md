---
id: P013-VALUES
title: 'Una instantánea clonada y congelada puede cambiar: aislamiento entre suscriptores en JavaScript'
published: 2026-12-06T11:00:00Z
locale: es
translationKey: javascript-values-references-coercion
slug: javascript-valores-referencias-coercion
draft: true
status: draft
level: intermedio
prerequisites: [P012-STATE]
description: 'Compara una instantánea compartida, copias por suscriptor y congelación recursiva para entender qué aislamiento aporta cada decisión.'
author: 'Luis Ramírez Calle'
series: 'JavaScript por dentro'
tags: [javascript, estado, concurrencia]
---

Un almacén entrega la misma instantánea a dos suscriptores. El primero cambia una opción anidada; el segundo recibe el valor alterado y una notificación guardada como historial también cambia. Sin embargo, el estado original sigue intacto. ¿Cómo puede ocurrir si la instantánea se creó con `Object.freeze(structuredClone(state))`?

La clonación y la congelación resuelven problemas distintos. Este artículo examina la frontera entre productor, suscriptores e historial mediante un ejemplo reproducible, para elegir una garantía de aislamiento en lugar de suponer que «congelado» significa inmutable en profundidad.

## El contrato que queremos comprobar

Partimos de datos sencillos: objetos literales con un número, dos referencias al mismo objeto anidado y un ciclo de vuelta a la raíz. Ambos suscriptores reciben una representación del estado inicial. El primero intenta modificar `retry.limit` de `2` a `99`; después el segundo lee ese campo. Guardamos también la referencia que recibió el primero, como haría un historial.

```text
estado original ──structuredClone──> snapshot compartido
       retry.limit = 2                retry.limit = 2
                                           │
                              suscriptor A ─┴─ suscriptor B
                              escribe 99       lee después
```

La lección de almacén observable del curso Learning Hard Yourself (`00.javascript-fundamentals/22.observable-store`) explica la creación de una instantánea congelada y la comparte durante una notificación. Su ejemplo plano de contador no presenta el problema. Con datos anidados, el aislamiento entre suscriptores y la inmutabilidad del historial requieren condiciones adicionales.

## Qué hace cada operación

Archivo: `examples/javascript-snapshots/snapshot.mjs`, versión simplificada de la primera estrategia.

```js
const snapshot = Object.freeze(structuredClone(source));
const saved = snapshot;
snapshot.retry.limit = 99;
console.log(source.retry.limit); // 2
console.log(saved.retry.limit);   // 99
```

`structuredClone` copia el grafo soportado y conserva sus relaciones internas: si dos propiedades apuntaban al mismo objeto, las dos apuntarán al mismo objeto **clonado**; también conserva ciclos. La copia separa este dato ordinario del original. `Object.freeze`, en cambio, afecta a las propiedades inmediatas de la raíz, no congela automáticamente `retry`. La [especificación HTML del algoritmo de clonación](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal) mantiene un mapa para preservar referencias ya visitadas; la [especificación de ECMAScript](https://tc39.es/ecma262/#sec-object.freeze) define la congelación del objeto recibido.

En módulos ES la ejecución es estricta. Intentar escribir una propiedad realmente congelada produce `TypeError`; cambiar aquí la propiedad del objeto anidado sin congelar sí funciona. El clon conserva alias internos deliberadamente: separar el grafo del original no implica que desaparezca el estado compartido **dentro** del clon.

## Tres estrategias, tres contratos

El [experimento completo](https://github.com/luckys/luisrc-blog/tree/main/examples/javascript-snapshots) ejecutado con Node.js 22.22.0 compara los siguientes resultados. El primer suscriptor siempre intenta escribir `99`:

| Estrategia | Estado original | Segundo suscriptor | Historial del primero | ¿Escritura rechazada? |
| --- | ---: | ---: | ---: | --- |
| Un clon, `freeze` superficial | 2 | 99 | 99 | No |
| Un clon por suscriptor | 2 | 2 | 99 | No |
| Un clon, congelación recursiva del DTO | 2 | 2 | 2 | Sí, `TypeError` |

<iframe src="/assets/interactive/javascript-snapshots/explorer.html" title="Comparación de aislamiento entre suscriptores" loading="lazy" width="100%" height="350" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/javascript-snapshots/explorer.html). Muestra resultados guardados de la prueba, no ejecuta el modelo en el navegador.

Clonar por suscriptor aísla a unos de otros en este caso, pero cada uno todavía puede modificar su propia copia y cualquier historial que guarde por referencia. Congelar el grafo compartido evita esa mutación para este dominio restringido; recorrer y congelar objetos tiene coste, como también lo tiene clonar por cada suscriptor. No hemos medido ninguno de esos costes.

## Congelación recursiva bajo un contrato limitado

Archivo: `examples/javascript-snapshots/snapshot.mjs`.

```js
function freezeDto(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freezeDto(child, seen);
  return Object.freeze(value);
}
```

El conjunto de objetos visitados impide recorrer indefinidamente el ciclo del experimento. La función es intencionalmente limitada: está pensada para objetos literales y arrays con propiedades de datos ordinarias y valores primitivos, no es una biblioteca de inmutabilidad genérica. Por ejemplo, congelar un `Map` no impide modificar sus entradas con `set`; hay objetos con estado interno, getters, propiedades no enumerables y tipos que necesitan otras reglas. `structuredClone` tampoco admite funciones y no preserva todos los descriptores ni prototipos. Consulta sus [tipos y límites](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm) antes de definir el formato de tus mensajes.

Si el contrato admite datos heterogéneos, una opción es validar y convertir a un DTO bien definido antes de entregar la instantánea. Otra es dar copias separadas y documentar que cada consumidor es dueño de la suya. Para árboles grandes o actualizaciones frecuentes, considera estructuras inmutables con compartición estructural y mide con tu carga. No expongas información sensible solo porque el objeto esté congelado: la inmutabilidad no restringe la lectura.

## Reproducir y extender

Con Node.js 22, desde la raíz del blog:

```bash
node examples/javascript-snapshots/run.mjs
node --test examples/javascript-snapshots/snapshot.test.mjs
```

Las tres pruebas comprueban estado original, segundo lector e historial, además de alias y ciclo del clon. El simulador llama a los consumidores en orden fijo y captura el error para observar el segundo resultado: no modela un sistema concurrente ni demuestra qué sucede si una excepción interrumpe el despacho de notificaciones.

**Ejercicio:** añade una propiedad anidada con un array de objetos a los datos del caso y verifica que el segundo suscriptor y el historial siguen viendo el valor inicial cuando se usa la congelación recursiva. El test debe fallar si solo se congela la raíz. Después prueba un `Map` por separado y explica por qué hace falta un contrato diferente; no lo añadas silenciosamente como tipo compatible con `freezeDto`.

Para seguir estudiando cuándo una referencia prolonga la vida de un objeto, continúa con [closures y retención](/posts/javascript-closures-memoria-retencion).

## Referencias

Consultadas el 21 de diciembre de 2026: [ECMAScript: `Object.freeze`](https://tc39.es/ecma262/#sec-object.freeze), [HTML: serialización estructurada](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal) y [MDN: límites de structured clone](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm).
