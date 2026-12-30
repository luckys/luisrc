---
id: "PS10-RECONCILIATION"
title: "PaySafe: reconciliar un pago cuando falta una respuesta concluyente"
published: "2026-12-23T13:00:00Z"
locale: "es"
translationKey: "paysafe-reconcile-uncertain-payments"
slug: "paysafe-reconciliacion-pagos-inciertos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS07-PARTIAL-FAILURES", "PS08-WEBHOOKS", "PS09-OUTBOX"]
description: "Detecta pagos inciertos, contrasta evidencia de un proveedor ficticio y evita sobrescribir cambios concurrentes durante la reconciliación."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["pagos", "reconciliacion", "resiliencia", "postgresql", "sistemas distribuidos"]
---

Un cliente vio un timeout, el webhook nunca llegó y el pago lleva horas en estado incierto. Reenviar la orden podría crear otro efecto; marcarlo como fallido solo porque pasó tiempo podría ocultar uno que sí ocurrió.

La reconciliación busca evidencia adicional para resolver la discrepancia o mantenerla visible hasta que alguien pueda investigarla. En este artículo construimos un scanner didáctico que consulta un proveedor ficticio y conserva un historial local. No conecta con un PSP real ni hace conciliación financiera.

## Reintentar, reconciliar y compensar son decisiones distintas

Un **reintento** vuelve a ejecutar una operación bajo un contrato que permita hacerlo de forma segura. **Reconciliar** compara lo que sabemos localmente con otra fuente para averiguar qué sucedió. **Compensar** realiza una nueva acción de negocio para contrarrestar otra anterior, cuando el dominio y los permisos lo permiten. Consultar si una operación existe no es lo mismo que volver a solicitar un cargo ni que devolverlo.

Un timeout, un registro caducado o un webhook ausente no demuestran un rechazo. La operación puede haber terminado al otro lado; el [artículo de AWS sobre idempotencia y estados en curso](https://builder.aws.com/content/3M23lhQi19RjnYrqhblCeLYPmuJ/designing-reliable-payment-apis-with-aws-lambda-and-idempotency) insiste en que una expiración no debe convertirse automáticamente en fallo de pago.

![Una operación incierta se consulta y solo se confirma con evidencia suficiente; los casos ambiguos pasan a revisión](/assets/visuals/paysafe/ps10-reconciliacion.svg)

## Elegir una fuente de evidencia

Una consulta autenticada al proveedor puede aportar su identificador de operación y estado; un webhook verificado aporta una notificación; registros y reportes pueden ayudar a reconstruir la secuencia. Cada fuente tiene límites: una consulta puede estar temporalmente desactualizada, un webhook puede llegar tarde y un log local puede reflejar solo que se intentó enviar una petición.

La regla de confirmación debe relacionarse con el contrato del proveedor y con cuenta, entorno, operación, importe y moneda. En el laboratorio la consulta del proveedor ficticio por una clave conocida devuelve un ID sintético. Tratamos ese resultado como evidencia suficiente **solo para ese protocolo de juguete**. Si ya hay una referencia externa conocida y la nueva difiere, el scanner marca revisión manual; no decide cuál es correcta.

Una conciliación financiera completa puede necesitar reportes de liquidación, comisiones, devoluciones y disputas. Por ejemplo, [Stripe describe reportes de balance](https://support.stripe.com/questions/exporting-a-report-of-all-transactions) para conciliación. La existencia de esos reportes no significa que el scanner de este artículo los procese.

## Seleccionar sin convertir una demora en un resultado

El [scanner del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/apps/worker/src/reconcile-payments.ts) selecciona hasta un límite de pagos `requires_reconciliation` cuya próxima comprobación ha vencido y que no estén en revisión manual. Consulta uno a uno al proveedor ficticio, sin mantener un bloqueo de base de datos durante la llamada.

Si obtiene éxito y la referencia es compatible, actualiza el estado. Si obtiene ausencia, indisponibilidad o una respuesta desconocida, conserva el estado incierto y programa otra consulta. Tras tres observaciones desconocidas lo marca para revisión manual; una referencia contradictoria se escala inmediatamente. Tres intentos y las esperas son valores del ejercicio, no umbrales universales.

La siguiente comprobación usa esperas exponenciales acotadas calculadas a partir del instante suministrado a la función. El scanner procesa el lote secuencialmente y limita su tamaño, pero **no implementa rate limiting global ni jitter**. Tampoco hay planificador: las pruebas lo llaman explícitamente. Las esperas y políticas reales deben respetar las cuotas, plazos y criterios de escalado del proveedor.

## Una consulta lenta no debe sobrescribir un webhook

Entre leer un candidato y recibir la respuesta del proveedor, otro proceso puede confirmar el resultado. Para evitar sobrescribir ese cambio, el scanner recuerda la versión leída y actualiza con una condición equivalente a:

```sql
UPDATE reconciliation_payments
SET status = $1, version = version + 1
WHERE id = $2
  AND version = $3
  AND status = 'requires_reconciliation';
```

La sentencia completa también actualiza intentos, próxima consulta y referencia cuando corresponde. Si ninguna fila coincide, el resultado se registra como `stale` y se conserva el estado más reciente. Esto requiere que **todos los caminos de escritura relevantes incrementen la versión**; la condición no protege contra un escritor que ignore ese protocolo.

La selección no reclama filas antes de consultar: dos scanners pueden consultar simultáneamente al proveedor. Una prueba coordina ese caso y observa dos consultas, una actualización y una observación `stale`. La versión protege el estado local en ese intercalado, pero no evita la carga duplicada. Leases, límites compartidos y mecanismos para descartar trabajadores antiguos necesitarían otro diseño y otras pruebas.

## Evidencia, historial y límites del experimento

Cada observación se añade a una tabla de auditoría junto al ID local, instante, resultado y referencia externa observada. La actualización del pago y esa anotación se confirman juntas. Es un historial mínimo: no incluye actor humano, cuenta, importe ni todos los datos necesarios para una investigación real.

| Escenario de prueba | Decisión observada |
| --- | --- |
| Respuesta ficticia perdida tras crear el efecto; consulta disponible | Se confirma el ID y el estado pasa a `succeeded` |
| Consulta inaccesible o sin resultado | Se conserva `requires_reconciliation` y se reprograma |
| Tres consultas sin evidencia | Se activa revisión manual, sin inventar un resultado |
| Referencia externa contradice la conocida | Se activa revisión manual y se conserva la referencia previa |
| Otro proceso cambia el estado durante la consulta | Se registra `stale`; no se sobrescribe el estado terminal |
| Dos scans de la misma versión | Dos consultas; una actualización gana y la otra queda `stale` |

La primera prueba no envía un webhook: representa un caso en el que solo llega la evidencia de la consulta. No integra la inbox de PS08, la outbox de PS09 ni un proceso de revisión humana. Tampoco se simula la caída real de un proceso o disco. La [matriz de fallos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/docs/failure-matrix.md) identifica esos límites.

## Conectar la reconciliación con la inbox y la outbox

Una [prueba integrada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/reconciliation-outbox-flow.test.ts) parte de un pago ficticio ya incierto y una respuesta perdida del proveedor local. El scanner recupera el identificador, confirma el estado y escribe un evento de salida en la misma transacción que la auditoría. Cuando llega después un webhook de éxito correlacionado, se acepta sin cambiar de nuevo el estado ni crear otro evento. El relay y el consumidor aplican un efecto local ficticio.

Otra prueba hace fallar la inserción de la outbox: se revierten la confirmación y la auditoría. La selección también filtra por proveedor para no enviar una clave al adaptador equivocado. Esa prueba comienza con un pago ya incierto; otra prueba conecta también la creación idempotente de PS06. El broker y el proveedor siguen siendo simuladores volátiles. No comprueba importe, moneda o cuenta reales.

El [recorrido desde creación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/create-to-reconcile-flow.test.ts) prueba cien peticiones equivalentes, un envío al proveedor ficticio y la recuperación posterior. Si el proceso se interrumpe tras enviar y antes de registrar la incertidumbre, un recuperador explícito selecciona pagos antiguos en `processing`, los mueve a `requires_reconciliation` y registra la acción sin reenviar la operación. Una respuesta tardía del trabajador anterior queda bloqueada por la versión. El plazo depende del reloj suministrado y el recuperador no se ejecuta automáticamente: un despliegue real necesitaría planificación, supervisión y políticas para relojes desajustados.

## Qué necesita una operación real

Un panel operativo debería permitir localizar operaciones inciertas, ver su edad, correlacionar fuentes y distinguir fallos de proveedor de discrepancias de negocio. Métricas candidatas incluyen pagos inciertos por antigüedad, tiempo hasta reconciliar y consultas fallidas. El laboratorio no emite esas métricas ni propone un SLO medido: habría que definir población, ventana, objetivos y alertas a partir de datos y necesidades reales.

El [runbook didáctico](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/docs/runbook.md) propone consultar la evidencia y escalar ambigüedades. Una acción manual real requiere autorización, trazabilidad y una política explícita; no debe crear otro cargo ni forzar un estado solo para vaciar una cola. El ejemplo no implementa esa interfaz.

## Ejecutar y revisar el experimento

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con dependencias e imagen PostgreSQL indicadas en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-integration.sh ps10
```

Las siete pruebas cubren recuperación por consulta, indisponibilidad, escalado, discrepancia, cambio concurrente, scanners duplicados y selección por plazo y lote. La ruta PS01–PS10 deja ejemplos de cada frontera y un recorrido de prueba que conecta creación, proveedor, reconciliación, inbox y outbox, pero todavía no constituye una plataforma integrada ni un estudio de caso completo: las piezas deben conectarse y validarse juntas antes de atribuirles garantías de extremo a extremo.
