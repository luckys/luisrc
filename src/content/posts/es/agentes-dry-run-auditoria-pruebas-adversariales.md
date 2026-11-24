---
id: "AGENT-DRY-RUN"
title: "Dry run en agentes de IA: simular acciones y comprobar sus límites"
published: "2026-11-24T12:00:00Z"
locale: "es"
translationKey: "agent-dry-run-audit-adversarial-tests"
slug: "agentes-dry-run-auditoria-pruebas-adversariales"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["AGENT-EGRESS-PREVIEW", "AGENT-APPROVAL-SCOPE"]
description: "Combina una vista previa y una aprobación simulada para estudiar dry runs, registros y pruebas adversariales sin ejecutar acciones reales."
author: "Luis Ramírez Calle"
series: "Seguridad de agentes: instrucciones, permisos y supervisión"
tags: ["ai-agents", "security", "testing", "audit"]
---

Un agente propone enviar el resumen de una factura. Antes de concederle acceso al correo, el equipo quiere saber qué habría intentado enviar, a quién y bajo qué condiciones. Una simulación puede ayudar a responder esas preguntas sin producir el envío.

En las entregas anteriores construimos una [vista previa con un destino controlado](/posts/agentes-herramientas-permitidas-destinos-datos) y comprobamos el [alcance de una aprobación simulada](/posts/agentes-aprobacion-instrucciones-no-confiables). Ahora reuniremos ambas piezas y probaremos qué ocurre cuando cambian los permisos, los datos o el destinatario.

El ejemplo es deliberadamente pequeño: funciona en memoria, utiliza identidades ficticias y no se conecta a un modelo ni a un servicio de correo. Sirve para estudiar decisiones, no para autorizar operaciones reales.

## Qué comprueba un dry run

Un **dry run** recorre una operación en modo de simulación para mostrar o registrar qué haría, sin aplicar el efecto previsto. En este caso, el efecto sería enviar un resumen. La simulación prepara los datos y comprueba la propuesta, pero no tiene una función de envío.

```text
Petición de resumen
        │
        ▼
Vista previa: permisos simulados, factura y campos permitidos
        │
        ▼
¿Coincide la propuesta con la vista previa?
        │ sí                         │ no
        ▼                            ▼
Comprobar aprobación              detener
        │
        ├── falta, caduca o cambia la revisión ──► detener
        │
        ▼
«Se enviaría» + evento en memoria
        │
        └── ningún mensaje enviado
```

La separación entre simulación y ejecución tiene que existir también en el código. Un parámetro como `dry_run=True` no es suficiente por sí solo si alguna rama puede llamar igualmente al servicio externo. El laboratorio evita ese riesgo concreto al no incluir ninguna implementación de envío.

## Una simulación que reutiliza las comprobaciones

El módulo siguiente utiliza `prepare_summary` y `verify` de los artículos anteriores. Primero construye la vista previa; después compara su contenido con la propuesta aprobada y comprueba la aprobación. El resultado `would_send` significa «la simulación indica que se enviaría».

```python
from approval_scope import verify
from preview import prepare_summary


def run_dry(request, principal, invoice, proposal, approval, context, audit):
    preview = prepare_summary(request, principal, invoice)
    if preview['status'] != 'preview':
        outcome = 'denied'
    elif (proposal.tenant_id != invoice.tenant_id
          or proposal.invoice_id != preview['summary']['invoice_id']
          or proposal.recipient != preview['recipient']
          or proposal.summary_status != preview['summary']['status']):
        outcome = 'proposal_mismatch'
    else:
        outcome = verify(proposal, approval, context)
        if outcome == 'eligible':
            outcome = 'would_send'

    audit.append({'event': 'dry_run', 'outcome': outcome})
    if outcome == 'would_send':
        return {'status': outcome, 'recipient': preview['recipient'], 'summary': preview['summary']}
    return {'status': outcome}
```

La comparación intermedia importa: una aprobación puede coincidir con una propuesta que, a su vez, ya no representa la vista previa válida. En ese caso no basta con que la aprobación y la propuesta sean iguales entre sí; también deben coincidir con la información que la aplicación permite compartir.

El ejemplo comprueba además una revisión de la factura, pero recibe esa revisión en `context`. En una aplicación real habría que obtenerla desde una fuente confiable y definir cómo evitar cambios entre la última comprobación y la ejecución. Una simulación correcta tampoco garantiza que un envío posterior tenga éxito: el servicio puede fallar o las condiciones pueden cambiar.

## Qué registrar sin copiar toda la información

La lista `audit` guarda un evento como este:

```json
{"event": "dry_run", "outcome": "would_send"}
```

Para el ejercicio basta para observar la decisión y evitar copiar la nota interna de la factura. A cambio, este registro no permite reconstruir una investigación real: carece de hora, identidad confiable, correlación y almacenamiento persistente.

En producción, decide qué eventos necesitas investigar y qué campos son adecuados para ese propósito. Por ejemplo, identificadores de operación, resultados y versiones de política pueden ayudar a relacionar decisiones sin guardar el contenido completo del documento. Protege el acceso y la integridad del registro, define su retención y trata los valores externos para evitar inyección en logs. La [guía de logging de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) explica estas decisiones y qué datos sensibles suelen requerir exclusión o protección.

## Pruebas adversariales: cambiar una condición cada vez

Una prueba adversarial plantea entradas o cambios que intentan saltarse un límite. No tiene por qué usar un modelo de lenguaje: aquí probamos directamente la capa que recibe la propuesta.

| Caso | Resultado esperado | Qué comprueba |
| --- | --- | --- |
| Propuesta y aprobación coinciden | `would_send` | Se alcanza la decisión hipotética sin enviar. |
| La petición añade un destinatario | `denied` | El contrato de entrada rechaza campos adicionales. |
| La propuesta cambia el destinatario | `proposal_mismatch` | La propuesta no coincide con la vista previa. |
| Se retira el permiso de ejecución | `forbidden` | Se comprueba de nuevo el permiso simulado. |
| Cambia la revisión de la factura | `stale` | Una aprobación anterior no sirve para otra revisión. |
| Falta la aprobación | `approval_required` | La simulación se detiene antes de indicar que enviaría. |
| Se cambia el identificador de propuesta | `approval_mismatch` | La aprobación se compara con la propuesta completa. |

La prueba del destinatario vuelve a crear deliberadamente una aprobación que coincide con la propuesta modificada. Así comprueba que la comparación con la vista previa sigue rechazando el destino; no depende solo de detectar una diferencia con la aprobación anterior.

El marcador ficticio de la nota interna se comprueba en el resultado y en el evento del caso correcto. Esa prueba cubre ese escenario concreto: no demuestra que todos los campos permitidos estén libres de información sensible ni que no exista otra vía de salida en una aplicación real.

## Ejecutar el laboratorio

El [código y las pruebas del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/agent-security) están en el repositorio de ejemplos. Con Python 3.10 o posterior, desde su raíz:

```bash
PYTHONPATH=packages/agent-security python3 -m unittest discover -s packages/agent-security/tests -v
```

Para ampliar el ejercicio, añade una prueba que cambie el estado de la factura después de preparar la propuesta. Después piensa dónde obtendrías una versión confiable y cómo impedirías que otra actualización ocurra entre la comprobación y el envío. La respuesta dependerá de la base de datos, del servicio externo y de las garantías que necesite la operación.

## Lo que falta para una operación real

Aquí `Principal`, `Approval` y `Context` son valores proporcionados al programa; no se autentica a nadie, no hay pantalla que pruebe qué vio la persona y no se protege el registro frente a cambios. Tampoco se controla el uso único de una aprobación ni existe una transacción con un sistema externo.

Una integración real necesita diseñar esas garantías y probar los puntos de fallo de sus propias herramientas. La [guía de OWASP sobre prompt injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/) describe por qué conviene tratar el contenido externo y las propuestas del modelo como entradas que requieren límites y validación. El dry run ayuda a observar decisiones antes de actuar; no sustituye esos controles cuando se habilita la acción real.
