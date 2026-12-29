---
id: "P124"
title: "Datos clínicos y proveedores de IA: dibujar el flujo antes de enviar una nota"
published: "2026-11-25T17:00:00Z"
locale: "es"
translationKey: "clinical-data-privacy-ai-gdpr-hipaa"
slug: "privacidad-datos-clinicos-ia-rgpd-hipaa"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P026", "P028", "P122"]
description: "Analiza un flujo clínico ficticio hacia un proveedor de IA, sus riesgos y las preguntas de privacidad bajo RGPD y HIPAA."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "privacy", "security", "ai"]
---

Una aplicación necesita resumir una nota clínica y el equipo decide enviarla a un proveedor de IA. Antes de conectar la API hay preguntas que afectan al diseño: ¿quién puede solicitar el resumen?, ¿qué información sale de la organización?, ¿dónde quedan las copias y durante cuánto tiempo?

En la [entrega anterior](/posts/datasets-clinicos-sinteticos-referencias-sesgos) diferenciamos datos ficticios de datos desidentificados. Aquí dibujaremos un flujo hipotético y analizaremos sus amenazas. El ejemplo no usa información de pacientes y no sustituye una evaluación jurídica o de seguridad de un caso concreto.

## No todas las normas responden a la misma pregunta

En el **RGPD**, los datos relativos a la salud son una categoría especial de datos personales. Cuando el reglamento es aplicable, el tratamiento necesita una base del artículo 6 y una condición aplicable para el levantamiento de la prohibición general del artículo 9, además de las demás obligaciones pertinentes. La legislación nacional puede establecer condiciones adicionales. La finalidad, los roles y los hechos concretos determinan el análisis; no se debe elegir una base legal solo porque una implementación resulte cómoda. Consulta los artículos 5, 6, 9, 28 y, cuando proceda, el capítulo V del [texto del RGPD](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX%3A32016R0679).

En Estados Unidos, **HIPAA** tiene su propio ámbito de aplicación. La información sanitaria protegida o **PHI** se analiza según sus definiciones, los actores y las operaciones cubiertas; no debe tratarse como sinónimo universal de cualquier dato de salud. La regla de *minimum necessary* tiene excepciones, entre ellas ciertas comunicaciones a profesionales sanitarios para tratamiento. La [guía del HHS](https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/minimum-necessary-requirement/index.html) detalla su alcance.

Una misma operación podría requerir analizar más de una normativa, o quedar fuera de alguna de ellas. Para un proyecto real, el responsable y los especialistas competentes deben determinar qué aplica antes de enviar datos. El consentimiento no es una respuesta automática para cualquier situación: su validez y la existencia de otras bases o condiciones dependen del caso.

## Dibuja las copias, no solo la llamada al modelo

Imaginemos que una persona autorizada solicita un resumen para revisión profesional. La aplicación selecciona información, llama a un proveedor externo y muestra la respuesta. En un sistema real, cada flecha y cada almacén pueden tener políticas distintas.

```text
    Persona autorizada
            │ solicitud
            ▼
  Aplicación de la clínica ──► control de acceso y finalidad
            │
            ▼
  Selección de datos ──► cola o caché temporal
            │                  │
            │                  └── registros y reintentos
            ▼
  ───── límite de organización y contrato ─────
       Proveedor de IA y posibles subencargados
            │  tratamiento, registros y retención propios
            ▼
  Respuesta ──► aplicación ──► revisión humana
                     │
                     └── almacenamiento y auditoría
```

Para cada componente identifica qué recibe, quién accede, dónde se almacena, qué se registra, cómo se elimina y qué ocurre ante un fallo. Una petición cancelada puede haber llegado al proveedor; borrar la copia local no demuestra que se hayan eliminado colas, copias de seguridad o registros externos.

## Sigue una petición que termina en timeout

Imagina que la aplicación ha proyectado los campos necesarios y deja una solicitud en una cola. El worker envía el mensaje al proveedor, pero no recibe respuesta antes del límite de tiempo. Desde la aplicación no sabemos si el proveedor no llegó a recibirlo, lo recibió sin terminar o terminó después de que expirase la espera. Reintentar puede generar otra copia y otra ejecución; cancelar la espera local no cancela necesariamente el trabajo remoto.

```text
proyección ──► cola ──► worker ──► proveedor
                │          │           │
                │          └─ timeout  ├─ petición recibida: estado desconocido
                │                      └─ logs, caché y subencargados posibles
                └─ reintento ──► nueva petición, si la política lo permite
```

Antes de poner esa cola en producción, el equipo tendría que resolver al menos estas decisiones. Los plazos y mecanismos de la tabla son **preguntas de diseño**, no una política legal o técnica universal:

| Copia o evento | Decisión | Evidencia que se debe buscar |
| --- | --- | --- |
| Mensaje en cola y cola de fallos | Qué campos contiene, quién puede leerlos, cuándo caducan y si la caducidad elimina también réplicas. | Configuración efectiva, política de acceso y prueba con un marcador ficticio. |
| Reintento | Si se permite, con qué límite y cómo reconocer una petición repetida sin volver a exponer contenido innecesario. | Prueba del timeout y de la operación repetida; contrato del proveedor cuando exista una clave de idempotencia. |
| Proveedor y subencargados | Qué se recibe, retiene o reutiliza, en qué servicios y ubicaciones, y qué ocurre al cancelar o borrar. | Documentación del producto contratado, acuerdos y confirmación de los controles aplicables. |
| Registros y errores | Qué metadatos son necesarios para operar y si los mensajes o trazas pueden incluir texto clínico. | Inspección de logs y errores con datos ficticios; permisos y retención configurados. |
| Copias de seguridad | Cómo se localiza el dato, qué ocurre durante la retención y cómo impedir su reaparición tras restaurar. | Inventario, procedimiento de recuperación y prueba de restauración con datos ficticios. |

Un TTL puede limitar la vida de un mensaje en una cola concreta, pero no demuestra por sí solo el borrado en todas las copias. Tampoco una respuesta `204` de una API de eliminación prueba lo que ocurre en cada sistema dependiente: hay que entender qué significa esa respuesta y qué evidencia ofrece el proveedor. Las [directrices del Comité Europeo de Protección de Datos sobre protección desde el diseño](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_201904_dataprotection_by_design_and_by_default_v2.0_en.pdf) tratan explícitamente la duración de copias, registros y almacenamientos temporales.

Si se restaura una copia anterior a una eliminación, el sistema puede reintroducir información ya retirada del entorno activo. Una prueba útil es restaurar un conjunto ficticio aislado y comprobar que el procedimiento vuelve a aplicar las decisiones de eliminación o restricción que correspondan antes de habilitar el acceso. La obligación concreta y sus excepciones deben evaluarse para el caso; este ejercicio no determina cuándo debe borrarse una historia ni durante cuánto tiempo puede conservarse una copia.

Si un proveedor trata datos por cuenta de una organización, hay que analizar su papel y los acuerdos que correspondan. En el contexto descrito por la [guía del HHS sobre nube e HIPAA](https://www.hhs.gov/hipaa/for-professionals/special-topics/health-information-technology/cloud-computing/index.html), un proveedor que crea, recibe, mantiene o transmite ePHI por cuenta de una entidad cubierta o asociado puede ser un *business associate* y requerir un acuerdo adecuado. Bajo RGPD hay que analizar, entre otras cuestiones, las funciones de responsable y encargado, las instrucciones, los subencargados y posibles transferencias internacionales. No se puede deducir el cumplimiento solo del nombre de una función o de una región anunciada.

## Un modelo de amenazas para el flujo

Un **modelo de amenazas** relaciona activos, límites de confianza, posibles fallos y medidas que necesitan verificarse. No es una lista de controles que convierta por sí sola el sistema en seguro.

| Riesgo | Pregunta de diseño | Evidencia a reunir |
| --- | --- | --- |
| Acceso a otra historia | ¿La autorización comprueba persona, recurso y finalidad? | Pruebas con usuarios y pacientes distintos, revisión de permisos. |
| Envío excesivo | ¿Qué necesita realmente esta tarea? | Contrato de datos y pruebas sobre la salida. |
| Uso o destino inesperado | ¿Qué proveedor, producto, región y usos están autorizados? | Configuración efectiva, acuerdos y revisión de subencargados. |
| Fuga en logs o errores | ¿Se registran prompts, respuestas o identificadores? | Inspección de telemetría y pruebas con marcadores ficticios. |
| Instrucciones maliciosas | ¿El documento puede inducir llamadas o acciones no previstas? | Pruebas adversariales y límites externos a las herramientas. |
| Resumen incorrecto | ¿Puede revisarse contra la fuente antes de utilizarlo? | Evaluación con profesionales y casos representativos. |
| Retención involuntaria | ¿Qué copias quedan en colas, cachés y backups? | Inventario, políticas y comprobaciones de eliminación. |

La revisión humana debe diseñarse para la tarea real: una pantalla que muestre un botón de aprobación no demuestra que la persona haya visto la evidencia relevante. Tampoco corrige por sí misma todos los errores de un resumen.

## Minimizar no es anonimizar

Supongamos que un flujo de prueba solo necesita un indicador ficticio. Una proyección puede construir explícitamente el contenido que saldría, en lugar de copiar todo un objeto y tratar de eliminar campos después:

```python
def build_example_payload(source):
    if not isinstance(source, dict) or type(source.get('symptom_present')) is not bool:
        raise ValueError('expected a boolean symptom_present')
    return {'symptom_present': source['symptom_present']}
```

Si la entrada contiene `{'symptom_present': True, 'note': 'SYNTHETIC-SECRET-42'}`, el resultado solo contiene el booleano. La prueba del [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) comprueba ese caso y rechaza valores que no sean booleanos.

El ejemplo **no autentica**, no autoriza, no cifra ni envía nada. Un único indicador también puede ser dato de salud y, combinado con otros datos o metadatos, identificar a una persona. El código no demuestra anonimización ni que ese indicador sea necesario para una finalidad concreta. En una aplicación real hay que decidir qué información es necesaria para la tarea y qué controles se aplican a todo el flujo.

Puedes ejecutar las pruebas desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

## Qué decisiones documentar antes de una integración real

Define la finalidad y los datos necesarios, identifica responsables y proveedores, y documenta cómo se conceden y revocan accesos. Aclara el uso permitido de entradas y salidas, los subencargados, las ubicaciones, la retención y los procedimientos de eliminación e incidentes. Revisa también si procede una evaluación de impacto y cómo se atienden los derechos aplicables.

Para practicar, toma el [modelo de amenazas completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/threat-model.md), sigue el escenario de timeout y completa las decisiones que faltan para una aplicación ficticia. Después prueba qué pasaría si se restaura una copia anterior a una solicitud de eliminación y documenta qué evidencia necesitarías antes de afirmar que el flujo está controlado.
