---
id: DESIGN-PAYMENT-ESTIMATE
title: 'Diseñar una API de pagos: de los requisitos a una primera estimación de capacidad'
published: 2026-10-17T02:01:00Z
locale: es
translationKey: system-design-payment-api-estimate
slug: disenar-api-pagos-requisitos-estimaciones
draft: true
status: draft
level: intermedio
prerequisites: [DESIGN-REQUIREMENTS, API-HTTP, DB-MODEL]
description: 'Transforma una petición de negocio en invariantes, SLO y estimaciones de capacidad para una API ficticia, y distingue hipótesis de resultados medidos.'
author: 'Luis Ramírez Calle'
series: 'Diseñar servicios que se puedan cambiar'
tags: ['arquitectura', 'system-design', 'capacidad', 'slo', 'api']
---

«Necesitamos una API de pagos rápida y fiable». La frase comunica la intención, pero todavía no permite decidir cuánta capacidad hace falta ni comprobar si el sistema ha funcionado correctamente cuando un proveedor tarda en responder.

Vamos a convertirla en un diseño inicial para una API **ficticia**, independiente de cualquier producto. Partimos de [requisitos, invariantes y capacidad](/posts/requisitos-capacidad-invariantes-servicio) y usaremos números inventados para aprender a preguntar, calcular y dejar explícitas las incertidumbres.

## Qué tiene que hacer la API

Una aplicación cliente solicita un pago para un pedido y puede consultar después su estado. La API registra la operación, se comunica con un proveedor externo y conserva información suficiente para investigar un resultado desconocido.

| Tipo | Requisito inicial | Cómo comprobarlo |
| --- | --- | --- |
| Funcional | Aceptar una solicitud válida y devolver un identificador de operación. | Una prueba consulta después ese identificador y encuentra el estado correspondiente. |
| Funcional | Permitir consultar el estado sin revelar operaciones de otra cuenta. | Pruebas con identidades autorizadas y no autorizadas. |
| Invariante | La misma clave de idempotencia dentro de su ámbito no crea dos operaciones locales distintas. | Enviar solicitudes simultáneas iguales y comparar las filas persistidas. |
| Invariante | La misma clave con datos incompatibles se rechaza según el contrato. | Repetir la clave con otro importe y comprobar la respuesta. |
| Operación | Un resultado externo incierto queda identificable para investigar o reconciliar. | Simular una respuesta perdida y revisar el estado pendiente. |

La clave de idempotencia necesita un ámbito, una duración y una definición de «mismos datos». Por ejemplo, podría pertenecer a una cuenta y a un tipo de operación. No basta con que el cliente incluya una cabecera: el servidor tiene que persistir y proteger el contrato frente a solicitudes concurrentes.

Tampoco podemos prometer un único cargo externo solo por tener una fila local única. El proveedor necesita sus propias garantías o un mecanismo de consulta y reconciliación apropiado. Una prueba local de duplicados no demuestra por sí sola qué ocurrió en otro sistema.

## Define el SLI antes de elegir el SLO

Un **SLI** es la medida; un **SLO** es el objetivo sobre esa medida durante una ventana. Para este ejemplo proponemos objetivos hipotéticos, sujetos a validación con el equipo y el producto:

| Indicador | Definición | Objetivo propuesto |
| --- | --- | --- |
| Disponibilidad por petición | De las solicitudes válidas recibidas por el gateway, proporción que recibe una respuesta de servicio sin error 5xx, timeout ni limitación 429. Se excluyen health checks y entradas inválidas o no autorizadas. | Al menos 99,9 % en una ventana móvil de 30 días. |
| Latencia | De las mismas solicitudes válidas, proporción que recibe respuesta en menos de 400 ms; un timeout cuenta como incumplimiento. Incluye respuestas de error rápidas. | Al menos 99 % en 30 días. |

Una respuesta HTTP rápida no demuestra que el pago externo haya finalizado. Si la API devuelve un estado pendiente, necesitamos además medir cuánto tarda en resolverse y cuántos casos quedan sin resultado. Es un indicador distinto que aquí dejamos pendiente de acordar.

Con el volumen hipotético de **51 840 000 solicitudes elegibles** en 30 días, el objetivo de 99,9 % permite hasta **51 840 solicitudes fallidas** en esa ventana. Si el volumen real cambia, cambia ese presupuesto. No es correcto convertirlo automáticamente en minutos de caída: ese cálculo requeriría un SLI basado en tiempo y otras hipótesis. [Google SRE: indicadores y objetivos](https://sre.google/sre-book/service-level-objectives/).

### Redondear el presupuesto sin perder una petición

Para cumplir el objetivo con un número entero de solicitudes, primero calculamos el **mínimo de respuestas correctas**: `ceil(solicitudes × objetivo)`. El máximo de fallos es el total menos ese mínimo. Con 1.000 solicitudes y un objetivo del 90 %, se necesitan 900 respuestas correctas y se admiten 100 fallos. Con tres solicitudes y un objetivo del 90 %, se necesitan las tres; el presupuesto es cero.

La implementación inicial del laboratorio hacía `floor(1000 × (1 - 0.9))` con `Number` de JavaScript y obtenía 99 por redondeo binario. El laboratorio ahora convierte la representación decimal del objetivo en una fracción y hace esa cuenta con enteros; comprueba ambos ejemplos y rechaza recuentos fuera del rango entero seguro. Esto resuelve ese cálculo, no elimina todos los errores de redondeo de los demás resultados. [MDN explica la representación y el rango de Number](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number).

El objetivo que recibe la función es un `Number`: si una operación anterior ya lo redondeó, el cálculo no puede recuperar una intención decimal perdida. En un sistema que exige precisión decimal contractual conviene definir explícitamente el formato de entrada y sus límites.

## Calcula una primera hipótesis de carga

Suponemos 1 728 000 solicitudes elegibles al día, repartidas en promedio a lo largo de 86 400 segundos. Suponemos también que durante una ventana de pico estable la tasa alcanza cuatro veces la media y la latencia media de extremo a extremo es 150 ms.

| Cálculo | Resultado | Qué significa |
| --- | ---: | --- |
| `1 728 000 / 86 400` | 20 RPS | Media diaria, no límite del servicio. |
| `20 × 4` | 80 RPS | Pico hipotético sostenido, no una medición. |
| `80 × 0,15 s` | 12 solicitudes | Trabajo medio en curso bajo las condiciones de la ley de Little. |

Las 12 solicitudes no equivalen a 12 conexiones de base de datos: cada solicitud puede usar una conexión durante solo una parte de su vida. Tampoco hemos calculado un percentil, el tamaño de un pool ni el número de réplicas. Una ráfaga corta o una dependencia lenta puede producir un comportamiento distinto. Para aplicar Little usamos **medias** y suponemos un sistema estable; no sustituimos la latencia media por p99.

## Estima qué datos conservarás

Supongamos un registro lógico de 500 bytes por solicitud y 30 días de retención. En esta simplificación cada solicitud genera un registro, aunque un producto real tendría que decidir si almacena reintentos, rechazos y eventos por separado.

```text
1 728 000 × 500 = 864 000 000 bytes al día
864 000 000 × 30 = 25 920 000 000 bytes en 30 días
```

Son **25,92 GB decimales de payload**, no espacio físico total. Faltan metadatos de filas, índices, WAL, copias, réplicas, datos temporales y margen. La retención de datos y la ventana del SLO coinciden por comodidad en este ejemplo; son decisiones independientes. Tampoco hemos incluido el coste o el tratamiento de datos sensibles.

El [cálculo ejecutable y sus pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/system-design-estimate) permiten cambiar las hipótesis:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/system-design-estimate
node --test estimate.test.mjs
```

Las pruebas comprueban la aritmética del escenario. No prueban el rendimiento de una API ni la fiabilidad de un proveedor.

## Del diseño general a una decisión concreta

El **high-level design** sitúa las responsabilidades: cliente, API, almacenamiento y proveedor externo. El **low-level design** concreta una parte, por ejemplo el contrato de idempotencia, las restricciones y las transiciones de estado. No hay una frontera universal entre ambos: deben aportar el detalle necesario para responder preguntas distintas.

<img src="/assets/visuals/system-design/api-payments-context.svg" alt="Cliente, API, base de datos y proveedor externo. El estado local y el resultado externo requieren coordinación y reconciliación." width="1080" height="280" loading="lazy" style="width:100%;height:auto" />

Una primera opción podría guardar la operación y su clave de idempotencia en PostgreSQL, usar un worker para coordinar el trabajo externo y mantener los casos inciertos consultables. Antes de construirla habría que definir el contrato con el proveedor: identificación estable, timeouts, consultas de estado y tratamiento de respuestas repetidas.

No es una arquitectura demostrada por el diagrama. Para evaluarla prepararíamos pruebas de concurrencia con la misma clave, pérdida de respuesta, recuperación del worker y carga con la distribución esperada. También compararíamos el resultado con los SLO y revisaríamos qué hipótesis dejaron de cumplirse.

## Preguntas que quedan abiertas

¿El pico de cuatro veces dura segundos o una hora? ¿Qué porcentaje de operaciones necesita consultar al proveedor? ¿Cuánto tiempo es aceptable mantener un resultado incierto? ¿Cuánto tiempo debe conservarse una clave de idempotencia?

Responderlas puede cambiar tanto la arquitectura como la estimación. Registra los valores, la fuente de cada hipótesis y la fecha en que se revisó. A continuación, [la ley de Little y la capacidad](/posts/rps-concurrencia-ley-little-capacidad) permite profundizar en el cálculo sin confundir trabajo en curso con conexiones disponibles.

## Referencias

- [Google SRE: indicadores y objetivos de nivel de servicio](https://sre.google/sre-book/service-level-objectives/).
- [John D. C. Little: prueba de la relación entre tasa, tiempo y trabajo en curso](https://doi.org/10.1287/opre.9.3.383).
- [C4 model: diagramas para comunicar decisiones de arquitectura](https://c4model.com/diagrams).
