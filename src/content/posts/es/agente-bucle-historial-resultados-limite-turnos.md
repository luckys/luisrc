---
id: "AGENT-LOOP-STATE"
title: "El bucle de un agente: historial, resultados de herramientas y límite de turnos"
published: "2026-11-09T12:00:00Z"
locale: "es"
translationKey: "agent-loop-history-tool-results-turn-limit"
slug: "agente-bucle-historial-resultados-limite-turnos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["AGENT-TOOL-CONTRACTS"]
description: "Construye un bucle simulado que relaciona llamadas y resultados, registra su historial y se detiene tras un número definido de turnos."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "tool-calling", "state", "workflow"]
---

Un asistente pide consultar una factura. La aplicación ejecuta la herramienta, pero vuelve a preguntar al modelo sin incluir el resultado. El modelo no sabe qué ocurrió: puede repetir la consulta, inventar una respuesta o pedir otra herramienta innecesaria.

Un bucle de agente necesita conservar qué solicitó el modelo, qué ejecutó la aplicación y qué resultado recibió. También necesita una condición de parada para que una secuencia de solicitudes no se prolongue indefinidamente.

En la [entrega anterior](/posts/tool-calling-validar-argumentos-permisos) validamos una herramienta de facturas. Ahora construiremos un bucle pequeño con respuestas simuladas, identificadores de llamada y un máximo de turnos. El laboratorio no contacta con un proveedor de modelos ni ejecuta escrituras.

## Qué información debe circular en el bucle

Para una solicitud de revisión, una secuencia posible es:

```text
Usuario        Modelo simulado        Aplicación y herramienta
   │                  │                         │
   │ «Revisa F-01»    │                         │
   ├─────────────────►│                         │
   │                  │ tool_call id=c1         │
   │                  ├────────────────────────►│
   │                  │                         │ validar + consultar
   │                  │ tool_result call_id=c1  │
   │                  │◄────────────────────────┤
   │                  │                         │
   │                  │ respuesta final         │
   │◄─────────────────┤                         │
```

La llamada lleva un identificador `c1`; el resultado lleva el mismo identificador en `call_id`. Así podemos relacionar solicitud y resultado. El historial de nuestro ejemplo guarda ambos como eventos separados, junto con el mensaje inicial y una eventual respuesta final.

Los nombres de eventos de este artículo son propios del laboratorio. Las API reales tienen sus propios formatos. Por ejemplo, en las [herramientas de cliente de Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls), cada bloque `tool_use` tiene un identificador que se relaciona con el `tool_result` correspondiente. El adaptador de una aplicación debe respetar el protocolo concreto del proveedor.

## Estado, historial y respuesta final son cosas distintas

El **historial** registra lo que pasó durante la interacción. El **estado de la aplicación** incluye además información que no tiene por qué enviarse al modelo, como la identidad autenticada, los permisos y el presupuesto restante. En nuestro ejemplo el principal se entrega al despachador desde fuera del mensaje del modelo.

La respuesta final es texto generado por el modelo simulado. El bucle la guarda, pero no verifica si describe fielmente el resultado de la herramienta. Por eso una aplicación real no debería tratar una frase como «la factura ya fue modificada» como prueba de una escritura: necesita consultar el resultado de la operación correspondiente.

El historial también puede contener datos privados o instrucciones presentes en documentos. Antes de persistirlo o enviarlo a un proveedor hay que decidir qué datos son necesarios, quién puede acceder a ellos y cuánto tiempo deben conservarse. Este laboratorio mantiene el historial solo en memoria y no implementa una política de retención.

## Implementar el bucle con respuestas simuladas

El archivo [agent_loop.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/agent_loop.py) usa `ScriptedModel`: una lista de respuestas preparadas para poder comprobar el flujo sin depender de un LLM. El despachador es el de la [entrega anterior](/posts/tool-calling-validar-argumentos-permisos).

```python
from copy import deepcopy
from tool_dispatch import dispatch


class ScriptedModel:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = 0

    def next(self, history):
        if self.calls >= len(self.replies):
            raise RuntimeError('script exhausted')
        reply = deepcopy(self.replies[self.calls])
        self.calls += 1
        return reply


def run_loop(user_text, model, principal, invoices, *, max_turns):
    if type(max_turns) is not int or max_turns < 1:
        raise ValueError('max_turns must be a positive integer')
    history = [{'type': 'user', 'text': user_text}]
    seen = set()
    for _ in range(max_turns):
        try:
            message = model.next(deepcopy(history))
        except Exception:
            return {'status': 'model_error', 'history': history}
        if not isinstance(message, dict):
            return {'status': 'protocol_error', 'history': history}
        if message.get('type') == 'final':
            if set(message) != {'type', 'text'} or not isinstance(message['text'], str):
                return {'status': 'protocol_error', 'history': history}
            history.append(deepcopy(message))
            return {'status': 'completed', 'history': history}
        if (message.get('type') != 'tool_call'
                or set(message) != {'type', 'id', 'name', 'arguments'}
                or not isinstance(message['id'], str) or not message['id'].strip()
                or not isinstance(message['name'], str) or not message['name'].strip()
                or message['id'] in seen):
            return {'status': 'protocol_error', 'history': history}
        seen.add(message['id'])
        history.append(deepcopy(message))
        result = dispatch(message['name'], message['arguments'], principal, invoices)
        history.append({'type': 'tool_result', 'call_id': message['id'], 'result': result})
    return {'status': 'turn_limit', 'history': history}
```

El bucle acepta una llamada por turno en este protocolo simplificado. Comprueba la forma del mensaje y rechaza un identificador repetido **antes** de volver a despachar la herramienta. Después añade al historial el resultado, incluso si el despachador devuelve `invalid_arguments` o `forbidden`.

`max_turns` cuenta cada petición al modelo, incluida la que produce una respuesta final. Si el último turno permitido produce una llamada de herramienta, el bucle registra su resultado y termina con `turn_limit`: no hace una llamada adicional para pedir una respuesta final. En producción puede elegirse otra política, siempre que el límite y el estado devuelto queden claros.

La copia del historial evita que el modelo simulado modifique directamente la lista que guarda el bucle. No es una frontera de seguridad para un proceso externo ni sustituye la validación de mensajes recibidos por red.

## Ejecutar el caso de factura

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-workflows python3 - <<'PY'
from agent_loop import ScriptedModel, run_loop
from tool_dispatch import Principal
from workflow import Invoice

model = ScriptedModel([
    {'type': 'tool_call', 'id': 'c1', 'name': 'propose_invoice_review',
     'arguments': {'invoice_id': 'F-01'}},
    {'type': 'final', 'text': 'Hay una propuesta para solicitar revisión.'},
])
principal = Principal('tenant-a', frozenset({'invoice:read'}))
invoices = (Invoice('F-01', 'tenant-a', 'open'),)
result = run_loop('Revisa F-01', model, principal, invoices, max_turns=2)
for event in result['history']:
    print(event)
print('estado:', result['status'])
PY
```

La salida contiene, en orden, el mensaje del usuario, la llamada `c1`, un `tool_result` para `c1` con estado `proposed` y el texto final. El estado del bucle es `completed`. La factura conserva su estado `open`: la herramienta solo genera una propuesta.

## Qué ocurre ante un error o un ID repetido

Un argumento adicional como `tenant_id` pasa al despachador, que lo rechaza. El bucle incorpora ese rechazo como resultado de la llamada; el siguiente turno simulado puede responder teniendo en cuenta que no hubo propuesta. Un mensaje con una forma desconocida termina en `protocol_error`.

Si el modelo devuelve dos veces el mismo ID durante la ejecución, el bucle termina con `protocol_error` y no despacha la segunda solicitud. Esta protección solo vive en la variable `seen` de esa ejecución. No evita una repetición después de reiniciar el proceso, no guarda una clave de idempotencia y no ofrece una garantía de ejecución única frente a fallos.

Si `model.next` lanza una excepción, el ejemplo devuelve `model_error` sin incluir el detalle de la excepción en la respuesta. No implementa reintentos ni clasificación de errores. Tampoco captura fallos inesperados de `dispatch`; si se producen, la excepción se propaga. Un sistema real necesita definir cómo registrar, comunicar y recuperar ambos tipos de fallo sin exponer información sensible.

## Comprobar los límites con pruebas

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas del bucle](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_agent_loop.py) verifican la correlación de `c1`, una parada sin turno adicional, un ID duplicado, la devolución de un rechazo y mensajes inválidos. En la ejecución local con Python 3.12 pasaron **16 pruebas** del laboratorio completo.

Estas comprobaciones no cubren múltiples herramientas en una sola respuesta, ejecución paralela, persistencia, reinicios, cancelación, timeouts ni un adaptador real de proveedor. Si se añaden, deben diseñarse y probarse por separado. Un número máximo de turnos tampoco limita por sí solo el tiempo de una llamada bloqueada o el tamaño del historial.

## Ejercicio: termina sin llamar a la herramienta

Crea un `ScriptedModel` cuya primera respuesta sea `{'type': 'final', 'text': 'Necesito un identificador de factura.'}`. Ejecuta el bucle con `max_turns=1`.

El resultado esperado es `completed` con dos eventos en el historial: usuario y respuesta final, sin ningún `tool_result`. Amplía la prueba existente para comprobar que tampoco cambia la factura, y explica por qué no sería correcto registrar una consulta que nunca ocurrió.

La siguiente entrega tratará límites de tiempo, cancelación y reintentos: detener el número de turnos es útil, pero no resuelve qué hacer cuando una llamada a una herramienta no responde.

## Referencias

- [Anthropic: manejar llamadas a herramientas](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls), consultado el 24 de noviembre de 2026.
- [Anthropic: cómo funciona tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works), consultado el 24 de noviembre de 2026.
- [Python: `copy.deepcopy`](https://docs.python.org/3/library/copy.html), consultado el 24 de noviembre de 2026.
