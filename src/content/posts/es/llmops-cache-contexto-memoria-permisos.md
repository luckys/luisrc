---
id: "LLMOPS-CONTEXT-CACHE"
title: "Caché de contexto en aplicaciones con LLM: qué reutilizar y cuándo invalidarlo"
published: "2026-11-24T15:00:00Z"
locale: "es"
translationKey: "llmops-context-cache-memory-permissions"
slug: "llmops-cache-contexto-memoria-permisos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLMOPS-TRACES", "LLMOPS-COSTS"]
description: "Distingue caché de prompt, caché de respuestas y memoria de conversación, y explora sus límites de permisos y caducidad."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "cache", "security", "ai-agents"]
---

Un asistente consulta varias veces el mismo manual para responder preguntas distintas. Reutilizar parte del contexto puede ahorrar trabajo, pero aparece una pregunta: ¿qué ocurre si cambia el manual o si otra persona no tiene permiso para leerlo?

En la [entrega sobre tokens y costes](/posts/llmops-tokens-costes-presupuestos) vimos que algunos proveedores distinguen la entrada cacheada. Aquí separaremos tres tipos de información que a menudo se llaman «memoria» o «caché», y construiremos una simulación para entender sus límites.

## Caché de prompt, caché de respuesta y memoria no son lo mismo

| Mecanismo | Qué se reutiliza | Pregunta que hay que resolver |
| --- | --- | --- |
| **Prompt caching** | Trabajo asociado a una parte repetida del contexto, según el proveedor. | ¿Qué contenido coincide y bajo qué reglas caduca? |
| **Caché de respuestas** | Una respuesta generada previamente. | ¿Sigue siendo válida para esta pregunta, usuario y versión de datos? |
| **Memoria de conversación** | Información seleccionada de intercambios anteriores para futuras peticiones. | ¿Qué se conserva, durante cuánto tiempo y con qué permisos? |

La caché de prompt no implica necesariamente devolver la misma respuesta. La caché de respuestas, en cambio, puede evitar llamar al modelo y devolver una salida anterior; esto también congela sus posibles errores y la información que conocía al generarla.

La memoria puede almacenarse en una base de datos, un resumen o cualquier otro mecanismo. Una caché puede guardar temporalmente una copia de esa memoria, pero no define por sí sola qué debe recordar el asistente ni cuándo debe olvidar algo.

## Cómo se reutiliza un prefijo

Algunos proveedores pueden reutilizar el procesamiento de un prefijo de entrada que aparece en varias peticiones. Considera este esquema conceptual:

```text
Petición A: [instrucciones + manual v1] + pregunta A
                  │
                  └── trabajo reutilizable, si el servicio lo admite

Petición B: [instrucciones + manual v1] + pregunta B
                  │                         │
                  └── posible cache hit     └── entrada nueva
```

La coincidencia no garantiza un hit. Pueden existir umbrales, caducidad, expulsión, reglas de formato y diferencias entre modelos. Por ejemplo, [Google Cloud documenta](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/context-cache/context-cache-overview) mecanismos implícitos y explícitos, además de condiciones específicas para sus servicios. Consulta la documentación vigente del proveedor concreto antes de diseñar el flujo o calcular ahorros.

Cambiar el orden de un prompt para favorecer la reutilización puede modificar su comportamiento. Comprueba calidad y seguridad con una evaluación representativa, además de medir tokens cacheados, latencia y coste. Un hit de caché no demuestra que la respuesta sea correcta ni que el ahorro neto compense los demás cargos.

## La clave debe reflejar el ámbito de reutilización

Supongamos que nuestra aplicación mantiene su propia caché de un fragmento de contexto. El manual pertenece a una organización y solo algunas sesiones pueden acceder. Una clave basada únicamente en `manual-1` podría devolver el fragmento en una sesión incorrecta.

```text
identidad y autorización ──► elegir ámbito permitido
                                  │
                                  ▼
clave = organización + sesión + modelo + versión de prompt + revisión
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
                coincidencia               no coincide
                    │                           │
              comprobar TTL               construir de nuevo
```

La clave es un mecanismo de separación, no una comprobación de identidad. Si un atacante puede elegir libremente el identificador de otra sesión, añadir ese identificador a una clave no impide el acceso. La aplicación debe obtener la identidad y el ámbito desde fuentes confiables, comprobar permisos actuales antes de servir datos y restringir quién puede acceder al almacenamiento.

Además, una clave correcta hoy puede dejar de serlo mañana: el usuario puede perder acceso o la política de clasificación del documento puede cambiar. Los [límites de permisos y versiones en caché RAG](/posts/rag-cache-ambito-permisos-revisiones-ttl) profundizan en este problema. La propia documentación de [Google Cloud](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/context-cache/context-cache-overview) recomienda ajustar el ámbito de los datos cacheados a las sesiones y permisos cuando hay agentes y varios usuarios.

## TTL y versiones responden a problemas diferentes

El **TTL** limita durante cuánto tiempo una entrada se considera válida. No detecta un cambio que ocurre antes de su vencimiento. Si la revisión del documento cambia al minuto y el TTL es de una hora, el valor anterior podría seguir disponible durante ese intervalo.

Una versión o revisión en la clave permite solicitar una entrada distinta cuando cambia el recurso, siempre que la aplicación obtenga la revisión actual de una fuente confiable. También se puede invalidar una entrada cuando se recibe el evento de cambio. En un sistema distribuido habrá que considerar eventos perdidos o retrasados, lecturas concurrentes y cómo limpiar copias antiguas.

Caducar tampoco equivale necesariamente a borrar físicamente de inmediato. Las garantías de eliminación, retención y copias dependen del almacenamiento o proveedor utilizado.

## Laboratorio: una caché en memoria

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations) contiene este ejercicio. Las entradas y el reloj son ficticios; no hay modelo, proveedor ni datos reales.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Key:
    tenant: str
    session: str
    model: str
    prompt_version: str
    document_revision: str


class ContextCache:
    def __init__(self, ttl):
        if ttl <= 0:
            raise ValueError('ttl must be positive')
        self.ttl = ttl
        self.entries = {}

    def put(self, key, value, now):
        self.entries[key] = (value, now + self.ttl)

    def get(self, key, now):
        entry = self.entries.get(key)
        if entry is None:
            return None
        value, expires_at = entry
        if now >= expires_at:
            del self.entries[key]
            return None
        return value

    def invalidate(self, key):
        self.entries.pop(key, None)
```

Una entrada guardada en `now=0` con `ttl=10` se puede recuperar en `now=9` y deja de estar disponible en `now=10`. Las pruebas también cambian, uno a uno, la organización, la sesión, el modelo y las versiones para comprobar que no se recupera esa misma entrada. Ejecuta desde la raíz del repositorio:

```bash
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

Este diccionario no implementa autenticación, autorización, cifrado ni control de concurrencia. Solo elimina una entrada caducada cuando se consulta, por lo que puede conservar otras en memoria. El reloj lo proporciona quien llama. Es una herramienta para probar ideas, no una caché para desplegar.

## Qué medir antes de activar una caché

Compara peticiones representativas con y sin caché, manteniendo constantes el conjunto de tareas y la configuración. Observa la proporción de hits, los tokens realmente contabilizados por el proveedor, los tiempos y el coste completo, incluidos almacenamiento o escrituras si se cobran. Revisa también la calidad, la tasa de errores y si los resultados usan la versión esperada de los documentos.

Antes de reutilizar un contexto que incluya información privada, identifica quién puede acceder a él, cómo se revoca ese acceso y qué datos conserva cada servicio. Como ejercicio, añade al laboratorio una prueba en la que cambie la revisión antes de que venza el TTL: la clave antigua seguirá existiendo, pero una consulta con la revisión nueva no debería recuperarla. Después piensa cómo obtendrías esa revisión actual y quién se encargaría de borrar la entrada anterior.
