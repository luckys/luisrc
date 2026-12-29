---
id: "P169-PRODUCT-METRICS"
title: "Métricas de producto: eventos, funnels y cohortes sin perder el contexto"
published: "2026-12-07T13:00:00Z"
locale: "es"
translationKey: "product-metrics-events-funnels-cohorts"
slug: "metricas-producto-eventos-funnels-cohortes"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P083", "P168-PRODUCT-PROBLEM"]
description: "Instrumenta un onboarding ficticio y aprende a interpretar activación, conversión y retención con datos fiables."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["producto", "metricas", "analytics", "instrumentacion"]
---

Un equipo cambia el onboarding y observa que más personas hacen clic en «Continuar». ¿Ha mejorado la experiencia? Todavía no lo sabemos: puede que el clic no conduzca a un resultado útil, o que el evento se envíe dos veces.

En la [entrega anterior](/posts/problema-negocio-requisitos-tecnicos-verificables) convertimos un problema ambiguo en preguntas y requisitos. Ahora vamos a definir qué eventos necesitamos para responder a una de esas preguntas y qué precauciones hacen falta antes de interpretar el resultado.

## De la pregunta al evento

Imaginemos una aplicación de proyectos. Queremos saber cuántas personas que comienzan el onboarding guardan su perfil y crean su primer proyecto en las siguientes 24 horas. Es una pregunta concreta sobre una población y una ventana; no demuestra por sí sola que el producto aporte valor a largo plazo.

Un **evento** registra algo ocurrido, no solo que se ha mostrado un botón. Para esta pregunta proponemos tres:

| Evento | Cuándo se emite | Qué representa |
| --- | --- | --- |
| `onboarding_started` | Se inicia el recorrido. | Entrada al funnel. |
| `profile_saved` | El guardado del perfil se confirma. | Se completó el paso de perfil. |
| `first_project_created` | Se confirma la creación del primer proyecto. | Una posible señal de activación. |

Un clic en «Crear» y la confirmación de que el proyecto existe son hechos distintos. Si medimos el clic como si fuera una creación, contabilizaremos también solicitudes que fallaron. Las propiedades necesarias, el origen de cada evento y la responsabilidad de emitirlo forman parte de un **tracking plan** compartido entre producto, ingeniería y análisis.

Un contrato puede incluir identificador del evento, identificador pseudónimo de usuario cuando corresponda, nombre, versión del esquema, momento del hecho y fuente. Recoger solo lo necesario, limitar el acceso y definir retención y tratamiento de consentimientos son decisiones previas a enviar información a una plataforma. Un identificador pseudónimo puede seguir siendo dato personal según el contexto.

## Qué nos dice un funnel

Un **funnel** cuenta cuántas unidades avanzan por una secuencia definida. En nuestro ejemplo la unidad es una persona identificada, los pasos deben ocurrir en orden y el último debe llegar dentro de 24 horas desde el primer inicio:

```text
inicio del onboarding → perfil guardado → primer proyecto creado
       4 personas            3 personas             2 personas
```

La conversión total del ejemplo es `2/4 = 50 %`; entre quienes guardaron el perfil, `2/3 ≈ 66,7 %` llegaron al último paso. Cambiar el denominador cambia la pregunta. También hay que decidir cómo contar reinicios, eventos simultáneos, distintos dispositivos y pasos repetidos. Las herramientas ofrecen opciones diferentes; la [documentación de Amplitude sobre funnels](https://amplitude.com/docs/analytics/charts/funnel-analysis/funnel-analysis-how-amplitude-computes) muestra por qué el orden elegido importa.

Una caída entre pasos indica dónde investigar, no necesariamente por qué alguien abandonó. Puede existir una dificultad de uso, un error técnico o un evento que no se registró. Combina el análisis con entrevistas, soporte y observabilidad, respetando la privacidad de quienes usan el producto.

## Cohortes, activación y retención

Una **cohorte** agrupa personas por una condición y un periodo, por ejemplo quienes comenzaron el onboarding la misma semana. Así se pueden comparar cohortes que tuvieron una oportunidad similar de completar el recorrido. Antes de mostrar la conversión a 24 horas, hay que dejar que transcurra esa ventana para cada persona o excluir las cohortes todavía incompletas según una regla explícita.

La **activación** es una acción que el equipo elige como posible señal de que una persona ha llegado a experimentar valor. En nuestro ejemplo usamos la creación del primer proyecto, pero debería contrastarse con investigación y comportamiento posterior. Crear algo por obligación no demuestra que haya sido útil.

La **retención** pregunta si una cohorte vuelve a realizar una acción definida después de un tiempo. Por ejemplo, podríamos medir qué proporción de quienes iniciaron el onboarding vuelve a abrir un proyecto entre las 24 y las 48 horas posteriores al inicio. Hay que definir la acción, el intervalo, la zona horaria si se usan días naturales y el tratamiento de cuentas eliminadas o identidades cambiadas. Las personas sin tiempo suficiente de observación no deben contarse automáticamente como no retenidas.

Conversión, activación y retención responden a preguntas distintas. Una mejora en la primera puede coincidir con una caída en la última; ninguna de ellas explica por sí sola la satisfacción del usuario.

## Laboratorio: instrumentar un onboarding ficticio

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/onboarding-metrics) usa eventos en memoria de cuatro usuarios ficticios. Esta función representa el punto donde una aplicación registraría un hecho confirmado:

```python
def emit(sink, event_id, user_id, event, minute):
    sink.append({
        "event_id": event_id,
        "user_id": user_id,
        "event": event,
        "minute": minute,
    })
```

La implementación completa valida los campos y reconoce solo los tres eventos del ejemplo. Un envío repetido con el mismo `event_id` y contenido se cuenta una vez; si el identificador coincide pero el contenido cambia, el cálculo falla para que alguien investigue. La muestra contiene diez registros enviados y nueve eventos únicos.

| Paso | Personas alcanzadas | Proporción sobre los cuatro inicios |
| --- | ---: | ---: |
| Inician onboarding | 4 | 100 % |
| Guardan perfil en orden | 3 | 75 % |
| Crean proyecto en orden | 2 | 50 % |

El cálculo usa el primer inicio de cada persona, permite hasta 1.440 minutos inclusive y cuenta cada paso como máximo una vez por usuario. Las pruebas comprueban un duplicado conflictivo, un evento fuera de orden, un proyecto creado fuera de ventana y la ausencia de inicios. El resultado es reproducible con `python3`, sin instalar dependencias.

Es una instrumentación local, no un despliegue de analítica: no hay transporte, persistencia ni datos reales. Los tiempos son minutos sintéticos y, en caso de empate, el código ordena por identificador como convención didáctica. Ese orden no demuestra qué ocurrió primero en una aplicación real. El ejemplo tampoco calcula retención.

### Un cambio en el gráfico puede ser un cambio en la captura

Partimos de las mismas acciones ficticias y alteramos solo los registros que recibe el cálculo. En un escenario quitamos el evento de creación del usuario `b`; en otro añadimos una copia de ese evento con **un identificador nuevo**, como podría suceder si un reintento generara otra clave:

| Registros recibidos | Eventos únicos por ID | Creaciones contadas | Conversión del funnel |
| --- | ---: | ---: | ---: |
| Muestra completa | 9 | 2 | 50 % |
| Falta el evento de `b` | 8 | 1 | 25 % |
| Copia de `b` con otro ID | 10 | 2 | 50 % |

En el primer cambio el gráfico parece indicar menos activaciones, aunque hemos definido que la acción del usuario ocurrió: lo que falta es su registro. En el segundo, el contador de eventos únicos aumenta, pero el funnel sigue contando una vez a cada persona. Una métrica basada en el volumen bruto de eventos podría verse afectada aunque esta conversión no cambie.

```bash
python3 packages/onboarding-metrics/quality_scenarios.py
python3 -m unittest discover -s packages/onboarding-metrics -p test_quality_scenarios.py -v
```

Eliminar duplicados por ID solo funciona si las copias de un mismo evento reutilizan el identificador de acuerdo con el contrato del sistema receptor; la [documentación de Amplitude](https://amplitude.com/docs/data/data-assistant-user-solutions/event-identifiers-audit) describe su propio criterio. Las reglas de deduplicación, identidad y ventana varían según la herramienta. El laboratorio elimina y copia eventos en memoria: no mide pérdidas reales de red ni demuestra que podamos distinguirlas de un abandono sin contrastar otra fuente.

## Guardrails: qué no queremos empeorar

Una **guardrail metric** vigila un efecto que la mejora principal no debería deteriorar más allá de un límite acordado. Si buscamos aumentar la creación de proyectos, podríamos seguir también errores al guardarlos, tiempo de respuesta o solicitudes de ayuda. El límite, la población y la ventana deben definirse antes de comparar versiones.

Por ejemplo, una conversión mayor junto con un aumento importante de errores puede indicar que el nuevo flujo necesita revisión. El umbral no elimina la necesidad de investigar: las métricas tienen incertidumbre y pueden verse afectadas por cambios en tráfico o instrumentación.

## Comprueba la calidad antes de confiar en el gráfico

Un evento perdido parece un abandono. Un evento duplicado puede inflar recuentos; una identidad distinta en dos dispositivos puede partir el recorrido; un reloj incorrecto o una llegada tardía puede alterar el orden. Las correcciones históricas y cambios de esquema también pueden modificar informes ya publicados.

Para detectar estos problemas, documenta el contrato, valida eventos de prueba, mide volumen y duplicados, compara con una fuente de referencia cuando exista y define una política para eventos tardíos. Registra la versión del esquema y revisa cambios de instrumentación junto con cambios del producto. El conteo de eventos recibido no demuestra por sí solo que todos los eventos esperados se hayan capturado.

El [código y sus pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/onboarding-metrics) permiten modificar los eventos y comprobar cómo cambia el funnel. La siguiente entrega desarrolla [la retención por cohortes y los eventos tardíos](/posts/retencion-cohortes-ventanas-eventos-tardios). Después usaremos estas definiciones para [diseñar una comparación entre variantes](/posts/experimentos-ab-asignacion-muestra-resultados) sin confundir correlación con efecto causal.
