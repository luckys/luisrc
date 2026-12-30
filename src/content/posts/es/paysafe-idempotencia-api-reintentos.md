---
id: "PS06-IDEMPOTENCY"
title: "PaySafe: una petición de pago repetida, una sola operación local"
published: "2026-12-19T13:00:00Z"
locale: "es"
translationKey: "paysafe-api-idempotency-retries"
slug: "paysafe-idempotencia-api-reintentos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS04-RACES", "PS05-DOMAIN"]
description: "Diseña y prueba un contrato de idempotencia para peticiones repetidas, con unicidad, transacciones y límites frente a efectos externos."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["idempotencia", "pagos", "postgresql", "apis", "concurrencia"]
---

El cliente envía una petición de pago, el servidor confirma la operación y la respuesta se pierde en la red. Desde el cliente no se puede distinguir ese caso de otro en el que el servidor nunca llegó a procesarla. ¿Qué debe suceder si vuelve a enviar la petición?

Una clave de idempotencia permite asociar varios envíos a una misma intención, pero solo si el servidor define su ámbito, comprueba los datos y conserva el resultado. En este laboratorio construiremos esa garantía para un **efecto ficticio dentro de PostgreSQL**. No cobraremos dinero ni simularemos que la misma transacción incluye un proveedor externo.

## Idempotencia matemática, HTTP y negocio

En matemáticas, una operación es idempotente si aplicarla dos veces produce el mismo resultado que aplicarla una vez: `f(f(x)) = f(x)`. Esa idea ayuda, pero una API también tiene que decidir qué observan el cliente, la base de datos y otros sistemas.

En HTTP, la [sección 9.2.2 de RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) define la idempotencia de un método en términos del efecto pretendido de varias peticiones idénticas. No exige que todas las respuestas sean idénticas ni impide efectos auxiliares como registrar cada petición. `POST` no es idempotente por definición; una API concreta puede ofrecer un contrato de repetición para una operación POST.

En negocio, «un único cobro» abarca algo más que una fila: importa si el proveedor ejecutó la operación, si la respuesta se perdió y durante cuánto tiempo reconoce la clave. Una API puede devolver la misma respuesta local sin demostrar por sí sola que un PSP haya producido un único efecto.

## El contrato decide cuándo dos peticiones son la misma

El [contrato del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/docs/idempotency-contract.md) fija estas decisiones antes de implementar:

| Elemento | Decisión del ejercicio |
| --- | --- |
| Ámbito | Tenant didáctico, clave y operación de creación ficticia |
| Equivalencia | Igual pedido, importe decimal canónico y moneda validada |
| Primera petición | Guarda operación, efecto simulado y respuesta en una transacción |
| Misma clave y datos | Devuelve la respuesta guardada con el mismo identificador |
| Misma clave, datos distintos | Responde `409` sin crear otro efecto |
| Retención | Solo mientras exista la base desechable; no hay expiración automática |
| Errores de validación o excepción | No se guardan como respuesta idempotente |

La clave no debe confundirse con el ID del pedido, del pago o del evento externo. El ámbito evita que dos clientes distintos compartan accidentalmente el mismo registro. En un producto real, el tenant debe obtenerse de una identidad autenticada; nuestro adaptador acepta una cabecera de demostración y **no implementa autenticación**.

La equivalencia compara campos validados, no el JSON en bruto: cambiar el orden de sus claves no cambia la intención. Si una API usa un *fingerprint*, necesita una representación canónica, versión del contrato y reglas claras para campos ausentes, valores por defecto y datos sensibles. Un resumen de bytes sin esas decisiones puede clasificar mal peticiones equivalentes o distintas.

## Una transacción protege el efecto local

![Dos peticiones con la misma clave convergen en un registro y un efecto local ficticio](/assets/visuals/paysafe/ps06-idempotencia.svg)

El caso de uso intenta insertar un registro con clave primaria `(tenant, key)`. Si lo consigue, crea una fila que representa un efecto ficticio, guarda una respuesta con el ID de operación y confirma. Si otra transacción ya reclamó la clave, `ON CONFLICT DO NOTHING` espera cuando corresponde; después de resolverse el conflicto, una nueva consulta en `READ COMMITTED` comprueba la petición y lee la respuesta confirmada.

```text
BEGIN
  reclamar (tenant, key) con INSERT ... ON CONFLICT DO NOTHING
  si se creó: insertar efecto sintético + guardar respuesta
  si ya existe: comparar datos + recuperar respuesta o indicar conflicto
COMMIT
```

La clave primaria es el árbitro entre peticiones concurrentes, y la transacción agrupa las escrituras locales. Las operaciones que compiten pueden esperar; el ejemplo no ofrece un estado «en curso» visible, un tiempo máximo de espera propio ni un servidor listo para producción. La [documentación de PostgreSQL sobre `INSERT`](https://www.postgresql.org/docs/18/sql-insert.html) explica las opciones de conflicto.

Hay un detalle de aislamiento: en `READ COMMITTED` la consulta posterior usa una nueva instantánea. Cambiar el nivel de aislamiento o dividir las escrituras en transacciones distintas exige revisar de nuevo la corrección. La tabla permite una respuesta temporalmente nula dentro de la transacción; la garantía de no confirmar un registro incompleto depende del camino de escritura mostrado, no de una restricción que proteja escrituras arbitrarias desde fuera.

## Qué ocurrió al repetir 100 veces

Cinco pruebas de integración usan PostgreSQL 18.4 desechable. En una de ellas, 100 tareas envían el mismo tenant, clave y datos al mismo tiempo lógico, con un pool de hasta 12 conexiones. En la ejecución observada:

- Una tarea creó la operación y 99 recuperaron la respuesta.
- Los 100 resultados llevaban el mismo ID de operación.
- La base contenía un registro de idempotencia y **una fila de efecto local ficticio**.
- Reutilizar la clave con otro importe produjo conflicto sin añadir efecto.

Otra prueba inyecta una excepción después de crear las filas y antes de `COMMIT`: al hacer rollback quedan cero registros y el siguiente intento puede crear la operación. También se simula la pérdida de respuesta **descartando el resultado de una llamada ya confirmada** y repitiendo después. No se mata el proceso ni se corta realmente la red; esas pruebas no cubren todos los modos de fallo ni son una medida de rendimiento.

## Un recorrido integrado con el proveedor ficticio

Una [prueba de integración](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/create-to-reconcile-flow.test.ts) conecta la creación con los ejemplos posteriores. Cien peticiones idénticas obtienen el mismo ID y un único pago local. Diez intentos concurrentes de iniciar el proveedor reclaman ese pago una sola vez; la prueba observa una llamada y un efecto en el proveedor ficticio. Tras perder la respuesta, el scanner consulta la operación y la confirma con un evento en outbox. Un webhook tardío y una publicación duplicada no producen un segundo efecto local en el consumidor.

La prueba no inicia un servidor HTTP público ni valida un PSP real. El iniciador guarda primero `processing`, realiza una llamada ficticia y deja el resultado para reconciliación incluso si recibe una respuesta síncrona. Si falla después del envío y antes de marcar `requires_reconciliation`, el pago queda inicialmente en `processing`. Un recuperador explícito puede moverlo a reconciliación tras un plazo, sin reenviar la operación; la versión impide que el trabajador anterior sobrescriba el resultado. El experimento depende de que alguien ejecute ese recuperador y no demuestra recuperación de procesos o infraestructura real.

## El límite aparece al salir de la base de datos

Supongamos que en lugar de insertar una fila local llamamos a un PSP entre `BEGIN` y `COMMIT`. Si el PSP acepta el cargo y el proceso cae antes de confirmar PostgreSQL, el rollback local no deshace el cargo. Repetir la petición como si nada hubiera sucedido podría producir otro efecto.

Una integración necesita estudiar dos contratos: la idempotencia de nuestra API y la que ofrezca el proveedor para su propia operación. También necesita registrar identificadores externos y tratar un resultado desconocido con reconciliación. La [documentación de Stripe sobre solicitudes idempotentes](https://docs.stripe.com/api/idempotent_requests) es un ejemplo de contrato específico, no una regla aplicable a todos los proveedores.

En un flujo más largo podría haber estados como `claimed`, `processing`, `completed` y `uncertain`. Una concesión (*lease*) caducada puede indicar que un trabajador dejó de avanzar, pero **no demuestra que el efecto externo no ocurriera**. Recuperar el trabajo exige una política de consulta o reconciliación, control de concurrencia y protección frente a trabajadores antiguos. Nada de eso está implementado en PS06.

## Retención, respuestas y cambios de contrato

La retención fija el periodo durante el cual se reconoce una repetición. Si se elimina una clave y llega otra vez, el sistema podría tratarla como nueva; la duración debe relacionarse con el comportamiento de los clientes, los proveedores y la operación. Nuestro experimento no implementa caducidad ni limpieza, por lo que no demuestra una política de producción.

También hay que decidir si guardar errores, qué código y cabeceras repetir, cómo proteger datos personales y qué pasa si cambia la definición del payload. El ejemplo guarda únicamente un ID y un estado ficticios, devuelve `201` tanto al crear como al repetir y no persiste excepciones. Una devolución, una corrección manual o un nuevo intento de negocio necesitan su propio alcance y no deben asumir la misma clave sin definir su significado.

## Ejecutar el laboratorio

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe), con la imagen local y dependencias descritas en el README:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-integration.sh ps06
```

El adaptador HTTP se prueba con objetos `Request` y `Response` dentro del proceso; no se abre un servidor ni se implementan autenticación, límites de cuerpo o controles operativos. El siguiente problema es el que la transacción local no resuelve: ¿cómo recuperamos una operación si el proveedor la aceptó, pero perdimos su respuesta?
