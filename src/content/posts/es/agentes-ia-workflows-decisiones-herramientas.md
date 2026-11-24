---
id: "P118"
title: "Agentes de IA y workflows: quién decide, quién ejecuta y dónde poner los límites"
published: "2026-11-09T10:00:00Z"
locale: "es"
translationKey: "ai-agents-workflows-decisions-tools"
slug: "agentes-ia-workflows-decisiones-herramientas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P022", "P110", "P117"]
description: "Distingue un workflow de un bucle de agente y construye una primera consulta de facturas que propone un cambio sin ejecutarlo."
author: "Luis Ramírez Calle"
series: "Agentes de IA: herramientas, estado y límites"
tags: ["ai-agents", "workflow", "tool-calling", "software-architecture"]
---

Una persona pide a un asistente que revise una factura y proponga qué hacer. El modelo contesta: «He solicitado una revisión». Suena como una acción completada, pero el texto por sí solo no demuestra que se haya consultado ninguna factura ni que exista una solicitud registrada.

Para construir una aplicación fiable necesitamos distinguir lo que el modelo **dice**, la herramienta que **pide utilizar**, lo que la aplicación **ejecuta** y el resultado que vuelve a recibir. Esta separación también permite decidir si hace falta un agente o si basta con un flujo de pasos conocido.

Esta serie parte de los [fundamentos de prompt engineering](/posts/prompt-engineering-instrucciones-roles-contexto) y de la [evaluación de LLM](/posts/llm-as-judge-validar-juez-referencias-humanas). En esta primera entrega veremos la diferencia entre workflow y agente, y construiremos un ejemplo determinista que consulta facturas ficticias y devuelve una propuesta sin modificar datos.

## Una respuesta no es una acción

Un modelo de lenguaje genera una salida a partir de una entrada. Esa salida puede describir una operación o, si el proveedor y la aplicación lo permiten, contener una solicitud estructurada para usar una herramienta. En una integración con herramientas ejecutadas por el cliente, **la aplicación** recibe esa solicitud, comprueba si puede atenderla, ejecuta el código y devuelve el resultado al modelo.

```text
Usuario: «Revisa F-01»
            │
            ▼
Modelo propone: consultar_factura("F-01")
            │
            ▼
Aplicación valida argumentos y permisos
            │
            ├── denegada / inválida ──► informa del error
            ▼
Herramienta consulta datos autorizados
            │
            ▼
Resultado ──► modelo redacta una propuesta
                         │
                         ▼
              Usuario revisa la propuesta
```

Este dibujo describe herramientas ejecutadas por la aplicación cliente. Algunos proveedores también ofrecen herramientas ejecutadas en su propia infraestructura; en ese caso cambian las responsabilidades concretas. La [documentación de tool use de Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works) distingue ambos modelos.

En cualquiera de los casos conviene comunicar estados verificables. «Propongo solicitar revisión» no significa «la revisión ya se solicitó». Para afirmar lo segundo necesitaríamos el resultado de una operación que realmente haya registrado la solicitud.

## Workflow y agente: qué cambia en la elección de pasos

Un **workflow** define de antemano las transiciones relevantes. Para nuestra tarea podría ser: validar el identificador, consultar la factura, comprobar su estado y construir una propuesta. Puede incluir bifurcaciones y llamadas a un modelo, pero el programa decide qué pasos están permitidos y en qué condiciones.

En un **agent loop**, el modelo participa en la elección del siguiente paso entre las herramientas disponibles. Por ejemplo, podría decidir consultar una factura, después buscar una política y finalmente redactar una propuesta. La aplicación sigue siendo responsable de validar las solicitudes, limitar el bucle y decidir qué operaciones permite ejecutar.

| Enfoque | Cuándo puede encajar | Coste que conviene considerar |
| --- | --- | --- |
| Workflow definido | Los pasos y condiciones de la tarea se conocen. | Hay que modificar el flujo cuando aparecen rutas nuevas. |
| Agent loop | El siguiente paso depende de información que se descubre durante la tarea. | Hay más trayectorias que probar y límites de tiempo, coste y herramientas que gestionar. |

Ambos pueden fallar. Un workflow puede consultar datos equivocados si recibe una identidad incorrecta; un agente puede pedir herramientas irrelevantes o detenerse sin resolver la tarea. Elegir un agente no elimina la necesidad de definir contratos y permisos.

## Una primera solución: consultar y proponer

Antes de conectar un modelo construyamos el paso que necesitamos. El archivo [workflow.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/workflow.py) trabaja con facturas ficticias en memoria. Recibe el identificador de organización de la aplicación y el de la factura; solo propone una revisión si encuentra una factura abierta dentro de esa organización.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Invoice:
    invoice_id: str
    tenant_id: str
    status: str


def propose_review(invoices: tuple[Invoice, ...], tenant_id: str, invoice_id: str) -> dict[str, str]:
    if not isinstance(invoice_id, str) or not invoice_id.strip():
        raise ValueError('invoice_id must be a nonempty string')
    invoice = next((item for item in invoices
                    if item.tenant_id == tenant_id and item.invoice_id == invoice_id), None)
    if invoice is None:
        return {'status': 'not_found'}
    if invoice.status != 'open':
        return {'status': 'not_eligible'}
    return {'status': 'proposed', 'invoice_id': invoice.invoice_id, 'action': 'request_review'}
```

La función devuelve `not_found` tanto para una factura inexistente como para una que no pertenece a la organización indicada. Para una factura cerrada devuelve `not_eligible`. Si está abierta devuelve una propuesta: no hay una función de escritura ni se registra una solicitud.

El ejemplo presupone identificadores únicos dentro de cada organización. Además, **no autentica usuarios**: en una aplicación real `tenant_id` tendría que derivarse de una identidad autenticada y de sus permisos, no de un valor elegido libremente por el modelo o por el cliente. La comparación en memoria ilustra dónde aplicar una restricción; no implementa un sistema completo de autorización.

## Prueba el comportamiento y sus límites

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples):

```bash
PYTHONPATH=packages/agent-workflows python3 -m unittest discover -s packages/agent-workflows/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/agent-workflows/tests/test_workflow.py) comprueban una propuesta para una factura abierta, ausencia de cambios en el objeto, acceso a otra organización, factura cerrada e identificador vacío. En la ejecución local con Python 3.12 pasaron **cuatro pruebas**.

El laboratorio no llama a un LLM, no implementa tool calling ni persistencia y no registra aprobaciones. Es un primer paso reproducible sobre el que introducir esas piezas en las siguientes entregas. Los datos son ficticios y no hay conexión con un sistema de facturación.

## Qué tendría que añadir un agent loop

Si más adelante conectamos un modelo, la aplicación podría exponer una herramienta de lectura con un esquema para `invoice_id`. El esquema describe los argumentos esperados, pero no sustituye la validación en ejecución ni una comprobación de permisos. Una llamada estructurada también puede contener un identificador inexistente o no autorizado.

El bucle necesitaría guardar al menos la solicitud, las llamadas realizadas y sus resultados. También debe tener límites: número máximo de pasos, tiempo disponible y manejo de errores. Si una consulta falla, la aplicación puede decidir si reintenta una lectura temporalmente indisponible; no debería repetir a ciegas una escritura que quizá ya se ejecutó.

Para acciones con efectos externos, una propuesta es diferente de una aprobación y ambas son diferentes de la ejecución. Un diseño de producción tendría que asociar la aprobación a una propuesta concreta, comprobar de nuevo permisos y estado al ejecutarla, y registrar el resultado. Este laboratorio todavía no hace nada de eso.

## Qué garantiza este ejemplo y qué no

La función solo busca en la tupla proporcionada, aplica el filtro de organización y devuelve un diccionario. Como no contiene una operación de escritura, no modifica las facturas del ejemplo. Las pruebas verifican esos casos concretos.

No garantiza que la organización suministrada sea auténtica, que los datos sigan siendo actuales ni que una propuesta sea adecuada para el negocio. Si se añade una base de datos, una API o un modelo, habrá que volver a analizar sus contratos y fallos. Tampoco se ha probado aquí la resistencia a instrucciones maliciosas en documentos.

## Ejercicio: hacer visible una condición de negocio

Añade una factura con estado `disputed` y una prueba que verifique que no se propone una revisión bajo la regla actual. Después plantea, sin implementar una escritura, qué información adicional tendría que ver una persona antes de aprobar la propuesta de una factura abierta.

El ejercicio termina cuando la nueva prueba pasa y puedes explicar por qué `proposed` no equivale a `approved` ni a `executed`. La siguiente entrega se centrará en cómo describir una herramienta, validar sus argumentos y devolver resultados sin confiar en que el modelo siempre los forme correctamente.

## Referencias

- [Anthropic: cómo funciona tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works), consultado el 24 de noviembre de 2026.
- [Anthropic: herramientas y ejecución](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview), consultado el 24 de noviembre de 2026.
- [JSON Schema: crear un primer esquema](https://json-schema.org/learn/getting-started-step-by-step), consultado el 24 de noviembre de 2026.
