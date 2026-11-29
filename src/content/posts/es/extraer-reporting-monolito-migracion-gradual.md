---
id: ARCH-EXTRACTION-PLAN
title: 'Extraer un módulo del monolito: un plan gradual para Reporting'
published: 2026-10-21T10:04:30Z
locale: es
translationKey: architecture-reporting-extraction-plan
slug: extraer-reporting-monolito-migracion-gradual
draft: true
status: draft
level: avanzado
prerequisites: [P046, ARCH-CQRS, DOMAIN-REPOSITORIES]
description: 'Diseña una extracción gradual de un modelo de lectura: autoridad, captura de cambios, comparación, corte y vuelta atrás, con una simulación local de reconciliación.'
author: 'Luis Ramírez Calle'
series: 'Arquitectura: dependencias, módulos y despliegues'
tags: ['arquitectura', 'microservicios', 'migraciones', 'cqrs', 'consistencia']
---

Reporting necesita cambiar sus consultas con frecuencia y el equipo quiere estudiar un despliegue independiente. Ya existe una frontera modular dentro del monolito, pero pasar una carpeta a otro proceso no garantiza que el nuevo servicio tenga datos completos ni que podamos volver atrás si devuelve resultados incorrectos.

Este artículo desarrolla el ejercicio de [monolito modular y microservicios](/posts/monolito-microservicios-despliegue-costes). El escenario es ficticio: no hemos desplegado dos servicios ni medido una necesidad real de extracción. Construiremos un plan revisable y una simulación pequeña para entender algunos fallos.

## Primero decide qué cambia de propietario

Supongamos que el monolito seguirá aceptando y confirmando pedidos. El nuevo Reporting mantendrá una copia de lectura para sus consultas. La escritura autorizada del pedido sigue teniendo una sola fuente: el monolito.

| Pregunta | Decisión propuesta para el ejercicio |
| --- | --- |
| ¿Quién acepta un pedido? | El módulo de pedidos del monolito. |
| ¿Quién responde a las consultas durante la migración? | Al principio, Reporting local; después, el candidato para el tráfico habilitado. |
| ¿Cómo se actualiza la copia? | Un flujo durable propuesto comunica cambios confirmados al candidato. |
| ¿Qué ocurre si el candidato va atrasado? | La respuesta debe respetar la antigüedad acordada o volver a la lectura anterior cuando sea posible. |

Esta decisión evita presentar dos escrituras independientes como una sola transacción. Tampoco elimina el desfase: una copia asíncrona puede estar atrasada aunque el pedido ya esté confirmado. El plazo aceptable depende de la consulta y debe acordarse antes del corte.

<img src="/assets/visuals/architecture-boundaries/extraccion-reporting.svg" alt="El monolito conserva la escritura; un flujo propuesto alimenta Reporting candidato, cuyas respuestas se comparan antes de cambiar tráfico." width="1060" height="310" loading="lazy" style="width:100%;height:auto" />

## El corte inicial debe tener una frontera coherente

El candidato necesita datos históricos y también los cambios que ocurren mientras se copia el histórico. Si primero copiamos todo y después empezamos a escuchar eventos, los cambios intermedios pueden perderse. Si escuchamos y copiamos sin coordinar ambos recorridos, podemos procesar cambios dos veces o sobrescribir datos nuevos con una versión antigua.

El plan debe escoger un mecanismo concreto que permita relacionar la instantánea con una posición recuperable del flujo. Según la tecnología y los requisitos, podría usarse una captura de cambios coordinada con una instantánea consistente, o detener escrituras durante un corte controlado. Hay que comprobar las garantías reales de la herramienta elegida, la retención del log y el procedimiento de recuperación.

Un ID autoincremental, por sí solo, no demuestra orden de commit: dos transacciones pueden obtener IDs en un orden y confirmarse en otro. No uses «el ID máximo copiado» como frontera segura sin justificar el protocolo. Tampoco llamamos outbox a una lista en memoria; la entrega necesita persistencia y recuperación apropiadas.

## Compara antes de cambiar la lectura

Durante una fase de **shadow**, el sistema mantiene la respuesta anterior para el cliente y consulta también el candidato para comparar. Es importante no duplicar operaciones con efectos: este experimento compara lecturas. Trata los datos y las trazas con la misma política de privacidad que el servicio real.

Una comparación útil necesita respuestas equivalentes en semántica y referidas al **mismo corte lógico**. Si el candidato todavía no ha aplicado un cambio, comparar su respuesta con una lectura actual del origen solo muestra desfase, no necesariamente un defecto de cálculo. Define cómo identificar y esperar el corte, cuánto se espera y qué hacer si la espera agota su límite.

Para este ejercicio podríamos comparar identificador e importe de cada pedido. En un sistema real también hay que definir filtros, permisos, fechas, ordenación, redondeo, borrados y qué diferencias son aceptables. Comparar solo un total puede ocultar dos errores que se compensan. Un cursor igual tampoco garantiza que las filas sean iguales.

## Simula repetidos, huecos y divergencias

El [laboratorio local](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reporting-extraction) usa una secuencia ficticia de eventos de creación de pedidos. El consumidor exige orden contiguo y recuerda lo aplicado:

```js
const previous = eventsBySequence.get(event.sequence)
if (previous) {
  if (previous.id !== event.id || previous.amountMinor !== event.amountMinor) {
    throw new Error('conflicting replay')
  }
  return 'duplicate'
}
if (event.sequence !== cursor + 1) throw new Error('sequence gap')
```

El ejemplo completo actualiza la proyección y su cursor dentro de una operación síncrona en memoria. La prueba entrega un evento dos veces, detecta un hueco y comprueba un caso donde los dos cursores coinciden pero el importe difiere:

```js
source.apply({ sequence: 1, id: 'a', amountMinor: 1000 })
candidate.apply({ sequence: 1, id: 'a', amountMinor: 900 })

reconcile(source.snapshot(), candidate.snapshot())
// { sameCursor: true, differentIds: ['a'] }
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/reporting-extraction
node --test projection.test.mjs
```

Este código no implementa CDC, outbox, broker ni persistencia. Supone una secuencia ya ordenada y contigua, y solo contempla altas. Tampoco demuestra atomicidad ante una caída entre guardar el dato y guardar el cursor. En una implementación durable hay que diseñar y probar esa frontera, incluidos reintentos y reconstrucción.

## Cambia el tráfico en pasos reversibles

Una propuesta de migración podría tener estas fases:

1. **Definir contratos y observación.** Acordar filtros, permisos, antigüedad aceptable, versión del mensaje y métricas de diferencias y retraso.
2. **Construir la copia sin servir tráfico.** Establecer una instantánea y un punto de continuación seguros; procesar cambios y ensayar la reconstrucción.
3. **Comparar lecturas.** Mantener la respuesta existente, comparar resultados del candidato al mismo corte e investigar diferencias antes de avanzar.
4. **Habilitar un grupo limitado.** Enrutar lecturas seleccionadas al candidato, mantener la ruta anterior operativa y observar errores, latencia y antigüedad.
5. **Ampliar o volver atrás.** Aumentar el tráfico solo si se cumplen los criterios acordados; si fallan, volver a la lectura anterior y conservar evidencia para investigar.

Los porcentajes, umbrales y duración de cada fase deben elegirse con el producto y el equipo de operación. En un sistema real también habría que ensayar cómo mantener actualizada la ruta anterior durante la convivencia: un botón de rollback no sirve si la copia a la que volvemos lleva días sin recibir cambios.

La retirada definitiva de la ruta antigua es otra decisión, posterior al período de observación y a la comprobación de recuperación. Antes de extraer, sigue siendo válido concluir que el coste de transporte, observabilidad y soporte supera el beneficio esperado.

## Referencias

- [Martin Fowler: Strangler Fig](https://martinfowler.com/bliki/StranglerFigApplication.html).
- [AWS: patrón de migración Strangler Fig](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/strangler-fig.html).
- [Martin Fowler: receptor idempotente](https://martinfowler.com/articles/patterns-of-distributed-systems/idempotent-receiver.html).
