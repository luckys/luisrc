---
id: DIST-IDEMPOTENCY-RECONCILIATION
title: 'Idempotencia y resultado incierto: reconciliar antes de repetir un pago'
published: 2026-10-17T03:01:30Z
locale: es
translationKey: distributed-idempotency-uncertain-reconciliation
slug: idempotencia-reconciliacion-resultado-incierto
draft: true
status: draft
level: avanzado
prerequisites: [DIST-IDEMPOTENCY, DIST-FAILURES]
description: 'Provoca una caída después de un efecto ficticio y recupera su resultado consultando una referencia estable, sin afirmar garantías de un proveedor real.'
author: 'Luis Ramírez Calle'
series: 'Sistemas distribuidos ante fallos reales'
tags: ['idempotencia', 'sistemas-distribuidos', 'reconciliacion', 'postgresql', 'testing']
---

La API envía una solicitud al proveedor. El proveedor la procesa, pero antes de que la API guarde el resultado, el proceso termina. Para el cliente no hay una respuesta; para la base local, la operación sigue pendiente. Repetir el pago con otra identidad podría crear un segundo efecto.

En [idempotencia y claves](/posts/idempotencia-api-claves-efectos) vimos cómo coordinar solicitudes concurrentes. Ahora provocaremos esta caída y estudiaremos una posibilidad de recuperación: consultar al proveedor usando una referencia estable antes de decidir qué hacer.

## Un estado pendiente no dice qué pasó fuera

Una fila `pending` puede significar que la llamada todavía no comenzó, que está en curso o que el proveedor ya actuó y la respuesta se perdió. El mismo estado local representa varias situaciones externas.

<img src="/assets/visuals/reliable-services/reconciliar-respuesta-perdida.svg" alt="Una API guarda una clave pendiente, el proveedor ficticio registra un efecto y la API cae. La reconciliación consulta la clave antes de completar el estado local." width="1080" height="300" loading="lazy" style="width:100%;height:auto" />

El tiempo de espera por sí solo no distingue esos casos. Un proceso que encuentre una operación antigua necesita un contrato de recuperación: qué identidad buscar, qué resultados son concluyentes y qué hacer cuando la búsqueda tampoco responde.

## Un proveedor ficticio que permite buscar por clave

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/idempotency-persistent) conserva la clave de idempotencia en PostgreSQL y la envía al proveedor ficticio. El proveedor del test registra un efecto en memoria y permite consultarlo con esa misma clave.

La prueba fuerza `SIGKILL` a la API **después de recibir la respuesta del proveedor y antes de guardar el resultado local**. La respuesta de la API al cliente no llega. En ese momento observa:

| Componente | Estado del experimento |
| --- | --- |
| Proveedor ficticio | Un efecto registrado bajo la clave. |
| PostgreSQL | Una fila `pending`, sin resultado guardado. |
| Cliente | La conexión termina sin una respuesta de éxito. |

El punto de fallo es deliberado; no representa todas las formas de perder una respuesta. El servidor ficticio vive en el proceso de prueba y no se reinicia durante el escenario.

## Consulta y actualiza sin volver a ejecutar

La función de reconciliación del ejercicio busca la operación por clave. Si encuentra una referencia válida, intenta completar la fila que sigue pendiente:

```js
const response = await fetch(lookupUrl, {
  headers: { 'idempotency-key': key },
  signal: AbortSignal.timeout(5000),
})

if (!response.ok) return 'uncertain'
const result = await response.json()
if (!result || typeof result.reference !== 'string' || !result.reference) {
  throw new Error('invalid lookup response')
}

const updated = await db.query(
  `UPDATE idem_lab.requests SET state='completed', result=$2
   WHERE key=$1 AND state='pending' RETURNING key`,
  [key, result],
)
return updated.rowCount === 1 ? 'reconciled' : 'changed_concurrently'
```

El `UPDATE` condicional evita que esta función sobrescriba una fila que ya dejó de estar pendiente. En el experimento, después de reconciliar reiniciamos la API y repetimos la solicitud original: devuelve la referencia guardada y el proveedor sigue habiendo recibido una sola llamada de creación.

Si la búsqueda devuelve `404` u otra respuesta no satisfactoria, el ejemplo devuelve `uncertain` y conserva la fila pendiente. No trata la ausencia como autorización automática para crear otro efecto. Una integración real debe conocer si la búsqueda es consistente, cuánto tiempo conserva resultados y qué significa cada respuesta del proveedor.

## Dos reconciliadores sobre la misma fila

La prueba adicional inicia dos llamadas concurrentes a `reconcilePending` con **dos conexiones PostgreSQL**. Una barrera en el proveedor ficticio asegura que ambas hayan leído el estado `pending` y hayan iniciado la búsqueda antes de permitir que continúen. Al liberarlas, una actualización condicional completa la fila y devuelve `reconciled`; la otra encuentra que ya no está pendiente y devuelve `changed_concurrently`.

La prueba observa una fila completada con la referencia esperada y **dos consultas** al proveedor ficticio. Evitar la segunda actualización local no evita hacer la búsqueda dos veces. Tampoco hemos ejecutado dos procesos separados ni probado respuestas contradictorias, caducidad de resultados o un proveedor real. Una coordinación más amplia puede necesitar límites de concurrencia, leases y una política para recuperar trabajo abandonado, según el contrato y el coste de la consulta externa.

## Ejecuta la prueba

Con Linux, Docker Compose, Node.js y pnpm:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/idempotency-persistent
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
./run.sh
```

El script crea un PostgreSQL aislado y elimina los recursos propios al terminar. Necesita acceso del host a la red bridge de Docker; en Docker Desktop puede requerir adaptación. Usa exclusivamente datos y credenciales ficticios.

La segunda prueba comprueba la terminación por `SIGKILL`, la fila pendiente, la consulta, la actualización y el replay. También verifica que una clave que el proveedor no encuentra siga pendiente. La primera prueba mantiene el caso de 100 solicitudes distribuidas entre dos procesos; la tercera verifica las dos llamadas concurrentes al reconciliador.

## Qué falta antes de llevar la idea a producción

El proveedor del test es un fixture en memoria con una búsqueda diseñada para este ejemplo. No hemos demostrado que un proveedor real permita consultar por esa clave ni que sus respuestas tengan la misma semántica. El reconciliador del ejercicio tampoco compara importe y moneda, autentica la respuesta o ejecuta una revisión humana.

Faltan, entre otras decisiones, límites de tiempo, retención, permisos, ejecución periódica, coordinación de reconciliadores en procesos separados y recuperación si falla PostgreSQL o el propio proveedor. Si no existe una búsqueda concluyente, puede ser necesario mantener la operación incierta y escalarla a revisión.

Algunos proveedores ofrecen **idempotency keys** para reintentar bajo su propio contrato; sus ventanas y reglas de reproducción deben revisarse para la API y versión utilizadas. No basta con asumir que una clave local protege para siempre un efecto externo. [Stripe: solicitudes idempotentes](https://docs.stripe.com/api/idempotent_requests).

Una prueba local de recuperación aporta evidencia para este intercalado. No demuestra **exactly once** global ni sustituye las pruebas de integración y los procedimientos de conciliación con el proveedor concreto. Más adelante, [reconciliación de operaciones inciertas](/posts/reconciliacion-operaciones-inciertas) profundiza en el scanner, la evidencia y la revisión manual.

## Referencias

- [Stripe: solicitudes idempotentes](https://docs.stripe.com/api/idempotent_requests).
- [Stripe: tratamiento de errores de red y reintentos](https://docs.stripe.com/error-low-level).
- [PostgreSQL 17: UPDATE](https://www.postgresql.org/docs/17/sql-update.html).
