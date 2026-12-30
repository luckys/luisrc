---
id: "PS-CASE-STUDY"
title: "PaySafe: decisiones y límites de un laboratorio de pagos fiables"
published: "2026-12-24T13:00:00Z"
locale: "es"
translationKey: "paysafe-reliable-payments-case-study"
slug: "paysafe-caso-estudio-fiabilidad-pagos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["PS01-ACID", "PS06-IDEMPOTENCY", "PS10-RECONCILIATION"]
description: "Estudio de caso de una plataforma ficticia de pagos: decisiones, pruebas de fallos, una observación de carga y garantías que siguen pendientes."
author: "Luis Ramírez Calle"
series: "PaySafe: sistemas de pagos fiables"
tags: ["caso-de-estudio", "pagos", "postgresql", "resiliencia", "rendimiento"]
---

Una petición de pago puede llegar dos veces, producir un efecto remoto y perder su respuesta. Una notificación posterior puede duplicarse, llegar tarde o no llegar. El reto de PaySafe es estudiar cómo conservar evidencia y tomar decisiones cuando esos fallos se combinan.

PaySafe es una **plataforma didáctica ficticia**, no un producto desplegado ni un procesador de pagos. No maneja tarjetas ni dinero, no tiene clientes o transacciones reales y no demuestra cumplimiento normativo. Este caso reúne lo construido en [PS01](/posts/paysafe-transacciones-acid-postgresql)–[PS10](/posts/paysafe-reconciliacion-pagos-inciertos), con las limitaciones necesarias para interpretar sus pruebas.

## Problema, restricciones y criterio de éxito

El escenario propuesto es una tienda que necesita saber si una intención de pago se procesó aunque el cliente repita la solicitud o falle una comunicación. La necesidad comercial es hipotética: no se ha medido pérdida de ingresos ni se ha entrevistado a un comercio.

Las restricciones elegidas son TypeScript, PostgreSQL, infraestructura desechable y proveedores o brokers ficticios. El objetivo no es construir todas las operaciones bancarias: es hacer visibles las fronteras entre una decisión local, una transacción SQL y un efecto externo. Para cada prueba preguntamos qué debe permanecer cierto, qué fallo lo contradiría y qué evidencia tenemos.

## Arquitectura: el flujo integrado y sus fronteras

![Componentes del recorrido ficticio desde creación idempotente hasta reconciliación, inbox, outbox y consumidor](/assets/visuals/paysafe/ps-case-arquitectura.svg)

En el recorrido integrado, una función crea un pago y un registro idempotente local. Otro paso inicia una operación contra un servidor HTTP ficticio en localhost. Si la respuesta se pierde, el pago queda incierto y un scanner explícito consulta al simulador. Una confirmación actualiza el pago, registra evidencia y añade un evento a la outbox en una transacción. Un webhook tardío pasa por una inbox y no repite la transición. Un relay entrega el evento a un broker ficticio en memoria; el consumidor deduplica su efecto local.

El dibujo muestra **una prueba integrada**, no servicios desplegados de forma independiente. El receptor del webhook se invoca como función, el broker es un objeto volátil y el proveedor guarda su estado en memoria. Otros experimentos de la serie usan esquemas separados. No hay un servidor de aplicación completo que una todos los caminos ni un PSP real.

## Decisiones que merecen quedar registradas

| Decisión | Motivo en el laboratorio | Alternativa y coste |
| --- | --- | --- |
| PostgreSQL y unicidad para reclamar una clave | Hace observable el arbitraje entre escrituras concurrentes y permite agrupar cambios locales | Un almacén condicional también podría servir, pero requiere estudiar sus propios límites transaccionales y de consistencia |
| Mantener `requires_reconciliation` tras incertidumbre | Evita decidir que un timeout equivale a fallo | Repetir de inmediato simplifica el flujo, pero puede duplicar un efecto si el proveedor no ofrece un contrato adecuado |
| Inbox y outbox en transacciones locales | Separa recepción, transición y publicación, con un registro recuperable | Una llamada directa al broker es más corta, pero deja un hueco de doble escritura |
| Recuperar `processing` antiguo sin reenviar | Permite volver a buscar evidencia sin generar otra operación | Reenviar con una clave segura podría ser válido bajo un contrato concreto; no está demostrado para un PSP real |

Estas decisiones son hipótesis de aprendizaje, no una comparación experimental entre bases de datos o brokers. El recuperador necesita que se invoque explícitamente y usa un reloj suministrado. El relay mantiene un bloqueo mientras publica. No hay planificador, límites globales de consulta, broker durable ni una operación de revisión manual implementada.

## Invariantes y evidencia disponible

| Invariante acotada | Evidencia | Lo que no demuestra |
| --- | --- | --- |
| La misma clave y datos crean una operación local | 100 peticiones del test integrado producen un ID y una creación; distinto importe devuelve conflicto | Retención con caducidad, múltiples instancias reales o unicidad de un cobro externo |
| Un timeout no declara fallo de negocio | Simulador pierde respuesta; scanner consulta y mantiene incertidumbre sin evidencia | Recuperación frente a cualquier contrato, red o proveedor real |
| Evento tardío no revierte éxito en el modelo elegido | Webhook verificado se procesa después de reconciliar; queda sin cambio | Correcciones, disputas o reembolsos de proveedores reales |
| Transición, auditoría y evento de salida van juntos en el flujo probado | Un fallo al insertar en outbox revierte el cambio y la auditoría | Que todos los caminos posibles de escritura usen ese límite |
| Duplicados de un mismo ID no repiten el efecto local probado | Dos entregas al broker ficticio producen un efecto del consumidor | Durabilidad del broker, orden global o efectos externos exactamente una vez |
| Un trabajador tardío no pisa el estado recuperado | Una prueba sincroniza el recuperador con el trabajador anterior y comprueba la versión | Relojes desajustados, pérdida de proceso real o todos los intercalados posibles |

Las [pruebas integradas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/tests/integration/create-to-reconcile-flow.test.ts) muestran el recorrido y las inyecciones de fallo. Las excepciones inyectadas no equivalen a matar un proceso, perder un disco o provocar una partición de red real.

## Una prueba local de carga, con sus límites

Para explorar el caso de uso aislado de PS06 se ejecutaron tres etapas secuenciales de 120 creaciones cada una, con claves distintas y concurrencias 4, 12 y 24. Antes se ejecutaron 20 operaciones de calentamiento. Cada trabajador espera su respuesta antes de iniciar la siguiente, un cliente de **bucle cerrado**; no hay tasa de llegada externa fija.

La llamada medida incluye `createPayment`, espera por una conexión del pool y transacciones en PostgreSQL. No incluye una petición HTTP real, proveedor, reconciliación, webhook, broker o consumidor. Node y la base corrían en la misma máquina; PostgreSQL 18.4 estaba en un contenedor desechable limitado a 512 MiB. El pool admitía 12 conexiones y una se mantenía para preparar y comprobar el esquema.

| Concurrencia | Creaciones / solicitudes | Errores | Tiempo de etapa | Solicitudes / s observadas | p50 | p95 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 120 / 120 | 0 | 198,94 ms | 603,19 | 6,39 ms | 9,02 ms |
| 12 | 120 / 120 | 0 | 146,73 ms | 817,85 | 10,02 ms | 33,51 ms |
| 24 | 120 / 120 | 0 | 63,91 ms | 1.877,65 | 12,08 ms | 14,08 ms |

Se midió una sola ejecución por etapa, en ese orden, con Node 26.15.1 y una CPU Intel Core Ultra 9 285H; el proceso veía 16 CPU lógicas y 62,19 GiB de memoria del host. Los percentiles usan *nearest rank* sobre las 120 duraciones de cada etapa; todas tuvieron éxito en esta captura. Las solicitudes por segundo son `120 / tiempo de etapa`, no una medida sostenida de capacidad. El JSON archivado contiene agregados, no todas las muestras individuales, por lo que no permite recalcular los percentiles originales.

La p95 de concurrencia 12 supera a la de 24 en esta captura. No sabemos por qué: el orden de las etapas, el calentamiento, la actividad de la máquina y el tamaño de muestra pueden influir. Sería incorrecto concluir que 24 es la configuración óptima o que una etapa es más estable. Para investigar esa variación realizamos la segunda captura que aparece a continuación; seguirían haciendo falta más ejecuciones independientes, una carga representativa y distribuciones de errores bajo fallos. También conviene separar tiempos de éxito y error: las respuestas fallidas rápidas pueden distorsionar un agregado, como explica [Google SRE](https://sre.google/sre-book/monitoring-distributed-systems/).

### Repetir y conservar las muestras

Una segunda ejecución realiza tres etapas por concurrencia, 120 solicitudes por etapa y 30 calentamientos. El orden rota de forma equilibrada y determinista: `4 → 12 → 24`, `12 → 24 → 4`, `24 → 4 → 12`. No es aleatorio. Las nueve etapas comparten proceso y base de datos, así que no son nueve réplicas independientes del entorno.

![Rango de los tres percentiles 95 observados para cada concurrencia en la captura local](/assets/visuals/paysafe/ps-case-p95-rango.svg)

| Concurrencia | p95 mínima de las tres etapas | p95 máxima de las tres etapas | Creaciones / solicitudes |
| ---: | ---: | ---: | ---: |
| 4 | 7,06 ms | 8,07 ms | 360 / 360 |
| 12 | 11,96 ms | 40,03 ms | 360 / 360 |
| 24 | 13,45 ms | 19,56 ms | 360 / 360 |

Cada p95 resume una etapa de 120 solicitudes exitosas; los extremos de la tabla son el mínimo y el máximo de **tres p95**, no un intervalo de confianza ni el rango de todas las solicitudes. La dispersión en concurrencia 12 demuestra que una única etapa puede ser poco representativa, pero no identifica la causa ni prueba una diferencia estadística entre configuraciones.

### Explorar la distribución de cada etapa

El visor calcula la curva acumulada con las muestras archivadas. Cambia la concurrencia, la repetición o el umbral para contar cuántas creaciones exitosas quedaron en o por debajo de ese tiempo. El eje horizontal es común a todas las etapas de esta captura; no vuelve a ejecutar la carga ni consulta un servicio externo.

<iframe src="/assets/interactive/paysafe-load/explorer.html" title="Distribuciones de latencia de las nueve etapas de PaySafe" loading="lazy" style="width:100%;height:820px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el visor completo](/assets/interactive/paysafe-load/explorer.html). La tabla estática anterior conserva los extremos de las tres p95 si no se usa el visor.

El [archivo de la segunda captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps-load-replicated.json) conserva las 1.080 duraciones y el resultado de cada solicitud, redondeadas a milésimas de milisegundo. El analizador recalcula p50 y p95 de creaciones exitosas y muestra cualquier otro resultado por separado. No se almacenan marcas temporales individuales; la captura continúa sin representar un servicio completo ni un entorno de producción.

```bash
packages/paysafe/run-integration.sh load-repeat
node packages/paysafe/scripts/analyze-load.mjs packages/paysafe/results/ps-load-replicated.json
```

La prueba imprime un resumen; el analizador anterior lee la captura archivada, no los datos de esa nueva ejecución. Para guardar una captura nueva en un archivo temporal y analizarla:

```bash
PAYSAFE_LOAD_OUTPUT=/tmp/paysafe-captura.json packages/paysafe/run-integration.sh load-repeat
node packages/paysafe/scripts/analyze-load.mjs /tmp/paysafe-captura.json
```

El [resultado archivado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/paysafe/results/ps-load.json) incluye el entorno y los agregados. Se puede volver a ejecutar la prueba; los números cambiarán:

```bash
pnpm install --frozen-lockfile --filter @luisrc-examples/paysafe --ignore-scripts
pnpm --filter @luisrc-examples/paysafe typecheck
packages/paysafe/run-integration.sh all
packages/paysafe/run-integration.sh load
```

La prueba `all` incluye también la observación de carga. El script requiere Docker y la imagen PostgreSQL indicada en el README; crea un contenedor sin volumen persistente y lo elimina al terminar. No debe apuntarse a una base real.

## Lo que queda antes de llamar completo al caso

El recorrido integrado es evidencia de varias fronteras, no una plataforma lista para aceptar pagos. Siguen pendientes, entre otros, un proceso operativo de reconciliación y supervisión, una implementación durable de broker, una política de retención, autenticación, verificación específica de un PSP, más escenarios concurrentes y una medición de carga representativa. La demo existente son pruebas ejecutables, no un dashboard público.

El [repositorio del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/paysafe) permite repetir los pasos y consultar la matriz de fallos. El siguiente experimento útil sería introducir un broker durable y provocar una caída real alrededor de su confirmación, conservando el mismo ID de evento y verificando también el efecto del consumidor.
