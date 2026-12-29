---
id: "P123"
title: "Datasets clínicos para machine learning: datos sintéticos, referencias y sesgos"
published: "2026-11-25T16:00:00Z"
locale: "es"
translationKey: "clinical-datasets-synthetic-reference-bias"
slug: "datasets-clinicos-sinteticos-referencias-sesgos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P087", "P122"]
description: "Compara datos sintéticos y desidentificados, construye una referencia didáctica y examina límites de representatividad y acceso."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "machine-learning", "synthetic-data", "privacy"]
---

Un sistema extrae correctamente información de cien notas generadas con la misma plantilla. ¿Podemos concluir que funcionará con notas escritas por profesionales en distintos hospitales? Todavía no: puede haber aprendido el formato del generador y no las variaciones del entorno donde se utilizaría.

En la [entrega anterior](/posts/historia-clinica-afirmaciones-contexto-evidencia) anotamos una nota ficticia y conservamos su contexto. Ahora veremos cómo elegir y documentar un dataset, qué significa tener una referencia y qué puede aportar un ejemplo sintético sin confundirlo con evidencia de rendimiento clínico.

## Sintético, desidentificado y anónimo: tres ideas distintas

| Término | Qué describe | Precaución |
| --- | --- | --- |
| **Sintético** | Datos generados artificialmente, por reglas, simulación u otros métodos. | Su utilidad y riesgo dependen de cómo se generaron y de sus fuentes. |
| **Desidentificado** | Datos sobre personas reales que se han transformado para reducir el riesgo de identificación según un procedimiento y contexto. | Quitar nombres por sí solo no elimina todas las vías de identificación. |
| **Anónimo** | Datos que, bajo el criterio jurídico y técnico aplicable, no permiten identificar a una persona teniendo en cuenta los medios relevantes. | No debe afirmarse automáticamente a partir de un cambio de nombres o de una etiqueta. |

Estas palabras no son permisos de uso. Hay que revisar procedencia, finalidad, jurisdicción, licencia, condiciones de acceso y posibles obligaciones del proyecto. Algunos generadores sintéticos pueden entrenarse con datos reales y requerir evaluación de posibles memorias o filtraciones; otros, como el pequeño ejercicio de este artículo, parten de valores inventados a mano.

La [guía del HHS sobre desidentificación](https://www.hhs.gov/hipaa/for-professionals/special-topics/de-identification/index.html) explica métodos contemplados por HIPAA y advierte de un riesgo residual de identificación incluso cuando se aplican correctamente. HIPAA es una norma estadounidense con un ámbito concreto; no equivale automáticamente al análisis de anonimización exigido en otras jurisdicciones.

## Synthea y MIMIC sirven a preguntas diferentes

[Synthea](https://github.com/synthetichealth/synthea) es un simulador de pacientes y trayectorias ficticias que puede exportar datos, entre otros formatos, a FHIR. Resulta útil para desarrollar integraciones y crear escenarios controlados. Sus distribuciones y reglas son una aproximación: no garantizan que un modelo entrenado o evaluado ahí represente a una población real o a otra institución.

[MIMIC-IV](https://physionet.org/content/mimiciv/3.1/) contiene datos desidentificados procedentes de atención real y es de acceso restringido. La página de PhysioNet exige credenciales, formación y un acuerdo de uso para esa versión. Antes de acceder o procesar sus datos hay que comprobar las condiciones vigentes del recurso y las aprobaciones que correspondan. Su procedencia de una población y centros concretos también limita las conclusiones sobre otros entornos.

## Qué es una referencia y quién decide si es correcta

Una **referencia** o *ground truth* es el conjunto de respuestas que usamos como criterio para evaluar una tarea. En extracción puede incluir el fragmento de texto, la entidad, su negación y la persona a la que se refiere. La palabra *gold* suele indicar una referencia revisada bajo un protocolo, no que sea infalible.

```text
Fuentes autorizadas o datos ficticios
               │
               ▼
     seleccionar y versionar casos
               │
               ▼
  definir guía de anotación y unidades
               │
               ▼
  anotar ──► resolver desacuerdos ──► referencia
               │                         │
               └────► evaluar modelo ◄───┘
```

Una referencia útil documenta quién anotó, qué instrucciones siguió, cómo se resolvieron los desacuerdos y qué casos permanecen ambiguos. Si una etiqueta se genera con la misma regla que produce el texto, sirve para comprobar esa regla, pero no es una evaluación independiente de su significado clínico.

Separar entrenamiento, validación y prueba también requiere cuidado. Si varias notas del mismo paciente o de la misma plantilla aparecen a ambos lados de la división, el resultado puede estar inflado por similitud o fuga de información. La estrategia de partición debe corresponder a la pregunta: por ejemplo, generalizar a pacientes nuevos, a otro centro o a un periodo posterior son objetivos diferentes.

## Laboratorio: una observación inventada y una frase

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) incluye esta observación inventada a mano. Tiene forma inspirada en **FHIR R4**, pero no se ha pasado por un validador FHIR y no procede de Synthea. El identificador no corresponde a una persona real.

```json
{
  "resourceType": "Observation",
  "id": "synthetic-temperature",
  "status": "final",
  "code": {"coding": [{"system": "http://loinc.org", "code": "8310-5", "display": "Body temperature"}]},
  "subject": {"reference": "Patient/synthetic-1"},
  "valueQuantity": {"value": 36.5, "unit": "°C", "system": "http://unitsofmeasure.org", "code": "Cel"}
}
```

El generador acepta solo esta forma didáctica y construye una frase y un fragmento de referencia. Rechaza códigos, unidades, sujetos o estados distintos de los previstos. No es un parser general de FHIR ni determina si una temperatura es normal.

```python
import math


def generate(observation):
    coding = observation['code']['coding']
    quantity = observation['valueQuantity']
    value = quantity['value']
    if (observation['resourceType'] != 'Observation' or observation['id'] != 'synthetic-temperature'
            or observation['status'] != 'final'
            or observation['subject']['reference'] != 'Patient/synthetic-1'
            or len(coding) != 1 or coding[0]['system'] != 'http://loinc.org'
            or coding[0]['code'] != '8310-5'
            or quantity['system'] != 'http://unitsofmeasure.org' or quantity['code'] != 'Cel'
            or type(value) not in (int, float) or not math.isfinite(value)):
        raise ValueError('unsupported fixture')
    prefix = 'Se registró una temperatura de '
    evidence = f'{value} °C'
    text = prefix + evidence + '.'
    return {'text': text, 'reference': {'type': 'temperature', 'value': value, 'unit': 'Cel',
            'source': 'Observation/synthetic-temperature', 'start': len(prefix),
            'end': len(prefix) + len(evidence), 'evidence': evidence}}
```

La salida incluye el texto `Se registró una temperatura de 36.5 °C.` y una referencia cuyo fragmento es `36.5 °C`. Los índices siguen la convención `[start, end)` de Python explicada en el artículo anterior. La referencia se deriva de la plantilla y de la entrada; no fue anotada ni validada por profesionales. No demuestra que el texto sea representativo de una nota real.

Ejecuta desde la raíz del repositorio, con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/synthetic_dataset.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Las pruebas cotejan la salida con la referencia guardada y comprueban que se rechazan algunos cambios incompatibles y valores no finitos. La función presupone las claves del ejemplo: un recurso mal formado puede producir otros errores. Para trabajar con datos FHIR diversos hacen falta un parser y un validador adecuados, políticas de manejo de errores y pruebas para los perfiles aplicables. La [especificación de Observation de FHIR R4](https://hl7.org/fhir/R4/observation.html) describe sus campos y reglas.

## Una regla que acierta la plantilla y falla ante variaciones

Para concretar el problema, el archivo [template-evaluation.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fixtures/template-evaluation.json) reúne cinco casos escritos a mano. La tarea del ejemplo consiste en devolver la temperatura registrada y no anulada, o `null` si no hay una medición vigente en esa frase. El extractor de [template_evaluation.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/template_evaluation.py) reconoce únicamente el comienzo «Se registró una temperatura de … °C»; no interpreta el resto de la frase.

| Casos ficticios | Resultado observado |
| --- | --- |
| Dos frases con la redacción familiar | Dos valores correctos. |
| Dos frases que empiezan por «Temperatura medida» | Dos omisiones: la regla no reconoce la paráfrasis. |
| Una frase familiar que aclara que el registro se anuló | Un valor devuelto indebidamente: la regla ignora la anulación. |

La referencia se guarda aparte de la salida del generador, pero sus cinco etiquetas y la regla se prepararon para este ejercicio; **no** son una evaluación ciega ni una referencia clínica independiente. Los casos son conocidos y fueron elegidos para mostrar estos errores. No son un conjunto de prueba representativo y no permiten estimar rendimiento asistencial.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/template_evaluation.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_template_evaluation.py' -v
```

Con la convención del ejercicio —una respuesta correcta por caso y comparación literal del valor— hay dos verdaderos positivos, un falso positivo y dos falsos negativos: precisión `2/3` y cobertura o *recall* `2/4`. Devolver un valor distinto del esperado contaría tanto como falso positivo como falso negativo; si una métrica no tiene denominador, el programa devuelve `null`, no cero. Estas cifras solo describen los cinco ejemplos seleccionados. Una evaluación real necesitaría una definición de tarea y referencia revisadas, muestras suficientes y separaciones acordes con el uso previsto.

```text
Misma plantilla ──► 2/2 aciertos
Paráfrasis      ──► 0/2 aciertos
Registro anulado ─► 1/1 extracción indebida
```

Evitar que una misma persona aparezca en entrenamiento y prueba puede ser importante cuando la pregunta es cómo generaliza el sistema a personas nuevas. Pero ese reparto por sí solo no mide adaptación a hospitales o periodos nuevos: hace falta diseñar esas evaluaciones de forma explícita. Un [estudio de modelos clínicos de lenguaje](https://pmc.ncbi.nlm.nih.gov/articles/PMC11339498/) describe una separación por paciente y reserva validación y prueba durante el preentrenamiento como parte de su protocolo.

## Del ejemplo de laboratorio a una evaluación útil

Una única plantilla comprueba un camino feliz. Para estudiar extracción, prepara casos con distintas formulaciones, negaciones, unidades y datos ausentes, sin convertir valores desconocidos en diagnósticos. Si se emplean casos reales, primero hay que confirmar que su uso y protección están autorizados.

Versiona datos, generador, esquema y particiones. Describe las características de la muestra, los criterios de exclusión y las limitaciones de las etiquetas. Después evalúa errores por categorías y grupos pertinentes, teniendo en cuenta el tamaño de cada grupo y evitando conclusiones con muestras insuficientes. Una buena puntuación sintética es una señal para seguir investigando, no evidencia suficiente de seguridad o validez para uso asistencial.

Como ejercicio, añade otra formulación ficticia y un caso sin valor, registra sus respuestas esperadas por separado y explica de antemano qué debe extraerse. Compara los resultados por tipo de caso y anota las decisiones que necesitarían revisión clínica antes de construir un dataset de evaluación real.
