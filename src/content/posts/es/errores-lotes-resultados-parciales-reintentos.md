---
id: P019-BATCH-OUTCOMES
title: 'Un lote terminó a medias: qué reintentar cuando no conoces todos los resultados'
published: 2026-12-07T23:00:00Z
locale: es
translationKey: batch-partial-outcomes-safe-retry
slug: errores-lotes-resultados-parciales-reintentos
draft: true
status: draft
level: avanzado
prerequisites: [P019-ERROR-BOUNDARIES]
description: 'Separa éxitos, rechazos, trabajo no intentado y resultados inciertos antes de decidir cómo recuperar un lote.'
author: 'Luis Ramírez Calle'
series: 'Diseño y tratamiento de errores'
tags: [errores, lotes, reintentos, idempotencia]
---

Un proceso envía cinco operaciones y recibe una respuesta incompleta. Dos podrían haber terminado, otra fue rechazada y de las restantes no sabemos si el servidor llegó a aplicarlas. Repetir el lote entero puede duplicar efectos; descartarlo puede dejar trabajo sin hacer.

La primera decisión no es cuánto esperar antes de reintentar. Es **qué sabemos de cada elemento** y de dónde viene esa información. Un timeout de la petición completa no demuestra que todos sus elementos hayan fallado.

## Un lote puede contener resultados diferentes

Supongamos que una fuente fiable devuelve un estado por identificador estable:

| Estado | Qué afirma el contrato | Siguiente decisión |
| --- | --- | --- |
| `succeeded` | El efecto se confirmó | Conservar el éxito; no repetirlo por el fallo de otro elemento |
| `rejected` | La operación fue rechazada por una condición conocida | Corregir o comunicar el rechazo según el caso |
| `retryable_no_effect` | Se sabe que no hubo efecto y se considera candidato a reintento | Evaluar presupuesto, plazo y política antes de intentarlo otra vez |
| `not_attempted` | No se intentó ejecutar ese elemento | Puede planificarse de nuevo si sigue siendo válido |
| `unknown` | No hay confirmación suficiente sobre el efecto | Consultar o reconciliar antes de repetir una operación que pueda duplicarse |

Estos nombres son el contrato de nuestro ejemplo, no estados universales. En particular, un error de red no debe etiquetarse como `retryable_no_effect` solo porque parezca temporal. Para usar esa etiqueta necesitamos evidencia de que no hubo efecto; si no la hay, el estado es incierto.

```text
lote → resultados por ID → éxito confirmado ──→ conservar
                        ├→ rechazo ────────────→ corregir o comunicar
                        ├→ sin efecto / no intentado → evaluar nuevo intento
                        └→ incierto ───────────→ consultar / reconciliar
```

Un identificador por elemento permite relacionar la respuesta con la solicitud. Una **idempotency key** tiene además un contrato sobre la identidad de la operación y cómo se deduplican sus efectos. Tener un ID en una lista no demuestra por sí solo que un proveedor vaya a impedir duplicados.

## No planificar sobre una respuesta incompleta

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/error-boundaries/batch.mjs) recibe los identificadores esperados y resultados ya clasificados. Antes de devolver un plan exige exactamente un resultado conocido para cada identificador:

```js
const destinations = {
  succeeded: 'completed',
  rejected: 'rejected',
  retryable_no_effect: 'retry',
  not_attempted: 'retry',
  unknown: 'reconcile',
};

// La clasificación debe proceder de una fuente fiable.
export function planBatch(expectedIds, outcomes) {
  const expected = new Set();
  for (const id of expectedIds) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new Error('identificador inválido');
    }
    if (expected.has(id)) throw new Error('identificador duplicado');
    expected.add(id);
  }
  const seen = new Set();
  const result = { completed: [], rejected: [], retry: [], reconcile: [] };
  for (const outcome of outcomes) {
    if (!expected.has(outcome.id)) throw new Error('identificador inesperado');
    if (seen.has(outcome.id)) throw new Error('identificador duplicado');
    if (!Object.hasOwn(destinations, outcome.status)) {
      throw new Error('estado desconocido');
    }
    seen.add(outcome.id);
    result[destinations[outcome.status]].push(outcome.id);
  }
  if (seen.size !== expected.size) throw new Error('respuesta incompleta');
  return result;
}
```

Si falta un resultado, el planificador **rechaza la respuesta**: no interpreta la ausencia como fallo sin efecto. Una capa que conozca el contrato de la fuente podría construir explícitamente `unknown` para cada elemento no confirmado y llevarlo a reconciliación. También podría detener el lote y solicitar una consulta posterior. Lo esencial es no rellenar los huecos con una suposición optimista.

Si el servidor confirma una respuesta con todos los resultados, pero el cliente pierde esa respuesta antes de leerla, el problema reaparece del lado del cliente. Necesitará consultar un registro durable o usar un mecanismo de idempotencia que la otra parte implemente. Una lista guardada únicamente en memoria no sobrevive al reinicio ni demuestra qué ocurrió en el servicio remoto.

## Un candidato a reintento no es una orden de reintentar

La lista `retry` del ejemplo es una clasificación, no ejecuta nada. Antes de usarla hay que comprobar si la operación sigue autorizada y vigente, limitar el número de intentos y el tiempo total, y respetar los límites del proveedor. Una condición permanente o una entrada que necesita corrección no mejora por volver a enviarla sin cambios.

El orden también puede ser una invariante. Si los elementos representan pasos consecutivos sobre un mismo recurso, continuar después del primer fallo podría aplicar cambios fuera de secuencia. El planificador no conoce esas dependencias: una política de ejecución debe conservarlas. En otros lotes, cuyos elementos son independientes, puede ser razonable continuar con los demás.

HTTP distingue métodos con semántica idempotente y advierte que no debe reintentarse automáticamente una petición no idempotente sin saber que es segura o que el efecto no se aplicó. La [sección de métodos idempotentes de RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) describe ese límite. La semántica concreta del servicio y de sus efectos sigue importando.

## Qué comprueba el ejemplo

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/error-boundaries), con Node.js 20 o posterior:

```bash
node --test packages/error-boundaries/batch.test.mjs
```

Las pruebas comprueban la clasificación de cinco estados y rechazan identificadores vacíos, duplicados, ajenos, estados desconocidos y una respuesta incompleta. El código no llama a un proveedor, no persiste el plan ni reintenta operaciones. Tampoco garantiza que el estado declarado por la fuente sea verdadero: esa confianza y la reconciliación deben diseñarse en la integración real.

Para un ejemplo específico de una cola administrada, la entrega sobre [visibilidad y resultados parciales en SQS](/posts/aws-sqs-visibilidad-reintentos-batches) explica sus reglas concretas. El mecanismo de esa plataforma no debe asumirse automáticamente para otros sistemas de lotes.
