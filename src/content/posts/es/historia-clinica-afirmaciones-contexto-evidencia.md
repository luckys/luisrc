---
id: "P122"
title: "Cómo leer una nota clínica antes de extraer datos: negación, tiempo y contexto"
published: "2026-11-25T15:00:00Z"
locale: "es"
translationKey: "clinical-note-assertions-context-evidence"
slug: "historia-clinica-afirmaciones-contexto-evidencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: []
description: "Distingue diagnósticos, observaciones, sospechas y antecedentes en una nota ficticia conservando su contexto y evidencia."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "clinical-nlp", "data-modeling", "interoperability"]
---

Una nota dice «la madre tuvo diabetes». Un sistema detecta la palabra *diabetes* y la guarda como diagnóstico de la persona atendida. La palabra estaba en el texto, pero el dato creado es incorrecto: se refería a otra persona y a un antecedente.

Antes de automatizar la extracción de información clínica, conviene entender qué se está afirmando, quién es el sujeto y qué contexto acompaña cada mención. En esta primera entrega trabajaremos con una nota inventada y una anotación manual. No contiene datos de pacientes y no sirve para tomar decisiones asistenciales.

## Historia clínica, encuentro y documento

Una **historia clínica electrónica** o **EHR** reúne información sanitaria registrada a lo largo del tiempo. Un **encounter** es un contacto o episodio de atención, como una consulta o un ingreso. Durante un encuentro pueden generarse notas, informes y resultados; la historia puede relacionar información de muchos encuentros distintos.

```text
Historia clínica de una persona ficticia
  ├── Encuentro A
  │     ├── Nota de consulta
  │     └── Resultado de una prueba
  └── Encuentro B
        ├── Informe clínico
        └── Cambios en la medicación documentada
```

Este dibujo es una simplificación conceptual, no un esquema universal de base de datos. Los sistemas difieren en su organización, y un informe puede incorporar información de más de una fuente. También importa distinguir cuándo ocurrió algo de cuándo se escribió o recibió el documento.

## Diagnóstico, observación y medicación no significan lo mismo

Un **diagnóstico** registra una evaluación sobre una condición. Una **observación** puede recoger una medición, un hallazgo o una respuesta. Un **informe** puede agrupar una interpretación y resultados. Un registro de **medicación** puede describir, entre otras cosas, una prescripción, una administración o lo que la persona afirma haber tomado; esos hechos no son intercambiables.

Un diagnóstico registrado tampoco significa que el software pueda verificarlo por sí solo o que siga activo. Para interoperar se utilizan modelos y estándares que diferencian tipos de información y sus relaciones. Por ejemplo, la documentación de HL7 FHIR R4 describe [Encounter](https://hl7.org/fhir/R4/encounter.html), [Observation](https://hl7.org/fhir/R4/observation.html) y [DiagnosticReport](https://hl7.org/fhir/R4/diagnosticreport.html). En esta entrega usamos categorías didácticas propias; el ejemplo no es un recurso FHIR ni pretende establecer un mapeo completo.

## Una mención necesita contexto

Considera estas frases inventadas:

| Texto | Interpretación para el ejercicio | Qué no debemos asumir |
| --- | --- | --- |
| «Diagnóstico registrado: hipertensión» | Hay una afirmación de diagnóstico en la nota. | Que conocemos su fecha de inicio o su estado actual. |
| «Niega fiebre hoy» | Se documenta la negación de fiebre en el momento indicado. | Que la persona nunca tuvo fiebre. |
| «Se considera posible anemia; pendiente de valoración» | Hay una posibilidad pendiente de valoración. | Que se haya confirmado un diagnóstico. |
| «La madre tuvo diabetes» | Se documenta un antecedente referido a la madre. | Que la persona atendida tenga diabetes. |
| «Tomó un medicamento en el pasado, sin nombre ni dosis documentados» | Hay una referencia histórica a medicación. | El nombre, la dosis o una prescripción vigente. |

En el ejercicio asumimos que las frases sin otro sujeto explícito se refieren a la persona atendida. En un documento real esa atribución puede ser ambigua y debe revisarse con el contexto. **Documentado** significa que la nota contiene la afirmación, no que el laboratorio haya verificado su verdad clínica.

Cuatro atributos ayudan a no perder información:

- **Polaridad:** si se afirma o niega la mención en ese contexto.
- **Certeza:** si se presenta como posible, confirmada u otra categoría definida por el esquema de anotación.
- **Experiencer:** la persona a la que se refiere, por ejemplo, paciente o familiar.
- **Temporalidad:** si el texto sitúa el hecho en el presente, en el pasado o no da información suficiente.

Los atributos no sustituyen el texto original. La frase «no se descarta anemia», por ejemplo, no equivale a «se descarta anemia»: una regla que busque la palabra «no» sin considerar su alcance puede cambiar el significado. El trabajo original sobre [ConText](https://pmc.ncbi.nlm.nih.gov/articles/PMC2757457/) estudia negación, temporalidad y experiencer y muestra por qué el contexto de las expresiones importa.

## Laboratorio: anotar una nota ficticia

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) contiene la nota completa y las cinco etiquetas asignadas manualmente. Cada etiqueta conserva una frase de evidencia y sus posiciones dentro de la cadena. Esta función crea una anotación a partir de un fragmento conocido del ejemplo:

```python
def annotate(identifier, evidence, kind, polarity, certainty, experiencer, temporality):
    start = NOTE.index(evidence)
    return {'id': identifier, 'start': start, 'end': start + len(evidence),
            'evidence': evidence, 'kind': kind, 'polarity': polarity,
            'certainty': certainty, 'experiencer': experiencer, 'temporality': temporality}
```

Por ejemplo, para «Niega fiebre hoy» la etiqueta guarda `polarity: negated`, `experiencer: patient` y `temporality: current`. La frase completa se conserva como evidencia, no solo la palabra «fiebre». La función usa la primera coincidencia de `evidence`; si una frase aparece varias veces habría que seleccionar la mención concreta y no depender de `index`.

Para comprobar que el fragmento almacenado sigue coincidiendo con la nota, el laboratorio usa esta función:

```python
def validate(note, annotations):
    errors = []
    for item in annotations:
        start, end = item['start'], item['end']
        if (type(start) is not int or type(end) is not int or not 0 <= start < end <= len(note)
                or note[start:end] != item['evidence']):
            errors.append(item['id'])
    return errors
```

Desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/annotations.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

La ejecución muestra cinco anotaciones y `invalid_evidence_ids: []`. Las pruebas comprueban que los fragmentos coinciden, que se detectan offsets inválidos y que algunas etiquetas esperadas se conservan. Esto **no valida la interpretación clínica**, no demuestra que la anotación sea completa ni detecta menciones por sí solo.

Las posiciones usan índices de cadenas de Python y el intervalo `[start, end)`: incluyen `start` y excluyen `end`. No son offsets en bytes ni necesariamente índices UTF-16 usados por otros entornos. Si el texto cambia, incluso por normalización Unicode, las posiciones pueden dejar de apuntar al mismo lugar; conviene versionar el documento y definir una convención compartida.

## Una evidencia correcta puede tener una etiqueta incorrecta

Supongamos que dos conjuntos de anotaciones apuntan exactamente a «La madre tuvo diabetes», pero uno asigna `experiencer: mother` y el otro `experiencer: patient`. Ambos pasan la comprobación literal: los caracteres seleccionados coinciden con la nota. Sin embargo, atribuyen la condición a personas distintas. La coincidencia del texto comprueba el anclaje, no la interpretación.

```text
Nota ──► «La madre tuvo diabetes»
              ├─ mismo intervalo ──► evidencia literal válida
              ├─ experiencer: mother
              └─ experiencer: patient ──► desacuerdo que revisar
```

El ejercicio [compare_annotations.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/compare_annotations.py) compara dos listas por identificadores ya alineados y exige que cada evidencia coincida con el texto. Primero separa los identificadores presentes solo en una lista y los intervalos distintos; después compara los atributos de los intervalos idénticos. Así evita contar un desacuerdo de límites como si fuese simplemente un desacuerdo de polaridad o sujeto.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/compare_annotations.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_compare_annotations.py' -v
```

El ejemplo copia las cinco etiquetas originales y cambia deliberadamente el sujeto de `a4` a `patient`: devuelve cinco intervalos alineados y señala una diferencia en `experiencer`. **No son anotaciones de dos personas** ni una medición de acuerdo humano; el programa tampoco decide cuál es correcta. Las pruebas cubren además intervalos distintos, identificadores ausentes, duplicados y evidencia inválida. El comparador presupone que los identificadores ya indican la misma mención y que los campos existen: no resuelve automáticamente solapamientos ni encuentra menciones omitidas por ambas listas.

En un proyecto de anotación, dos personas pueden etiquetar de forma independiente una muestra con instrucciones acordadas, comparar primero las menciones y después sus atributos, y revisar los desacuerdos con el equipo responsable. Conviene conservar las decisiones anteriores a la revisión: calcular el acuerdo solo después del consenso ocultaría las diferencias iniciales. También hay que declarar qué se cuenta como coincidencia —intervalo exacto o solapamiento, por ejemplo— y sobre qué denominador se calcula cada medida. El estudio de [anotación de negación en español clínico](https://aclanthology.org/W17-1808/) distingue el acuerdo sobre marcadores del acuerdo sobre acontecimientos negados; no son necesariamente la misma tarea.

## Qué hacer cuando el texto no basta

Una extracción responsable puede registrar un valor como desconocido o marcar una afirmación para revisión. En la última frase no hay nombre ni dosis del medicamento; rellenarlos a partir de lo que «suele» aparecer produciría información inventada. Del mismo modo, el contexto puede contener contradicciones, abreviaturas, errores o referencias a distintos momentos.

Antes de aplicar un esquema a datos reales se necesitan criterios de anotación acordados con profesionales, control de calidad, protección de datos y validación adecuada al uso previsto. Como ejercicio, cambia «La madre tuvo diabetes» por «La persona niega antecedentes familiares de diabetes» y anota de nuevo la frase sin reutilizar automáticamente la etiqueta anterior. Compara después tu interpretación con otra persona y documenta cualquier desacuerdo.
