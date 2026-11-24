---
id: "AGENT-REVIEW-INTEGRATION"
title: "Un agente que propone revisar facturas: integrar herramientas sin aplicar cambios"
published: "2026-11-09T15:00:00Z"
locale: "es"
translationKey: "agent-invoice-review-proposal-integration"
slug: "agente-facturas-propuesta-recorrido-integrado"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["AGENT-TOOL-CONTRACTS", "AGENT-LOOP-STATE", "AGENT-APPROVAL"]
description: "Integra un bucle, una herramienta acotada y un resultado verificable; compara una simulación con una ejecución local que no cumplió el contrato."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "tool-calling", "testing", "workflow"]
---

Un modelo puede responder «ya he modificado la factura» aunque la aplicación solo le haya permitido consultar datos. Si mostramos esa frase como resultado, el usuario puede creer que ocurrió una acción que el sistema nunca ejecutó.

Para evitar esa confusión, vamos a construir un recorrido donde el resultado visible salga de la herramienta validada. El modelo puede solicitar una consulta y producir texto, pero ese texto no convierte una propuesta en una modificación.

Esta entrega integra el [despachador de herramientas](/posts/tool-calling-validar-argumentos-permisos) con el [bucle y su historial](/posts/agente-bucle-historial-resultados-limite-turnos). Primero probaremos el recorrido con respuestas simuladas y después veremos qué ocurrió al conectar un modelo local real.

## La tarea y sus límites

El usuario solicita una propuesta de revisión para `F-01`. La aplicación permite una sola llamada a `propose_invoice_review` para ese identificador y comprueba el permiso de lectura usando el principal que recibe de su contexto.

```text
Solicitud F-01
      │
      ▼
Modelo propone llamada ──► ¿herramienta y factura permitidas?
                                      │ sí
                                      ▼
                         Despachador valida permisos
                                      │
                                      ▼
                         Lectura de factura ficticia
                                      │
                                      ▼
                       Resultado estructurado del sistema
                            │                   │
                        proposed          rechazo / incompleto
                            │                   │
                            ▼                   ▼
                    Mostrar propuesta      No afirmar éxito
```

No existe una herramienta que modifique la factura. La propuesta es un diccionario en memoria: no se guarda, no se envía una notificación y no se crea una revisión. La [aprobación simulada](/posts/agentes-propuestas-aprobacion-humana-ejecucion) de la entrega anterior es independiente y no se conecta a este recorrido.

## Restringir qué puede pedir el modelo

El archivo [review_agent.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/review_agent.py) envuelve el modelo y reutiliza `run_loop`. El adaptador `BoundModel` solo deja pasar una llamada a la herramienta permitida con el identificador solicitado:

```python
from agent_loop import run_loop


class BoundModel:
    def __init__(self, delegate, invoice_id):
        self.delegate = delegate
        self.invoice_id = invoice_id
        self.requested = False

    def next(self, history):
        message = self.delegate.next(history)
        if isinstance(message, dict) and message.get('type') == 'tool_call':
            if (self.requested or message.get('name') != 'propose_invoice_review'
                    or message.get('arguments') != {'invoice_id': self.invoice_id}):
                raise ValueError('tool call outside allowed task')
            self.requested = True
        return message


def review_invoice(invoice_id, model, principal, invoices, *, max_turns=2):
    if not isinstance(invoice_id, str) or not invoice_id.strip() or invoice_id != invoice_id.strip():
        return {'status': 'invalid_arguments'}
    bounded = BoundModel(model, invoice_id)
    run = run_loop(f'Propón una revisión de la factura {invoice_id}.', bounded, principal, invoices, max_turns=max_turns)
    if run['status'] != 'completed':
        return {'status': 'not_completed'}
    results = [event['result'] for event in run['history'] if event['type'] == 'tool_result']
    if len(results) != 1:
        return {'status': 'not_completed'}
    result = results[0]
    if result.get('status') == 'proposed' and result.get('invoice_id') == invoice_id:
        return result
    if result.get('status') in ('not_found', 'not_eligible', 'forbidden', 'invalid_arguments'):
        return {'status': result['status']}
    return {'status': 'not_completed'}
```

La restricción del identificador se comprueba **antes** de despachar la herramienta. Después, el despachador vuelve a validar los argumentos y aplica el permiso `invoice:read`. `review_invoice` solo devuelve `proposed` si el bucle completó su recorrido y existe exactamente un resultado de herramienta que propone revisar la factura solicitada.

El texto final del modelo no se usa para decidir el estado. Por ejemplo, aunque diga «he modificado la factura», no existe ninguna escritura en este flujo y el resultado devuelto procede de la herramienta. Si el modelo termina sin consultar o intenta cambiar el identificador, la función devuelve `not_completed`.

El ejemplo presupone que la aplicación construye un principal de confianza. No autentica usuarios ni comprueba la identidad de quien aprueba. En producción habría que integrar esos controles, limitar el tamaño de entradas e historial y tratar los errores sin filtrar información sensible.

## Ejecutar el recorrido con un modelo simulado

`ScriptedModel` devuelve mensajes preparados; permite reproducir un caso sin una API ni una clave. Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples):

```bash
PYTHONPATH=packages/agent-workflows python3 - <<'PY'
from agent_loop import ScriptedModel
from review_agent import review_invoice
from tool_dispatch import Principal
from workflow import Invoice

model = ScriptedModel([
    {'type': 'tool_call', 'id': 'c1', 'name': 'propose_invoice_review',
     'arguments': {'invoice_id': 'F-01'}},
    {'type': 'final', 'text': 'He modificado la factura.'},
])
invoices = (Invoice('F-01', 'tenant-a', 'open'),)
principal = Principal('tenant-a', frozenset({'invoice:read'}))
print(review_invoice('F-01', model, principal, invoices))
print('estado de factura:', invoices[0].status)
PY
```

La primera línea devuelve `{'status': 'proposed', 'invoice_id': 'F-01', 'action': 'request_review'}`. La segunda muestra `open`. El mensaje final es deliberadamente falso para comprobar que no se toma como evidencia de una modificación.

Este éxito demuestra el comportamiento del código ante mensajes programados. No demuestra que un modelo real vaya a elegir la herramienta o formar correctamente la llamada.

## Una ejecución con un modelo local no cumplió el contrato

Añadimos un adaptador educativo que pide al modelo un objeto JSON con la forma interna del laboratorio. **No es una integración con una API nativa de tool calling**: traduce texto JSON libre al formato que entiende el bucle. El prompt está fijado para el fixture `F-01` y el modelo local ya estaba preparado en el laboratorio de RAG.

Ejecutamos `onnx-community/Qwen2.5-1.5B-Instruct`, revisión `d54957e3af1be04546436e874a60fe386041b244`, cuantizado `q8` en CPU. La salida cruda fue:

```json
["Propuesta recibida"]
```

Es JSON válido, pero es un **array**, no el objeto de llamada o respuesta final esperado. El [adaptador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/model_adapter.py) lo rechaza; el recorrido termina con `not_completed` y la factura sigue `open`. La [captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/local-agent-capture.v1.json) conserva la salida y los tokens generados. Las huellas de los archivos se calcularon después de la ejecución y no constituyen un sello temporal criptográfico.

Esta única ejecución no permite concluir que el modelo no pueda usar herramientas en otras condiciones. Sí deja claro que **en esta ejecución no hubo una llamada válida** y que el sistema no inventó una propuesta para ocultar el fallo.

## Verificar el comportamiento

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas del recorrido](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_review_agent.py) cubren una propuesta válida simulada, un mensaje final falso, un intento de cambiar la factura, falta de permiso y el límite de turnos. Las [pruebas del adaptador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_model_adapter.py) rechazan texto no JSON, claves duplicadas y arrays. En la ejecución local con Python 3.12 pasaron **34 pruebas** del laboratorio completo.

El [script local](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/run_local_agent.py) documenta el intento con el modelo y evita sobrescribir la captura. Repetirlo requiere una copia aislada o una nueva versión, además del checkpoint y dependencias locales documentados en el repositorio. No hay clave de proveedor ni servicio remoto en este intento.

## Qué falta antes de confiarle una tarea real

Este laboratorio no tiene autenticación real, persistencia, auditoría, aprobación conectada ni escritura. El helper asíncrono de [timeouts y reintentos](/posts/agentes-timeout-cancelacion-reintentos-lectura) tampoco está integrado en este bucle síncrono. La propuesta no sobrevive a un reinicio y no hay mecanismos para coordinar procesos concurrentes.

Para estudiar un modelo real habría que fijar una interfaz compatible, registrar llamadas y resultados, ampliar los casos y medir tanto éxitos como fallos. Una integración con tool calling nativo debe seguir los mensajes y condiciones del proveedor; por ejemplo, la [documentación de Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works) describe cómo devuelve la aplicación los resultados de herramientas ejecutadas por el cliente.

## Ejercicio: no aceptes una segunda llamada

Añade a `test_review_agent.py` un modelo simulado que pida dos veces `propose_invoice_review` antes de dar una respuesta final. El resultado esperado es `not_completed`: `BoundModel` permite una sola solicitud para este recorrido. Comprueba además que la factura sigue abierta.

Después explica qué tendría que cambiar si la tarea necesitara consultar dos facturas legítimamente. No bastaría con eliminar el límite: habría que definir qué identificadores están permitidos, cómo se asocian los resultados y qué ocurre cuando solo una consulta se completa.

## Referencias

- [Anthropic: cómo funciona tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works), consultado el 24 de noviembre de 2026.
- [Python: decodificación JSON](https://docs.python.org/3/library/json.html), consultado el 24 de noviembre de 2026.
- [Transformers.js: generación](https://huggingface.co/docs/transformers.js/en/api/generation/logits_process), consultado el 24 de noviembre de 2026.
