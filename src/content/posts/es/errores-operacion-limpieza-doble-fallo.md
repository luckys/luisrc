---
id: P019-CLEANUP-FAILURES
title: 'Cuando fallan la operación y la limpieza: cómo conservar los dos errores'
published: 2026-12-07T22:00:00Z
locale: es
translationKey: operation-cleanup-double-failure
slug: errores-operacion-limpieza-doble-fallo
draft: true
status: draft
level: intermedio
prerequisites: [P019-ERROR-BOUNDARIES]
description: 'Decide qué propagar cuando una operación falla y la liberación del recurso también, sin perder el contexto de ninguno de los dos fallos.'
author: 'Luis Ramírez Calle'
series: 'Diseño y tratamiento de errores'
tags: [errores, recursos, arquitectura, javascript]
---

Una operación falla al escribir en una base de datos. El código intenta liberar el recurso y esa limpieza también falla. Si solo vemos el segundo error, podemos pasar mucho tiempo investigando el cierre sin saber qué ocurrió con la operación original.

La situación inversa también importa: ocultar el fallo de limpieza conserva el primer error, pero puede esconder que una conexión, una transacción o un archivo quedaron en un estado incierto. Necesitamos una política que preserve ambas señales y deje claro qué conoce el consumidor.

## Cuatro desenlaces, no solo éxito o error

Cuando una operación tiene una fase de limpieza, hay cuatro combinaciones:

| Operación | Limpieza | Decisión del ejemplo |
| --- | --- | --- |
| Termina | Termina | Devolver el resultado |
| Falla | Termina | Propagar el fallo de la operación |
| Termina | Falla | Propagar el fallo de limpieza |
| Falla | Falla | Propagar ambos fallos juntos |

Esta tabla es una decisión de contrato para el ejemplo. Otro sistema puede necesitar priorizar un error, marcar un recurso como inutilizable o devolver un resultado parcial. Lo que no debería hacer es perder información accidentalmente por el orden en que se ejecuta la limpieza.

```text
operación ── éxito ──┐
     │               ├── limpieza ──> valor, un error o ambos errores
     └── fallo ──────┘
```

## El error de limpieza puede ocultar el anterior

En JavaScript, considera este flujo:

```js
async function example(work, cleanup) {
  try {
    return await work();
  } finally {
    await cleanup();
  }
}
```

`finally` es una forma útil de solicitar la limpieza tanto si `work()` termina como si falla. Sin embargo, si `work()` rechaza y después `cleanup()` también rechaza, el rechazo que sale de `example` es el de limpieza. El primer fallo no se incluye automáticamente en él. Un `return` dentro de `finally` también puede sustituir el resultado o el fallo anterior; la [referencia de `try...finally`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/try...catch#the_finally_block) detalla ese flujo.

El comportamiento concreto depende del lenguaje y sus herramientas. Por ejemplo, Python puede conservar una excepción anterior como contexto al lanzar otra durante su tratamiento. No conviene trasladar sin comprobar las reglas de un runtime a otro.

## Una política explícita para conservar ambos fallos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/error-boundaries/cleanup.mjs) implementa la tabla anterior con dos funciones inyectadas:

```js
export async function withCleanup(work, cleanup) {
  let failed = false;
  let failure;
  let result;

  try {
    result = await work();
  } catch (error) {
    failed = true;
    failure = error;
  }

  try {
    await cleanup();
  } catch (cleanupError) {
    if (failed) {
      throw new AggregateError(
        [failure, cleanupError],
        'Operación y limpieza fallaron',
      );
    }
    throw cleanupError;
  }

  if (failed) throw failure;
  return result;
}
```

La variable `failed` registra si la operación rechazó, independientemente del valor rechazado. JavaScript permite lanzar incluso `undefined`; comprobar simplemente `if (failure)` confundiría ese caso con una operación exitosa. Si ambos pasos fallan, el array de `AggregateError.errors` conserva primero el valor de la operación y después el de limpieza. Ese orden forma parte de **este ejemplo**, no de una convención universal.

`AggregateError` agrupa los dos fallos observados. Una `cause` suele servir para añadir contexto a un único fallo subyacente; aquí ocurrieron dos fallos y queremos conservar ambos. La [documentación de `AggregateError.errors`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/AggregateError/errors) describe la colección.

## Preservar el error no garantiza que el recurso esté limpio

El helper invoca `cleanup` una vez después de que `work` termine o rechace. Si `work` nunca se resuelve, no llega a esa llamada. Si el proceso termina de forma abrupta, tampoco hay una garantía general de que se ejecute. Los timeouts, la cancelación cooperativa y la recuperación tras reinicio son decisiones adicionales.

Si falla un rollback, no debemos concluir que la transacción se haya revertido. Si falla el cierre de un recurso, tampoco debemos asumir que es seguro reutilizarlo. Según la dependencia, puede ser necesario descartarlo, consultar su estado o dejar constancia para una reconciliación posterior. El [artículo sobre reintentos de transacciones](/posts/reintentos-transacciones-serializables-postgresql) muestra una frontera concreta en PostgreSQL.

Los errores agrupados también pueden contener mensajes, consultas o datos sensibles. Conservarlos para diagnóstico no significa enviarlos al cliente o registrarlos íntegros sin una política de acceso. La [entrega anterior](/posts/errores-dominio-fallos-tecnicos-causas) distingue la causa interna de la respuesta pública.

## Comprobar el contrato

Desde la raíz del repositorio de ejemplos, con Node.js 20 o posterior:

```bash
node --test packages/error-boundaries/cleanup.test.mjs
```

Las pruebas cubren las cuatro combinaciones de operación y limpieza y un rechazo con `undefined`. Comprueban además que, si fallan ambas fases, los dos valores originales se conservan en el orden elegido. Usan funciones simuladas: no abren una conexión real ni prueban rollback, cancelación o recuperación de recursos de una biblioteca concreta.

La serie continúa con [resultados parciales y recuperación de lotes](/posts/errores-lotes-resultados-parciales-reintentos).
