---
id: P054-RETRY-AMPLIFICATION
title: 'Tres intentos en cada capa pueden convertirse en 27 llamadas al backend'
published: 2026-12-21T14:15:00Z
locale: es
translationKey: retry-amplification-across-service-layers
slug: reintentos-capas-amplificacion-presupuesto
draft: true
status: draft
level: intermedio
prerequisites: [DIST-RETRIES]
description: 'Sigue una solicitud fallida a través de tres capas y compara límites por petición con presupuestos compartidos de reintento.'
author: 'Luis Ramírez Calle'
series: 'Sistemas distribuidos ante fallos reales'
tags: [resiliencia, retries, sistemas-distribuidos]
---

Una API, un servicio intermedio y su backend permiten hasta tres intentos cada uno. Parece un límite pequeño. Sin embargo, si todas las llamadas inferiores fallan y cada capa agota su política, una sola solicitud inicial puede llegar a generar 27 llamadas al backend.

La entrega sobre [deadlines, jitter y backpressure](/posts/retries-deadlines-backoff-backpressure) advierte de este producto. Aquí seguiremos los recuentos paso a paso y distinguiremos un límite para una petición de un presupuesto compartido por muchas peticiones.

## El primer intento también cuenta

En este artículo **tres intentos** significa una llamada inicial y hasta dos reintentos. Cada capa reintenta solo cuando la inferior devuelve un fallo. Suponemos que todas las llamadas fallan, que los intentos son secuenciales y que no existe otro límite:

| Nivel | Cálculo máximo | Intentos ejecutados |
| --- | ---: | ---: |
| API | 3 | 3 |
| Servicio | 3 × 3 | 9 |
| Backend | 3 × 3 × 3 | 27 |

![Una solicitud puede producir 3 intentos en la API, 9 en el servicio y 27 en el backend cuando cada capa permite tres intentos y todos fallan](/assets/visuals/reintentos-capas/arbol.svg)

Si alguien configura **tres reintentos**, además de la llamada inicial, son cuatro intentos por capa: el máximo pasa a `4 × 4 × 4 = 64`. La terminología de cada biblioteca importa. También importa dónde se aplica el límite: un proxy, un SDK y una aplicación pueden tener políticas independientes.

El producto es un **máximo bajo estas condiciones**, no una medición ni una predicción de toda petición fallida. Una respuesta exitosa temprana, una deadline, un error no reintentable o una capa que deje de llamar antes pueden reducir el número. La [guía de Google SRE](https://sre.google/sre-book/addressing-cascading-failures/) analiza la amplificación entre capas y el riesgo de sobrecargar una dependencia.

## Recorrer el peor caso y limitar una solicitud

El [modelo del visor](https://github.com/luckys/luisrc/blob/posts-series/public/assets/interactive/reintentos-capas/model.mjs) recorre las capas secuencialmente y cuenta cada intento. Todas las llamadas al backend fallan por construcción. Sin límite adicional, tres intentos por capa producen los recuentos anteriores.

Ahora añadimos una regla hipotética: **esta solicitud completa puede realizar como máximo cinco llamadas al backend**, incluida la primera. El modelo deja de descender cuando se agota ese cupo:

| Política | Intentos API | Intentos servicio | Llamadas backend |
| --- | ---: | ---: | ---: |
| Tres intentos por capa, sin límite adicional | 3 | 9 | 27 |
| Tres intentos por capa, máximo cinco llamadas inferiores | 1 | 2 | 5 |
| Una capa superior y una intermedia con un intento, backend con cuatro | 1 | 1 | 4 |

En el segundo escenario el cupo compartido se propaga por toda la simulación. No basta con que cada capa tenga una variable local llamada «presupuesto»: deben compartir y respetar el mismo límite para que esta propiedad se cumpla. El ejemplo no implementa esa propagación a través de servicios o redes reales.

<iframe src="/assets/interactive/reintentos-capas/explorer.html" title="Cambiar el número de intentos por capa y el límite de llamadas al backend" loading="lazy" width="100%" height="590" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/reintentos-capas/explorer.html). Todos los intentos fallan y son secuenciales: no hay red, tiempos de espera, concurrencia ni recuperación parcial.

## Por petición y por servicio son límites distintos

El límite anterior cuenta **todas las llamadas al backend por una solicitud inicial**. Un presupuesto de reintentos del servicio puede limitar, en cambio, cuántos reintentos adicionales acepta un proceso durante una ventana o en relación con su tráfico. Por ejemplo, Google SRE plantea presupuestos compartidos para contener el efecto de reintentos durante una sobrecarga.

Son políticas diferentes: un cupo por petición evita que una operación individual crezca sin límite, mientras que un presupuesto compartido puede proteger una dependencia frente al volumen agregado de muchos clientes. Un presupuesto por proceso tampoco es automáticamente global entre réplicas. Hay que definir quién lo mantiene, cómo se comparte, qué se cuenta y qué ocurre cuando se agota.

Tampoco confundas estos límites con una **deadline**: una deadline restringe hasta cuándo tiene sentido continuar; el cupo restringe cuántas llamadas se permiten. Una operación puede agotarse por cualquiera de los dos. La cancelación debe llegar al trabajo correspondiente para reducir trabajo posterior, y aun así puede no detener un efecto remoto ya iniciado.

## Menos sincronización no significa menos intentos

El backoff espacia reintentos y el jitter distribuye sus tiempos. Ayudan a evitar que muchos clientes vuelvan a intentarlo a la vez, pero no hacen idempotente una operación ni aseguran que el número total de llamadas sea pequeño. Si una petición puede producir un efecto y se pierde la respuesta, identifica la operación y resuelve el resultado incierto antes de repetirla. La [guía de AWS](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explica esos riesgos y el papel de jitter.

Para una dependencia real, revisa políticas del cliente, proxy y servicios intermedios; clasifica qué fallos se pueden reintentar; establece plazos y límites; y observa por separado solicitudes originales, intentos, rechazos y resultados. Elegir una sola capa responsable de reintentar puede simplificar el razonamiento, aunque la decisión depende del protocolo y la operación.

## Comprobar el modelo

Desde la raíz del proyecto:

```bash
node --test tests/reintentos-capas.test.mjs
```

Las pruebas comprueban `3 × 3 × 3`, límites de cero y cinco llamadas, configuraciones desiguales y entradas inválidas. El resultado representa un escenario deliberadamente adverso y determinista. No prueba cómo responde un backend bajo carga, no mide latencias ni implementa un presupuesto distribuido.
