---
id: "LLMOPS-ROUTING"
title: "Routing y fallback de modelos: cómo elegir una alternativa sin saltarse los límites"
published: "2026-11-25T12:00:00Z"
locale: "es"
translationKey: "llmops-model-routing-fallback"
slug: "llmops-routing-fallback-modelos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLMOPS-TRACES", "LLMOPS-COSTS", "LLMOPS-CONTEXT-CACHE"]
description: "Diseña la selección de rutas y alternativas para aplicaciones con modelos teniendo en cuenta permisos, fallos, plazos y calidad."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "reliability", "ai-agents", "security"]
---

El modelo que usa un asistente deja de responder. Hay otro disponible, pero funciona en una región distinta y procesa los datos bajo condiciones diferentes. Cambiar automáticamente de uno a otro podría recuperar la respuesta y, al mismo tiempo, incumplir una restricción sobre los datos enviados.

En las entregas anteriores medimos [trazas](/posts/llmops-trazas-latencia-agentes), estimamos [costes](/posts/llmops-tokens-costes-presupuestos) y revisamos la [caché de contexto](/posts/llmops-cache-contexto-memoria-permisos). Ahora veremos cómo seleccionar una ruta y cuándo usar una alternativa sin perder de vista permisos, tiempo y calidad.

## Qué hacen routing y fallback

**Routing** es la selección de una ruta para una petición. Una ruta puede identificar un modelo, un proveedor, una región y una configuración concreta. La elección puede depender de las capacidades necesarias, de la clasificación de los datos o del presupuesto.

**Fallback** es la alternativa que se intenta cuando la ruta elegida no puede completar la operación bajo ciertas condiciones. Puede ser otro modelo, una respuesta limitada o devolver un error para que el usuario vuelva a intentarlo. Un fallback no tiene por qué significar enviar los mismos datos a otro proveedor.

```text
Petición ──► filtrar rutas permitidas ──► elegir ruta principal
                                                │
                             ┌──────────────────┴─────────────────┐
                             ▼                                    ▼
                       respuesta recibida                  fallo clasificado
                             │                                    │
                    validar contrato                    ¿admite alternativa?
                             │                          │ sí                │ no
                             ▼                          ▼                   ▼
                   continuar o rechazar       ruta permitida de reserva   detener
```

Primero se aplican las restricciones obligatorias. Después se puede ordenar el conjunto restante por coste estimado, latencia o calidad observada. Si ninguna ruta cumple las condiciones, la decisión segura es no enviar la petición y explicar que no se puede completar.

## Elegir una ruta requiere más que comparar precios

Una configuración que parece barata puede no admitir el formato o las herramientas necesarios. Una ruta rápida puede tener una calidad insuficiente para una tarea concreta. Y una alternativa técnicamente compatible puede no estar aprobada para una categoría de datos.

| Pregunta | Ejemplo de condición |
| --- | --- |
| ¿Puede recibir estos datos? | Proveedor, región, contrato y clasificación permitidos. |
| ¿Puede hacer la tarea? | Tamaño de contexto y capacidades requeridas. |
| ¿Se ha evaluado para este caso? | Calidad y errores en un conjunto representativo. |
| ¿Cabe en el presupuesto? | Coste estimado, llamadas adicionales y límites vigentes. |
| ¿Queda tiempo suficiente? | Deadline total y tiempo necesario para validar el resultado. |

No basta con declarar que una ruta soporta una función: hay que comprobar la configuración efectiva y revisar periódicamente las condiciones del servicio. También hay que evaluar la calidad con tareas reales o representativas, sin asumir que todos los modelos interpretan igual el mismo prompt.

## Un fallo de transporte no equivale a una respuesta incorrecta

Una indisponibilidad temporal puede justificar un intento alternativo si se cumplen las políticas y queda tiempo. En cambio, repetir una petición inválida sin corregirla suele reproducir el error. Un resultado que no cumple un esquema requiere otra decisión: puede rechazarse, repararse mediante un flujo controlado o volver a generarse si el presupuesto lo permite.

Una respuesta que cumple el esquema todavía puede contener datos incorrectos. La validación sintáctica no sustituye la evaluación del contenido ni una comprobación contra fuentes fiables cuando la tarea la requiere.

Un **timeout** también tiene una ambigüedad importante: que el cliente deje de esperar no demuestra que el servidor haya dejado de trabajar. Puede existir consumo facturable o una respuesta tardía. Si el flujo incluye herramientas con efectos externos, repetir la operación puede duplicar esos efectos. Diseña idempotencia y reconciliación para cada operación antes de introducir reintentos; una clave por sí sola no garantiza que un servicio remoto la respete.

La [guía de Microsoft sobre fallos transitorios](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/handle-transient-faults) describe límites de reintento, backoff y aleatorización para evitar sobrecargar un servicio que se recupera. Los reintentos de SDKs y aplicaciones deben coordinarse: si cada capa reintenta por su cuenta, el número de llamadas puede multiplicarse.

## Laboratorio: selección con resultados simulados

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations) incluye este ejercicio. La ruta se filtra por región, clasificación y formato declarado. Los resultados están prefijados: **no se llama a un modelo ni se envían datos**.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Candidate:
    name: str
    region: str
    allowed_classes: frozenset[str]
    supports_format: bool


@dataclass(frozen=True)
class Request:
    required_region: str
    data_class: str
    needs_format: bool


def compatible(request, candidate):
    return (candidate.region == request.required_region
            and request.data_class in candidate.allowed_classes
            and (not request.needs_format or candidate.supports_format))


def choose_route(request, candidates):
    return next((candidate for candidate in candidates if compatible(request, candidate)), None)


def simulate(request, candidates, outcomes):
    attempts = []
    eligible = [candidate for candidate in candidates if compatible(request, candidate)]
    for index, candidate in enumerate(eligible):
        if index >= len(outcomes) or outcomes[index] not in {'ok', 'unavailable', 'invalid_request'}:
            raise ValueError('missing or unsupported simulated outcome')
        attempts.append(candidate.name)
        outcome = outcomes[index]
        if outcome != 'unavailable':
            return {'status': outcome, 'attempts': attempts}
    return {'status': 'unavailable', 'attempts': attempts}
```

Si la primera ruta compatible devuelve el resultado ficticio `unavailable`, se prueba la siguiente ruta compatible. Si devuelve `invalid_request`, la simulación se detiene. Cuando no hay candidatos compatibles, devuelve `unavailable` sin intentos. En una aplicación real puede ser útil distinguir ese último caso para diagnosticar una configuración sin rutas válidas.

La clase `Request` contiene restricciones suministradas al ejercicio. No autentica al usuario ni determina la clasificación real de los datos; tampoco aplica una política legal o contractual. El indicador `supports_format` es una declaración, no una prueba de que una respuesta concreta cumpla el contrato. El ejemplo no implementa plazos, presupuestos, llamadas ni circuit breakers.

Ejecuta las pruebas desde la raíz del repositorio:

```bash
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

Las pruebas comprueban, entre otros casos, que una ruta de otra región no se use como reserva y que un error de petición inválida no active el fallback. Modifica una región en la prueba y predice cuántas rutas se intentarán antes de ejecutarla.

## Cómo observar y evaluar la alternativa

Registra la ruta elegida, el resultado de cada intento, sus duraciones y el motivo general de la decisión, sin copiar por defecto el contenido del prompt ni datos personales. Relaciona esos eventos mediante una traza para ver cuánto tiempo y cuántas llamadas añadió el fallback.

Mide por separado la tasa de uso de la alternativa, la tasa de éxito, la calidad evaluada y el coste por resultado útil. Si la alternativa responde más a menudo pero produce más errores de negocio, la disponibilidad aparente no cuenta toda la historia. Compara ambas rutas sobre el mismo conjunto de tareas y documenta sus diferencias.

Como siguiente paso, define una política para una tarea concreta: qué datos puede recibir cada ruta, qué errores permiten fallback, cuál es el deadline total y qué ocurre si ninguna opción está disponible. Después prueba el flujo con fallos inyectados y comprueba que las restricciones sigan vigentes durante la degradación.
