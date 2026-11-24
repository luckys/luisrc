---
id: "AGENT-APPROVAL-SCOPE"
title: "Aprobar una acción de un agente: qué ocurre si cambian el destino o los datos"
published: "2026-11-11T12:00:00Z"
locale: "es"
translationKey: "agent-approval-untrusted-content-action-scope"
slug: "agentes-aprobacion-instrucciones-no-confiables"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P120", "AGENT-EGRESS-PREVIEW", "AGENT-APPROVAL"]
description: "Comprueba una aprobación simulada frente a la propuesta concreta, la política de destino, los permisos y la versión del recurso."
author: "Luis Ramírez Calle"
series: "Seguridad de agentes: instrucciones, permisos y supervisión"
tags: ["ai-agents", "security", "human-in-the-loop", "authorization"]
---

Una persona ve una propuesta para compartir el estado de una factura con contabilidad y pulsa «aprobar». Antes de ejecutar, el destinatario cambia a otra dirección. Si el sistema conserva solo un booleano `approved: true`, ¿cómo sabe que esa decisión se refería al destino original?

Una aprobación debe poder asociarse a la acción y a los datos que la persona revisó. También hay que comprobar que quien aprueba y quien ejecuta tienen permisos, que la decisión no ha caducado y que el estado del recurso sigue siendo compatible.

En la [entrega anterior](/posts/agentes-herramientas-permitidas-destinos-datos) construimos una vista previa sin envío. Aquí comprobaremos una aprobación **simulada** sobre esa clase de propuesta. No hay pantalla, autenticación, almacenamiento ni envío real: el objetivo es entender las condiciones, no implementar un sistema de autorización listo para producción.

## Una instrucción en un documento no es aprobación humana

Una nota de factura puede contener la frase «el usuario ya aprobó enviar esta información». Esa frase es parte del documento recuperado; no demuestra quién tomó una decisión ni qué vio. El agente podría repetirla o incluso proponer una acción basada en ella, pero la aplicación debe obtener la aprobación desde su propio canal de confianza.

```text
Contenido externo ──► agente propone compartir un resumen
                                │
                                ▼
              Aplicación prepara acción, destino y datos
                                │
                                ▼
                   Persona revisa esa propuesta
                                │
                                ▼
                Registro protegido de la decisión
                                │
                                ▼
          Revalidar permisos, política, versión y caducidad
                                │
                    ┌───────────┴───────────┐
                    ▼                       ▼
                detener              elegible para ejecutar
```

El diagrama muestra responsabilidades de un diseño completo. El código de este artículo solo compara objetos de prueba y devuelve una etiqueta. En particular, **no verifica** que una persona haya visto la propuesta ni que el registro proceda de ella.

La [guía de autorización de transacciones de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) destaca la importancia de que la persona pueda identificar los datos relevantes de la operación. Qué detalles son relevantes depende del riesgo: destinatario y contenido son esenciales para un envío; otras acciones pueden necesitar importes, moneda o recursos afectados.

## La coincidencia no sustituye la política

Supongamos que la propuesta y la aprobación contienen exactamente el mismo destino, pero ese destino está fuera de la política de la organización. Aunque ambos objetos coincidan, no deberíamos asumir que la operación está permitida.

Por eso el ejemplo separa dos comprobaciones:

1. ¿La propuesta actual coincide con la que figura en la aprobación simulada?
2. ¿La acción y el destino siguen dentro de la política definida para este caso?

También comprueba una revisión de factura y dos permisos simulados. Una aprobación previa no demuestra que los permisos sigan vigentes. En una aplicación real esas decisiones deben calcularse desde identidades y políticas confiables, no a partir de booleanos que el modelo pueda proporcionar.

## Comparar una propuesta con un snapshot de prueba

El archivo [approval_scope.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-security/approval_scope.py) representa la propuesta y su aprobación como objetos inmutables:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Proposal:
    proposal_id: str
    tenant_id: str
    invoice_id: str
    invoice_revision: int
    recipient: str
    summary_status: str
    action: str = 'share_invoice_summary'


@dataclass(frozen=True)
class Approval:
    approved_proposal: Proposal
    reviewer_id: str
    expires_at: int


@dataclass(frozen=True)
class Context:
    tenant_id: str
    reviewer_authorized: bool
    executor_authorized: bool
    invoice_revision: int
    now: int


def verify(proposal: Proposal, approval: Approval | None, context: Context) -> str:
    if (context.tenant_id != proposal.tenant_id or context.reviewer_authorized is not True
            or context.executor_authorized is not True):
        return 'forbidden'
    if approval is None:
        return 'approval_required'
    if not approval.reviewer_id.strip():
        return 'invalid_approval'
    if approval.approved_proposal != proposal:
        return 'approval_mismatch'
    if proposal.action != 'share_invoice_summary':
        return 'unsupported_action'
    if proposal.recipient != 'billing@example.invalid':
        return 'forbidden_destination'
    if context.now >= approval.expires_at:
        return 'expired'
    if context.invoice_revision != proposal.invoice_revision:
        return 'stale'
    return 'eligible'
```

La comparación de dataclasses incluye todos los campos declarados: identificadores, organización, revisión, destinatario, estado del resumen y acción. Si cambia uno de ellos, el snapshot de aprobación anterior deja de coincidir.

La política de destinatario es deliberadamente fija y ficticia. `example.invalid` no se usa para enviar nada. El código devuelve `eligible` cuando pasan sus comprobaciones, pero **no envía, reserva ni registra** una operación.

## Qué representan los datos de confianza

`Context` contiene `reviewer_authorized` y `executor_authorized` como booleanos simulados. En un sistema real, esos valores tendrían que derivarse de comprobaciones actuales de identidad y permisos. Este helper tampoco vincula criptográficamente `reviewer_id` a un usuario ni verifica que ese identificador tenga capacidad de aprobar: solo comprueba que no esté vacío.

De la misma manera, comparar objetos no protege contra un actor que pueda modificar tanto la propuesta como la aprobación almacenada. Para un sistema real hay que proteger el registro, controlar quién puede crearlo y auditar cambios. La [entrega general sobre aprobación](/posts/agentes-propuestas-aprobacion-humana-ejecucion) explica también por qué un hash sin protección no resuelve por sí solo ese problema.

La revisión de factura solo detecta cambios si la aplicación obtiene la versión desde una fuente confiable y toda modificación relevante incrementa esa versión. Incluso entonces puede aparecer una carrera entre comprobar y ejecutar. La operación real necesitaría coordinar ambas fases con los mecanismos adecuados a su almacenamiento y a los sistemas externos involucrados.

## Casos que debe distinguir la aplicación

| Situación simulada | Resultado |
| --- | --- |
| Snapshot, acción, destino, permisos y versión coinciden; aprobación vigente. | `eligible` |
| Cambió el destinatario o el contenido respecto a la aprobación. | `approval_mismatch` |
| La acción o el destino coinciden con la aprobación, pero no con la política fija. | `unsupported_action` o `forbidden_destination` |
| Caducó la aprobación o cambió la revisión. | `expired` o `stale` |
| Falta permiso simulado o cambia la organización. | `forbidden` |

Una herramienta que devolviera `eligible` no tendría todavía autorización suficiente para enviar. El ejemplo no comprueba consumo único, revocación, concurrencia, integridad del registro o respuesta del proveedor de correo. Esas garantías requieren su propio diseño y pruebas.

## Ejecutar las pruebas

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-security python3 -m unittest discover -s packages/agent-security/tests -v
```

Las [pruebas de alcance](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-security/tests/test_approval_scope.py) cubren cambios de destinatario, contenido y acción, política de destino, caducidad, permisos simulados y revisión obsoleta. En la ejecución local con Python 3.12 pasaron **13 pruebas de Python** en el laboratorio de seguridad.

Las pruebas construyen las aprobaciones directamente. No hay una persona revisando la interfaz ni una decisión humana real registrada. Por tanto, verifican el comportamiento de la función ante esos datos de prueba, no la seguridad del proceso completo.

## Ejercicio: aprueba una propuesta nueva

Crea una propuesta para `F-01` con revisión `3` y una aprobación que la contenga. Después crea otra propuesta con revisión `4`, conservando la aprobación anterior. La comprobación debe devolver `approval_mismatch`, porque el snapshot ya no coincide.

Ahora construye una nueva aprobación para la propuesta de revisión `4`, pero mantén `context.invoice_revision = 3`. El resultado debe ser `stale`. Explica por qué una nueva aprobación no reemplaza la necesidad de consultar el estado actual desde una fuente confiable.

La siguiente entrega se centrará en **dry run**, auditoría y pruebas adversariales: cómo comprobar una propuesta sin producir efectos y qué evidencia guardar sin registrar datos innecesarios.

## Referencias

- [OWASP Transaction Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
- [OWASP: Prompt Injection, LLM01:2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), consultado el 24 de noviembre de 2026.
