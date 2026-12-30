---
id: "PS07-PARTIAL-FAILURES"
title: "PaySafe: qué hacer cuando el proveedor no responde a tiempo"
published: "2026-12-20T13:00:00Z"
locale: "es"
translationKey: "paysafe-partial-failures-provider-retries"
slug: "paysafe-fallos-parciales-reintentos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS05-DOMAIN", "PS06-IDEMPOTENCY"]
description: "Reproduce respuestas perdidas con un proveedor local ficticio y diseña reintentos limitados sin confundir timeout y rechazo."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["sistemas distribuidos", "pagos", "reintentos", "timeout", "resiliencia"]
---

La aplicación envía una operación al proveedor y agota su tiempo de espera. El proveedor pudo no recibirla, recibirla sin ejecutarla o ejecutarla y perder la respuesta. El timeout describe lo que observó el cliente; no revela por sí solo qué ocurrió al otro lado.

En [PS06](/posts/paysafe-idempotencia-api-reintentos) protegimos un efecto ficticio dentro de una transacción local. Ahora añadimos un proveedor simulado por HTTP en `127.0.0.1`, separado de esa transacción, para observar la ambigüedad. No hay dinero, PSP real ni red de pagos.

## Un fallo parcial no es un resultado de negocio

Un rechazo confirmado de negocio, como una operación declinada, puede representar un resultado conocido si la respuesta es auténtica y corresponde a la solicitud. Un timeout, una conexión cortada o una respuesta ilegible no dicen lo mismo. Un error DNS o TLS suele ocurrir antes de una comunicación útil, pero hay que interpretar la evidencia concreta de la biblioteca y los intermediarios, no convertir todos los errores de red en una regla universal.

Un `4xx` tampoco significa siempre «rechazo definitivo»: `429` suele indicar limitación y `408` un tiempo agotado. Un `5xx` puede indicar una incidencia transitoria, pero no demuestra por sí solo que el servidor no haya aplicado un efecto. La semántica y las garantías del proveedor mandan sobre una clasificación genérica por código.

![El timeout puede corresponder tanto a una operación no ejecutada como a una respuesta perdida tras ejecutarla](/assets/visuals/paysafe/ps07-timeout.svg)

## Tres historias compatibles con el mismo timeout

| Situación | Efecto remoto | Lo que conoce el cliente al agotar el tiempo |
| --- | --- | --- |
| La solicitud no llegó o no se procesó | Ninguno | Resultado desconocido |
| Se procesó, pero la respuesta llegó tarde | Puede existir | Resultado desconocido |
| Se confirmó y la conexión se perdió | Existe | Resultado desconocido |

Por eso, el modelo de [PS05](/posts/paysafe-dominio-pagos-maquina-estados) tiene un estado `requires_reconciliation`: significa que aún no tenemos evidencia para declarar éxito o fallo. Un sistema real debe persistir esa incertidumbre junto con los identificadores necesarios para resolverla; el laboratorio de este artículo devuelve `unknown` en memoria y **no actualiza la base de PS05**.

## Un proveedor falso con efectos observables

El [simulador](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe/apps/fake-provider/src) abre un servidor HTTP local con escenarios de éxito, rechazo, indisponibilidad, demora y timeout antes o después de crear un efecto sintético. Guarda en memoria una operación por clave y permite consultar esa clave, salvo cuando la prueba configura la consulta como indisponible. Al cerrar el proceso pierde sus datos: no es un proveedor durable ni una implementación de pagos.

En el caso de «timeout después del efecto», el servidor crea un ID ficticio y demora la respuesta más que el límite del cliente. El adaptador cancela la espera y consulta por la misma clave. Si la consulta devuelve la operación, el resultado pasa a éxito confirmado en el protocolo ficticio. Si está indisponible, queda `unknown`; no se vuelve a enviar la creación automáticamente.

Cuando la consulta devuelve ausencia tras un timeout anterior al procesamiento, el ejemplo también mantiene `unknown`. Una lectura sin resultado no siempre prueba que no vaya a aparecer un efecto tardío: depende del contrato del proveedor, de la consistencia de la consulta y de si el trabajo original sigue ejecutándose.

## Cuándo repetir y con qué presupuesto

Repetir consume tiempo y añade carga al servicio que ya puede estar degradado. El ejemplo reintenta únicamente un `503` explícito del simulador, cuyo contrato define ese escenario como indisponibilidad sin efecto. Conserva la misma clave del proveedor y limita intentos y tiempo total. No extrapoles esa garantía a cualquier `503` real.

Para espaciar intentos, el código usa **exponential backoff con full jitter**: en el intento `n`, calcula un límite `min(máximo, base × 2^(n−1))` y elige una espera aleatoria desde cero hasta por debajo de ese límite. La espera se recorta al presupuesto restante. Así se evita que muchos clientes necesariamente despierten en el mismo instante, aunque la distribución aleatoria no elimina toda coincidencia.

También hay un timeout por llamada y un presupuesto global medido con reloj monotónico. El adaptador usa cancelación de `fetch` para acotar cada espera; la función de coordinación depende de que su implementación del proveedor respete el timeout que recibe. Cancelar la espera local no cancela necesariamente el trabajo remoto. Los límites reales deben incluir DNS, conexiones, lectura, colas y las garantías concretas de la biblioteca usada. La [AWS Builders’ Library](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explica el coste de reintentar en varias capas y la utilidad del jitter.

Un presupuesto de reintentos compartido o un token bucket puede impedir que miles de solicitudes generen una tormenta; aquí solo se limita cada ejecución individual. Un `Retry-After`, si el contrato del proveedor lo define, también puede afectar a la espera y debe encajar en el plazo total. El ejemplo no lo implementa.

## Qué enseñan las pruebas y qué no

Ocho pruebas arrancan el servidor ficticio en un puerto local aleatorio:

| Escenario | Resultado observado |
| --- | --- |
| Éxito o rechazo explícito | Resultado conocido; el rechazo no crea efecto |
| Timeout después de crear el efecto; consulta disponible | La consulta recupera el ID y queda un efecto |
| Mismo timeout; consulta indisponible | `unknown`, con un efecto remoto ficticio y una sola creación enviada |
| Timeout antes de procesar; consulta sin resultado | `unknown`, sin efecto observado |
| Dos respuestas `503` ficticias y luego éxito | Tres intentos como máximo; un efecto |
| Indisponibilidad continuada | Se agota el número de intentos y queda `unknown` |
| Respuesta demorada dentro del límite | Se obtiene el mismo ID al repetir con la misma clave del simulador |

La traza contiene número de intento, fase, resultado y milisegundos transcurridos. Sirve para entender el recorrido, pero vive solo en memoria: no incluye una auditoría durable, una cola de reconciliación ni el estado de una operación de PS06. Las esperas de las pruebas son reales y locales; no miden una red de producción ni garantizan comportamiento bajo todas las intercalaciones.

## Circuit breakers, bulkheads y límites de entrega

Un *circuit breaker* puede dejar de enviar temporalmente trabajo a una dependencia degradada y probar después si se ha recuperado. Un *bulkhead* reserva capacidad por dependencia para que una no agote todos los recursos. Un limitador controla el ritmo de peticiones. Son mecanismos distintos y necesitan métricas y políticas; ninguno determina por sí solo si un cobro remoto sucedió. Ninguno está implementado en este laboratorio.

“At-most-once” limita entregas o ejecuciones según el ámbito definido, pero puede perder trabajo. “At-least-once” permite repeticiones, por lo que un consumidor debe manejarlas. “Exactly-once” solo es una afirmación útil si se especifican fronteras, persistencia, fallos y efecto observado. Una clave en un servicio no crea automáticamente exactamente una ejecución a través de todas las redes y sistemas.

Para operar una integración real hacen falta correlación de intento, clave propia y del proveedor, referencia externa si existe, resultado conocido o incierto y próxima acción. Hay que evitar guardar secretos o datos de tarjeta en la traza. La secuencia de prueba proporciona solo una representación reducida de esa información.

## Ejecutar el experimento

Desde el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe):

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
pnpm --filter @luisrc-examples/paysafe test:ps07
```

No necesita PostgreSQL ni acceso a un servicio remoto. Cambia la disponibilidad de la consulta y observa cómo puede existir un efecto con resultado local `unknown`. En la siguiente entrega estudiaremos otro camino para conocer el resultado: una notificación que puede llegar duplicada o fuera de orden.
