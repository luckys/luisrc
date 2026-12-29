---
id: "P129"
title: "FHIR R4 desde cero: recursos y referencias en un caso ficticio"
published: "2026-11-26T13:00:00Z"
locale: "es"
translationKey: "fhir-r4-resources-references-fictional-case"
slug: "fhir-r4-recursos-referencias-caso-ficticio"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P021", "P022", "P122"]
description: "Conoce recursos FHIR R4 y sus referencias mediante un caso ficticio, distinguiendo una comprobación local de una validación completa."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "fhir", "interoperability", "data-modeling"]
---

Dos aplicaciones intercambian un JSON con los campos `patient`, `visit` y `result`. Ambas pueden leerlo, pero ¿significa `result` un diagnóstico, una observación o el texto de un informe? El formato JSON garantiza una sintaxis compartida; no define por sí solo el significado de los datos.

**FHIR**, de HL7, proporciona modelos y reglas para representar e intercambiar información sanitaria. En esta entrega usaremos la versión **R4**, 4.0.1, para recorrer recursos y referencias con un caso ficticio. El ejemplo no contiene datos de pacientes. En la siguiente entrega lo validaremos con la herramienta oficial y documentaremos sus advertencias y límites.

## Qué aporta un recurso FHIR

Un **resource** es una unidad con un tipo, elementos definidos y reglas específicas. Puede representarse en JSON o XML. Su tipo indica qué clase de información modela; los elementos describen sus atributos y relaciones.

La especificación distingue, por ejemplo, una [Observation](https://hl7.org/fhir/R4/observation.html) de una condición clínica. Una observación puede representar una medición o hallazgo; un diagnóstico se modela normalmente con un recurso apropiado como `Condition` o una impresión clínica, según el caso. El hecho de que una observación contenga texto no la convierte automáticamente en un diagnóstico.

Usar nombres de recursos en un JSON no garantiza interoperabilidad. También importan los campos obligatorios, tipos, terminologías, perfiles acordados, referencias y las capacidades reales de los sistemas que intercambian los datos.

## Un caso, seis recursos

El laboratorio agrupa estos recursos ficticios en un `Bundle` de tipo `collection`:

```text
                  Patient/p1
                  ▲   ▲   ▲
                  │   │   └──────────── DocumentReference/d1
                  │   └──────────────── MedicationStatement/m1
                  │
          Encounter/e1
            ▲     ▲
            │     └──────────────────── Observation/o1
            └────────────────────────── Condition/c1
```

Las flechas resumen relaciones del ejemplo, no todos los campos disponibles. `Condition`, `Observation` y `MedicationStatement` también apuntan al paciente; `DocumentReference` apunta al paciente y en este ejemplo no tiene una referencia al encuentro.

| Recurso | Función en el caso ficticio |
| --- | --- |
| `Patient` | Identifica el recurso que representa a la persona atendida. |
| `Encounter` | Describe un encuentro de atención. |
| `Condition` | Representa una condición documentada. |
| `Observation` | Representa una observación o hallazgo. |
| `MedicationStatement` | Registra una afirmación sobre el uso de medicación; no equivale por sí sola a una prescripción o administración. |
| `DocumentReference` | Describe y referencia contenido documental. |

La especificación de [MedicationStatement](https://hl7.org/fhir/R4/medicationstatement.html) distingue la afirmación sobre medicación de otros recursos relacionados. [DocumentReference](https://hl7.org/fhir/R4/documentreference.html) tiene sus propios campos para identificar el documento, su sujeto y el contenido o su ubicación.

## Identificadores y referencias

Un recurso puede tener un `id` lógico en el ámbito correspondiente. Una referencia como `Patient/p1` indica el tipo y el identificador relativo; para resolverla en una integración real hay que considerar el contexto, la URL base y las reglas aplicables. Un `id` lógico no debe confundirse automáticamente con un identificador de historia clínica o una identidad verificada.

Este fragmento de nuestro caso relaciona la observación con un paciente y un encuentro:

```json
{
  "resourceType": "Observation",
  "id": "o1",
  "status": "final",
  "code": {"text": "Observación ficticia"},
  "subject": {"reference": "Patient/p1"},
  "encounter": {"reference": "Encounter/e1"}
}
```

El campo `code.text` conserva una descripción de demostración; no asignamos un código clínico real. Como vimos en [terminologías clínicas](/posts/terminologias-clinicas-snomed-loinc-rxnorm-icd), seleccionar un código adecuado requiere contexto, sistema y versión. `status: final` describe el estado del recurso según su modelo; no certifica que su contenido sea correcto.

## Elementos, cardinalidad y extensiones

Cada recurso define elementos con tipos y cardinalidades. Una cardinalidad `0..1` permite que el elemento falte o aparezca una vez; `1..1` exige uno. La definición concreta depende del recurso y de los perfiles aplicables. No todos los vínculos del ejemplo son obligatorios en FHIR base: algunos son exigencias que hemos impuesto solo al ejercicio.

FHIR también contempla **extensions** para información que no forma parte de los elementos base. Una extensión necesita una definición identificable y debe seguir las reglas del estándar y los acuerdos de intercambio. Añadir campos arbitrarios a un JSON no equivale a definir una extensión interoperable. La [documentación de extensiones de FHIR R4](https://hl7.org/fhir/R4/extensibility.html) explica su estructura y uso.

## Laboratorio: comprobar referencias seleccionadas

El [caso completo y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) contienen un `Bundle` con los seis recursos. Las URLs de `fullUrl` utilizan el dominio reservado `.invalid` como identificadores ficticios y no se consultan en red.

La siguiente comprobación busca algunas referencias relativas por `resourceType/id` dentro del archivo. Es una regla local de este ejemplo, no un algoritmo general de resolución FHIR:

```python
FIELDS = {
    'Encounter': {'subject': 'Patient'},
    'Condition': {'subject': 'Patient', 'encounter': 'Encounter'},
    'Observation': {'subject': 'Patient', 'encounter': 'Encounter'},
    'MedicationStatement': {'subject': 'Patient', 'context': 'Encounter'},
    'DocumentReference': {'subject': 'Patient'},
}


def check_links(bundle):
    errors = []
    resources = [entry['resource'] for entry in bundle['entry']]
    keys = [f"{resource['resourceType']}/{resource['id']}" for resource in resources]
    if len(set(keys)) != len(keys):
        errors.append('duplicate resource key')
    for resource in resources:
        for field, target_type in FIELDS.get(resource['resourceType'], {}).items():
            reference = resource.get(field, {}).get('reference')
            if not isinstance(reference, str) or not reference.startswith(target_type + '/') or reference not in keys:
                errors.append(f"{resource['resourceType']}/{resource['id']}: invalid {field}")
    return errors
```

Ejecuta desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/fhir_example.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

La salida `selected_link_errors: []` indica que los vínculos que esta función examina coinciden con claves presentes en el archivo. Las pruebas modifican un paciente y un encuentro referenciados, duplican una clave y eliminan un `subject` para comprobar que se detectan esos casos.

La función presupone la estructura del fixture y exige algunas referencias que podrían ser opcionales en FHIR base. No valida `fullUrl`, cardinalidades, valores, terminologías, extensiones, perfiles ni coherencia clínica. Tampoco comprueba que todos los recursos se refieran al mismo paciente. Por tanto, una lista vacía de errores **no demuestra conformidad FHIR**.

## Una referencia resuelta puede apuntar al sujeto equivocado

Para ver la diferencia entre existencia y coherencia, añade un segundo recurso ficticio `Patient/p2` y cambia el `subject` de `Observation/o1` a `Patient/p2`, manteniendo su encuentro `Encounter/e1`. El encuentro sigue apuntando a `Patient/p1`. Todos esos identificadores existen, así que `check_links` no informa de un enlace roto. Pero el caso que diseñamos exige que la observación y el encuentro se refieran al mismo paciente.

```text
Observation/o1 ── subject ──► Patient/p2
      │
      └─ encounter ──► Encounter/e1 ── subject ──► Patient/p1
```

El segundo comprobador, [fhir_patient_consistency.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fhir_patient_consistency.py), aplica esa regla **solo al fixture**: primero exige que las referencias seleccionadas se resuelvan y que no haya claves duplicadas; después compara las referencias de sujeto de cada `Condition`, `Observation` y `MedicationStatement` con la del encuentro correspondiente. En el caso alterado identifica `Observation/o1` como discrepante. Las pruebas incluyen también el caso original y rechazan una comparación con enlaces rotos o duplicados.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/fhir_patient_consistency.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_fhir_patient_consistency.py' -v
```

Esta es una regla acordada para el ejemplo, no una afirmación de que FHIR exija esa igualdad para todos los recursos y situaciones. El comprobador presupone la forma concreta del archivo, no verifica identidades reales ni autorización y no sustituye al validador de la siguiente entrega. Por ejemplo, [FHIR R4 permite](https://hl7.org/fhir/R4/observation.html) que el sujeto de una observación sea, según el caso, un paciente, grupo, dispositivo o ubicación; nuestro ejercicio solo admite referencias relativas a pacientes presentes en el archivo. Las [reglas de referencias FHIR](https://hl7.org/fhir/R4/references.html) también contemplan formas que el laboratorio no resuelve, como referencias absolutas e internas.

## Qué falta para intercambiar el caso

Antes de llevar un modelo a una integración real hay que elegir la versión, los perfiles y terminologías acordados, validar los recursos con herramientas adecuadas y comprobar cómo se resuelven las referencias en el contexto de intercambio. También hacen falta autenticación, autorización y protección de datos: FHIR describe recursos y mecanismos de intercambio, pero el JSON por sí mismo no concede ni restringe acceso.

Como ejercicio, cambia `Encounter/e1` por `Encounter/inexistente` en una copia del fixture y observa el error del comprobador. Después devuelve la referencia original, añade otro paciente y comprueba la diferencia entre resolución y coherencia. En la siguiente entrega abordaremos bundles, perfiles y validación formal con más detalle.
