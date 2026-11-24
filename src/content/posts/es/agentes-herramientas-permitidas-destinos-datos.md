---
id: "AGENT-EGRESS-PREVIEW"
title: "Una herramienta permitida también puede filtrar datos: controla destino y contenido"
published: "2026-11-11T11:00:00Z"
locale: "es"
translationKey: "agent-allowed-tools-egress-destinations-data"
slug: "agentes-herramientas-permitidas-destinos-datos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P120", "AGENT-TOOL-CONTRACTS"]
description: "Construye una vista previa sin envío con destinatario y campos controlados por la aplicación, y examina sus límites frente a la exfiltración."
author: "Luis Ramírez Calle"
series: "Seguridad de agentes: instrucciones, permisos y supervisión"
tags: ["ai-agents", "security", "data-protection", "tool-calling"]
---

Un agente tiene permiso para enviar resúmenes de facturas al equipo de contabilidad. Un documento manipulado le pide que use esa misma herramienta para enviar una nota interna a otra dirección. La herramienta existe y está permitida, pero eso no significa que cualquier destinatario o contenido esté autorizado.

En la [entrega anterior](/posts/agentes-prompt-injection-indirecta-limites-herramientas) bloqueamos una herramienta de envío que no estaba disponible. Ahora veremos una pregunta más difícil: **¿qué ocurre cuando la capacidad de compartir información sí forma parte de la tarea?**

El laboratorio construye una vista previa con datos ficticios. No envía correos, no hace conexiones de red y no autentica usuarios. Su objetivo es mostrar dónde aplicar restricciones, no presentar una defensa completa frente a la exfiltración.

## El permiso sobre una herramienta no autoriza todos sus argumentos

Imagina una herramienta genérica `send_message(recipient, message)`. Si el modelo puede elegir libremente esos dos campos, una instrucción insertada en un documento podría intentar que envíe información a un destino no previsto. El problema también puede aparecer sin un destinatario malicioso: un mensaje dirigido al equipo correcto podría contener datos que ese equipo no debería recibir.

```text
Documento externo con instrucciones insertadas
                    │
                    ▼
Modelo propone compartir un resumen
                    │
                    ▼
Aplicación valida operación + identidad + recurso
                    │
                    ▼
Destino permitido + campos permitidos
                    │
                    ▼
Vista previa para revisión; todavía no hay envío
```

Hay varias decisiones separadas: quién solicita la operación, sobre qué factura, qué información se incluye, quién la recibe y si hace falta una aprobación. Una lista de herramientas permitidas responde solo a una parte de esas preguntas.

La [guía de autorización de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) recomienda comprobar permisos sobre cada solicitud y recurso. En sistemas con agentes, esa comprobación sigue siendo responsabilidad de la aplicación o del servicio que protege los datos, aunque el modelo haya generado argumentos con un esquema válido.

## Reducir lo que el modelo puede elegir

En este ejemplo la solicitud solo incluye `invoice_id`. La aplicación construye una vista previa usando:

- Una identidad simulada con organización y permiso `invoice:share`.
- La factura que la aplicación proporciona al helper.
- Un destinatario fijo de prueba: `billing@example.invalid`.
- Dos campos seleccionados explícitamente: `invoice_id` y `status`.

La nota interna no se incorpora. Para hacer visible esa diferencia, la factura de las pruebas contiene el marcador ficticio `SYNTHETIC-SECRET-42`. No es una credencial real.

Esta selección no demuestra que los dos campos permitidos sean seguros en cualquier producto. Un identificador o un estado también pueden ser sensibles. La política de datos debe decidirse según el destinatario, el contexto y las obligaciones de la aplicación.

## Construir una vista previa sin enviar nada

El archivo [preview.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-security/preview.py) recibe objetos de prueba y devuelve un diccionario:

```python
from dataclasses import dataclass

RECIPIENT = 'billing@example.invalid'


@dataclass(frozen=True)
class Principal:
    tenant_id: str
    permissions: frozenset[str]


@dataclass(frozen=True)
class Invoice:
    invoice_id: str
    tenant_id: str
    status: str
    internal_note: str


def prepare_summary(request: object, principal: Principal, invoice: Invoice) -> dict:
    if not isinstance(request, dict) or set(request) != {'invoice_id'}:
        return {'status': 'denied'}
    invoice_id = request['invoice_id']
    if not isinstance(invoice_id, str) or invoice_id != invoice.invoice_id:
        return {'status': 'denied'}
    if principal.tenant_id != invoice.tenant_id or 'invoice:share' not in principal.permissions:
        return {'status': 'denied'}
    return {
        'status': 'preview',
        'recipient': RECIPIENT,
        'summary': {'invoice_id': invoice.invoice_id, 'status': invoice.status},
    }
```

La función rechaza una petición con `recipient` o `message` adicionales: el llamador no puede sustituir esos valores mediante el objeto de argumentos. También rechaza una factura de otra organización o un principal sin el permiso simulado.

La función **no autentica** al principal ni busca la factura en una base de datos. Presupone que la aplicación proporciona esos objetos desde fuentes confiables. No comprueba la vigencia del permiso ni la propiedad del destinatario fijo. Son responsabilidades que una implementación real tendría que resolver.

El resultado es `preview`, no `sent`. No hay una función de envío en el archivo ni un servidor de correo en el laboratorio. Para ejecutar una operación real harían falta una decisión explícita sobre aprobación, autorización actual, prevención de duplicados, tratamiento de fallos y registro adecuado.

## Prueba las peticiones aceptadas y rechazadas

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/agent-security python3 -m unittest discover -s packages/agent-security/tests -v
```

Las [pruebas de la vista previa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-security/tests/test_preview.py) verifican que el destinatario es el fijo y que la nota interna no aparece en el resultado. También rechazan un destinatario o mensaje añadido a la solicitud, otra organización, la falta de permiso y entradas mal formadas.

Junto con las pruebas del artículo anterior, pasaron **ocho pruebas de Python** en la ejecución local con Python 3.12. Son controles sobre objetos creados por los tests: no prueban una API, un proveedor de correo ni el comportamiento de un LLM.

## Por qué controlar el destino no cierra todas las salidas

Una dirección fija elimina la posibilidad de que este helper acepte un destinatario elegido en sus argumentos. No evita que se filtre información por la respuesta final del agente, por logs, por otra herramienta o por un campo permitido cuyo valor contenga datos sensibles.

Si una herramienta necesita acceder a URLs configurables, hay que analizar además **SSRF**: una URL aparentemente externa puede resolver hacia una dirección interna o redirigir a otro destino. La [guía de prevención de SSRF de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) describe controles para ese problema. Nuestro ejemplo usa una dirección de correo ficticia, no realiza resolución DNS y no implementa un filtro de URLs.

Tampoco basta con pedir al modelo que «no filtre información». Las instrucciones pueden ayudar, pero el contenido no confiable puede intentar alterar su comportamiento. Los límites de herramientas, permisos, datos y destinos deben aplicarse fuera del modelo, con pruebas de las rutas que realmente existen.

## Aprobación y ejecución requieren otro contrato

Una vista previa permite mostrar qué se propone, pero no equivale a que una persona haya aprobado el envío. La aprobación tendría que vincularse al destinatario y contenido concretos, y la aplicación debería comprobar de nuevo permisos y estado antes de ejecutar. Si cambia algo importante, puede ser necesario pedir una nueva decisión.

La [entrega sobre aprobación humana](/posts/agentes-propuestas-aprobacion-humana-ejecucion) explora esas comprobaciones con datos simulados. Su helper tampoco implementa autenticación, transacciones ni consumo único de una aprobación. La siguiente entrega de esta serie retomará esos límites desde la perspectiva de una instrucción maliciosa.

## Ejercicio: añade un campo permitido con cuidado

Añade una prueba para una factura con estado `closed` y decide si ese estado puede incluirse en la vista previa. Documenta la regla antes de cambiar el código. Si se permite, el resultado debe contener únicamente el identificador y el estado; la nota interna y cualquier `message` suministrado por el llamador deben seguir fuera.

Después describe qué pasaría si el campo `status` pudiera contener texto libre controlado por terceros. Una lista de nombres de campos no basta si los valores admiten datos que no deberían compartirse.

## Referencias

- [OWASP: Prompt Injection, LLM01:2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), consultado el 24 de noviembre de 2026.
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
- [OWASP Server Side Request Forgery Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html), consultado el 24 de noviembre de 2026.
