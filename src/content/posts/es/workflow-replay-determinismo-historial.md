---
id: P053-WORKFLOW-REPLAY
title: 'Replay de un workflow: por qué recuperar el estado exige repetir las mismas decisiones'
published: 2026-12-21T14:00:00Z
locale: es
translationKey: workflow-replay-deterministic-decisions
slug: workflow-replay-determinismo-historial
draft: true
status: draft
level: avanzado
prerequisites: [DIST-SAGAS]
description: 'Simula una reproducción de historial y observa qué ocurre cuando una decisión cambia durante la recuperación.'
author: 'Luis Ramírez Calle'
series: 'Arquitectura y sistemas distribuidos'
tags: [workflows, sagas, replay, recuperacion]
---

Un workflow reserva un pedido por la mañana y solicita un envío urgente. Horas después, otro worker necesita reconstruir su estado. Si vuelve a consultar el reloj del sistema y decide usar envío normal, el código ya no sigue la misma secuencia que quedó registrada.

La entrega sobre [sagas y compensaciones](/posts/sagas-compensaciones-workflows-duraderos) mostró una recuperación basada en estados persistidos. Aquí estudiaremos otra técnica: **reproducir la lógica de coordinación usando un historial de lo que ya ocurrió**. El ejemplo es un simulador local, no una ejecución de Temporal.

## Volver a ejecutar el coordinador no significa repetir todos los efectos

Un motor con replay puede recuperar una ejecución volviendo a ejecutar la lógica del workflow y entregándole los resultados que ya constan en su historial. Mientras reconstruye los pasos completados, no necesita volver a llamar a cada actividad externa para obtener esos resultados.

![Una ejecución inicial guarda el resultado de una actividad y el replay vuelve a leerlo del historial sin ejecutar de nuevo esa actividad](/assets/visuals/workflow-replay/history.svg)

Para que esa reconstrucción tenga sentido, el coordinador debe tomar decisiones compatibles con la historia. Si una decisión depende de un valor externo nuevo que no formaba parte de la historia, puede producir otro paso y la reproducción dejará de coincidir.

Temporal describe este mecanismo en su [documentación de workflows](https://docs.temporal.io/workflows) y distingue la lógica determinista de las actividades que interactúan con el exterior. Sus SDK ofrecen APIs específicas para tiempo y otras operaciones compatibles con replay. Los detalles de esas APIs dependen del SDK; este artículo no pretende implementarlas.

## Una decisión que cambia con la hora externa

El [simulador](https://github.com/luckys/luisrc/blob/posts-series/examples/workflow-replay/replay.py) registra pares de comandos y resultados ficticios. El primer workflow recibe una hora externa directamente:

```python
def nondeterministic_flow(engine, local_hour):
    engine.call('reserve', {'order': 'demo-1'})
    method = 'express' if local_hour < 12 else 'standard'
    engine.call(
        'ship_express' if method == 'express' else 'ship_standard',
        {'order': 'demo-1'},
    )
    engine.finish()
```

La ejecución inicial recibe las 09:00 y registra `reserve → ship_express`. Al reproducir esa misma historia con las 18:00, el código solicita `ship_standard`. El simulador esperaba `ship_express` y rechaza el replay.

El reloj es una entrada artificial pasada como argumento para controlar la prueba; no usamos el reloj real ni esperamos nueve horas. El fallo ilustra que un cambio de valor externo puede alterar la secuencia, no que todos los cambios de hora produzcan siempre un error.

## Registrar la información que gobierna la decisión

En la segunda variante, una actividad ficticia devuelve la modalidad. El simulador guarda su resultado en el historial y lo recupera durante replay:

```python
def recorded_decision_flow(engine):
    engine.call('reserve', {'order': 'demo-1'})
    method = engine.call('choose_shipping', {'order': 'demo-1'})
    engine.call('ship', {'method': method})
    engine.finish()
    return method
```

La actividad ficticia devuelve `express` en la ejecución inicial. Durante el replay, `choose_shipping` devuelve el valor guardado; el contador de llamadas a actividades permanece en cero. Guardar la decisión es una forma de explicar la idea, no una recomendación universal de convertir cada lectura de tiempo en una actividad. En un motor real hay que usar las APIs de tiempo, actividades y versionado del SDK correspondiente.

<iframe src="/assets/interactive/workflow-replay/explorer.html" title="Comparar una decisión no registrada con una decisión recuperada del historial" loading="lazy" width="100%" height="410" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/workflow-replay/explorer.html). Muestra resultados guardados del simulador; no consulta un servidor de workflows.

## El contrato del simulador no es el contrato de Temporal

El `Replayer` del ejemplo compara **nombre y argumentos** de cada llamada con los registrados. También rechaza una historia demasiado corta o con pasos sin consumir. Esta regla deliberadamente estricta facilita detectar cambios en los controles locales.

No hay que atribuir esa comparación exacta a Temporal. Su [documentación de definición de workflows](https://docs.temporal.io/workflow-definition) explica qué comandos deben coincidir y señala que cambiar argumentos de una actividad ya programada no provoca por sí solo un error de no determinismo: la actividad existente conserva los argumentos registrados. En cambio, un cambio que modifique los comandos esperados puede romper la compatibilidad con una historia existente.

El simulador reproduce una historia **completa** y se detiene si falta un paso. Un motor real también tiene que continuar desde el final de la historia disponible, persistir eventos, despachar tareas, gestionar fallos y manejar concurrencia. Nada de eso queda implementado por esta clase.

## Replay tampoco garantiza un efecto externo único

Que una actividad completada se reconstruya desde el historial durante replay no significa que una actividad nunca tenga más de un intento. Puede producir un efecto externo y fallar antes de que su resultado quede registrado; el motor puede volver a intentarla según su política. La [documentación de políticas de reintento de Temporal](https://docs.temporal.io/encyclopedia/retry-policies) describe esa responsabilidad.

Por eso una operación externa necesita un contrato propio: identidad estable, tratamiento de repeticiones y una forma de investigar resultados inciertos cuando sea posible. El [experimento de caída antes del ACK](/posts/colas-caida-efecto-antes-ack) demuestra una frontera local distinta: un incremento y su Inbox se confirman juntos, pero el ACK queda pendiente.

Al cambiar la lógica de un workflow que puede seguir abierto durante días, prueba la nueva versión contra historias representativas y usa el mecanismo de versionado previsto por el motor. La [guía de pruebas del SDK Python](https://docs.temporal.io/develop/python/best-practices/testing-suite) propone reproducir historiales como parte de las comprobaciones; la prueba local de este artículo no sustituye esa validación.

## Reproducir las pruebas

Desde la raíz del proyecto:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 examples/workflow-replay/replay.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/workflow-replay -v
node --test tests/workflow-replay.test.mjs
```

Las pruebas comprueban la divergencia entre tipos de paso, la reutilización del resultado registrado sin llamadas adicionales, historias incompletas o sobrantes y la comparación estricta de argumentos de este simulador. El visor usa el resultado de una nueva ejecución local.

No hay servidor Temporal, actividades de red, persistencia durable, temporizadores reales ni reintentos en este experimento. El historial se copia mediante JSON en memoria y las actividades son funciones ficticias. Estas limitaciones importan: el ejemplo ayuda a razonar sobre una regla de replay, pero no demuestra recuperación distribuida ni garantías de un proveedor.
