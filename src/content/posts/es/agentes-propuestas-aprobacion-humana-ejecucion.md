---
id: "AGENT-APPROVAL"
title: "Aprobación humana en agentes: cómo vincular una decisión a una propuesta concreta"
published: "2026-11-09T14:00:00Z"
locale: "es"
translationKey: "agent-proposals-human-approval-execution"
slug: "agentes-propuestas-aprobacion-humana-ejecucion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["AGENT-LOOP-STATE", "AGENT-READ-TIMEOUT"]
description: "Separa propuesta, aprobación y ejecución, y comprueba si la factura y la autorización siguen siendo válidas."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "human-in-the-loop", "authorization", "workflow"]
---

Un asistente propone solicitar la revisión de la factura `F-01`. Una persona aprueba la propuesta, pero antes de ejecutarla la factura se cierra o la propuesta cambia para apuntar a otra factura. ¿Sigue siendo válida aquella aprobación?

Una respuesta prudente es volver a comprobar qué se aprobó, quién puede ejecutar la acción y si sus condiciones siguen cumpliéndose. La aprobación debe referirse a una propuesta concreta; un «sí» genérico no identifica por sí solo la acción autorizada.

En esta entrega ampliaremos el ejemplo de facturas de la [serie de agentes](/posts/agentes-ia-workflows-decisiones-herramientas). Construiremos comprobaciones **simuladas y sin efectos**. No implementaremos una pantalla de aprobación ni una operación de escritura real.

## Propuesta, aprobación y ejecución son estados diferentes

Una propuesta describe lo que se quiere hacer. La aprobación registra una decisión sobre esa propuesta. La ejecución intenta realizar el cambio y debe producir su propio resultado.

```text
Modelo sugiere una acción
          │
          ▼
Aplicación construye propuesta con datos concretos
          │
          ▼
Persona revisa ──► rechaza / deja caducar
          │
          └──► aprueba esa propuesta
                         │
                         ▼
             Aplicación comprueba de nuevo
             identidad, permisos y estado
                  │               │
             no cumple            ▼
             detener        elegible para ejecutar
                                   │
                                   ▼
                        ejecutar y registrar resultado
```

El último paso del dibujo requiere más trabajo del que implementaremos aquí. Nuestra función termina en `eligible`: eso significa que las condiciones simuladas pasan en ese instante, no que haya una aprobación auténtica, una reserva ni un cambio ejecutado.

## Qué datos debe identificar la propuesta

Para solicitar una revisión, una propuesta podría incluir:

- Un identificador de propuesta.
- La organización y la factura afectadas.
- La acción solicitada, en este caso `request_review`.
- La versión de la factura que se consultó al crear la propuesta.

Una interfaz real también debería mostrar a la persona la información necesaria para entender la acción y sus consecuencias. Los detalles dependen del dominio: no es lo mismo solicitar una revisión interna que enviar dinero o cerrar una cuenta.

En el laboratorio calculamos un **hash** de los campos de la propuesta y lo guardamos en un objeto de aprobación simulado. Si se altera la factura o la acción y se conserva el hash anterior, la comprobación detecta que no coinciden. La serialización se fija con claves ordenadas, separadores concretos y UTF-8 para que el mismo objeto produzca la misma huella en este ejemplo.

Un hash sin firma ni almacenamiento protegido **no autentica** a quien aprueba. Cualquiera que pueda modificar tanto la propuesta como el hash puede recalcularlo. Un sistema real necesita, entre otras cosas, autenticar a la persona, comprobar que puede aprobar esa acción y proteger el registro de aprobación.

## Comprobar una aprobación simulada

El archivo [approval.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/approval.py) representa los datos con clases inmutables. `CurrentInvoice` simula el estado consultado justo antes de decidir si la operación sería elegible:

```python
from dataclasses import asdict, dataclass
from hashlib import sha256
import json


@dataclass(frozen=True)
class Proposal:
    proposal_id: str
    tenant_id: str
    invoice_id: str
    invoice_revision: int
    action: str


@dataclass(frozen=True)
class Approval:
    proposal_hash: str
    reviewer_id: str
    expires_at: int


@dataclass(frozen=True)
class CurrentInvoice:
    tenant_id: str
    invoice_id: str
    revision: int
    status: str


def fingerprint(proposal: Proposal) -> str:
    canonical = json.dumps(asdict(proposal), sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return sha256(canonical.encode('utf-8')).hexdigest()


def check_execution(*, proposal: Proposal, approval: Approval | None, current: CurrentInvoice,
                    actor_tenant: str, actor_can_execute: bool, now: int) -> str:
    if actor_can_execute is not True or actor_tenant != proposal.tenant_id:
        return 'forbidden'
    if proposal.action != 'request_review':
        return 'unsupported_action'
    if approval is None:
        return 'approval_required'
    if not approval.reviewer_id.strip():
        return 'invalid_approval'
    if approval.proposal_hash != fingerprint(proposal):
        return 'approval_mismatch'
    if now >= approval.expires_at:
        return 'approval_expired'
    if (current.tenant_id != proposal.tenant_id or current.invoice_id != proposal.invoice_id
            or current.revision != proposal.invoice_revision or current.status != 'open'):
        return 'stale'
    return 'eligible'
```

`now` y `expires_at` son enteros de un reloj definido por el llamador; en este control solo se compara su orden. Una aplicación real tendría que especificar la unidad y la fuente de tiempo, además de proteger los datos usados en la decisión.

La función presupone que `actor_tenant` y `actor_can_execute` vienen de un contexto de confianza. El booleano **simula** el resultado de una comprobación de permisos; la función no autentica a nadie. También comprueba solo que `reviewer_id` no esté vacío: no verifica que exista, que sea quien aprobó ni que tenga permiso para hacerlo.

## Qué sucede si cambia la factura

Supongamos que se propone revisar `F-01` cuando su revisión es `3`. La persona aprueba esa propuesta. Antes de ejecutar, una nueva consulta devuelve revisión `4`, o indica que la factura está cerrada.

| Condición al comprobar | Resultado del ejemplo |
| --- | --- |
| Aprobación y factura coinciden, sin caducar | `eligible` |
| La propuesta cambió y se conserva el hash antiguo | `approval_mismatch` |
| Llegó el instante de caducidad | `approval_expired` |
| Cambió la versión o la factura ya no está abierta | `stale` |
| Quien solicita ejecutar no tiene permiso simulado | `forbidden` |

La versión permite detectar un cambio **si todas las modificaciones relevantes actualizan esa versión de forma fiable**. Esa propiedad pertenece al almacenamiento real; aquí la suponemos. En una aplicación, después de un `stale` habría que volver a consultar y, según el caso, preparar una propuesta nueva que requiera otra decisión.

## Evitar una falsa sensación de seguridad

Incluso después de obtener `eligible`, otra operación podría modificar la factura antes de que una escritura posterior se aplique. Es una carrera entre comprobación y uso. Una implementación real necesita coordinar la comprobación de versión y el cambio, por ejemplo mediante una operación condicional y una transacción adecuadas al almacén utilizado.

Tampoco hay consumo de aprobación en el ejemplo: llamar dos veces con los mismos datos devuelve `eligible` dos veces. Para una acción que no deba repetirse, habría que diseñar consumo atómico, idempotencia y recuperación ante fallos. Si la ejecución llama a un sistema externo y se pierde la respuesta, [un timeout no demuestra que el efecto no haya ocurrido](/posts/agentes-timeout-cancelacion-reintentos-lectura).

La [guía de autorización de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) recomienda denegar por defecto y comprobar permisos en cada solicitud. Una aprobación previa no debe sustituir una comprobación actual de quién intenta ejecutar la acción sobre ese recurso.

## Ejecutar las pruebas

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas de aprobación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_approval.py) cubren la propuesta coincidente, permiso denegado, aprobación ausente o caducada, propuesta modificada, cambio de versión, cambio de organización y acción desconocida. En la ejecución local con Python 3.12 pasaron **27 pruebas** del laboratorio completo.

Estas pruebas verifican funciones puras con objetos construidos por el test. No prueban una interfaz humana, autenticación, persistencia, concurrencia ni una llamada real a un servicio. Tampoco prueban que la persona haya visto exactamente el contenido vinculado a la aprobación.

## Ejercicio: detectar una acción modificada

Crea una propuesta para `F-01`, calcula su hash y construye una aprobación que lo contenga. Después crea una segunda propuesta idéntica salvo por `invoice_id = 'F-02'`, pero conserva la aprobación original. Con un principal permitido, `check_execution` debe devolver `approval_mismatch`.

Explica después por qué recalcular el hash de la segunda propuesta no demuestra que una persona la haya aprobado. El ejercicio termina cuando la prueba cubre ambos puntos: la función detecta el cambio con el hash anterior y su documentación reconoce que el hash por sí solo no protege el registro.

La siguiente entrega integrará los pasos de consulta y propuesta con un bucle ejecutable, conservando la diferencia entre una simulación y una operación real autorizada.

## Referencias

- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
- [OWASP Transaction Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
- [Python: `hashlib`](https://docs.python.org/3/library/hashlib.html), consultado el 24 de noviembre de 2026.
