---
id: "P126"
title: "NLP clínico: detectar una entidad no basta para entender la nota"
published: "2026-11-25T20:00:00Z"
locale: "es"
translationKey: "clinical-nlp-entities-negation-time-relations"
slug: "nlp-clinico-entidades-negacion-tiempo-relaciones"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P107", "P122", "P125-REDACTION"]
description: "Distingue entidades clínicas, negación, temporalidad, sujeto y relaciones mediante ejemplos ficticios y pruebas controladas."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "clinical-nlp", "ner", "data-extraction"]
---

Cinco notas contienen la palabra «diabetes». Una registra un diagnóstico actual, otra niega que esté presente y una tercera habla de la madre. Si un sistema guarda las cinco menciones como el mismo diagnóstico del paciente, reconocer la palabra no ha resuelto el problema.

En el [primer artículo de la serie](/posts/historia-clinica-afirmaciones-contexto-evidencia) distinguimos esas afirmaciones al leer una nota. Ahora veremos cómo representarlas en una tarea de **clinical NLP**, cómo asociar datos a una medicación y qué se puede comprobar con un laboratorio pequeño. Todos los textos son ficticios y no se utilizan para decisiones asistenciales.

## De la entidad a la afirmación

Un sistema de **named entity recognition** o **NER** identifica fragmentos del texto y les asigna una categoría, por ejemplo una enfermedad, un síntoma o un medicamento. Según el objetivo, una fase posterior puede relacionar la mención con un concepto normalizado y determinar sus atributos de contexto.

```text
«Su madre tuvo diabetes.»
    │      │      │
    │      │      └── entidad mencionada: diabetes
    │      └───────── referencia temporal: pasado
    └──────────────── experiencer: madre
```

Una representación útil necesita conservar el fragmento original, su posición y el documento o versión del que procede. A esos datos podemos añadir el **assertion status**, que describe cómo se presenta la mención: afirmada, negada o posible según el esquema del proyecto. La lista exacta de etiquetas y sus límites deben definirse antes de anotar.

| Frase ficticia | Afirmación | Experiencer | Tiempo en este ejercicio |
| --- | --- | --- | --- |
| Diagnóstico actual de diabetes. | Afirmada | Paciente | Actual |
| No presenta diabetes. | Negada | Paciente | Actual |
| Su madre tuvo diabetes. | Afirmada | Madre | Pasado |
| Se considera posible diabetes. | Posible | Paciente | Actual, posibilidad planteada |
| Antecedente personal de diabetes. | Afirmada | Paciente | Pasado |

Estas son etiquetas de un ejercicio, no hechos sobre personas reales. En una historia clínica, «antecedente» no demuestra por sí solo que una condición haya desaparecido: puede seguir siendo relevante. Tampoco todas las frases tendrán suficiente información para asignar fecha, estado o sujeto sin ambigüedad.

## La negación tiene alcance

Buscar una palabra como «no» en cualquier lugar de la frase puede invertir el significado. «No presenta diabetes» y «no se descarta diabetes» no dicen lo mismo. También hay que decidir a qué mención afecta una expresión cuando aparecen varios conceptos o cambian las frases.

El algoritmo [ConText](https://pmc.ncbi.nlm.nih.gov/articles/PMC2757457/) estudia señales y alcance para atributos como negación, temporalidad y experiencer. Sus reglas y evaluación corresponden a sus datos e idioma: no basta con copiar sus disparadores para garantizar un resultado en notas españolas o en otro centro.

Una estrategia práctica es conservar categorías como `unknown` o enviar casos a revisión cuando el sistema no puede atribuir un contexto con suficiente evidencia. La abstención también puede fallar y necesita medirse; devolver una etiqueta segura para una frase desconocida no convierte la salida en correcta.

## Laboratorio: cinco frases y una abstención

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) utiliza una tabla de frases completas y sus etiquetas. Es deliberadamente limitado: **no es NER**, no analiza notas nuevas y no implementa ConText. Sirve como referencia ejecutable para comprobar que los cinco ejemplos no se colapsan en una misma categoría.

```python
RULES = {
    'Diagnóstico actual de diabetes.': ('affirmed', 'patient', 'current'),
    'No presenta diabetes.': ('negated', 'patient', 'current'),
    'Su madre tuvo diabetes.': ('affirmed', 'mother', 'past'),
    'Se considera posible diabetes.': ('possible', 'patient', 'current'),
    'Antecedente personal de diabetes.': ('affirmed', 'patient', 'past'),
}


def classify(text):
    fields = RULES.get(text)
    if fields is None:
        return None
    start = text.index('diabetes')
    assertion, experiencer, time = fields
    return {'concept': 'diabetes', 'start': start, 'end': start + len('diabetes'),
            'assertion': assertion, 'experiencer': experiencer, 'time': time}
```

Para «No presenta diabetes.» devuelve un rango que apunta a `diabetes`, con `negated`, `patient` y `current`. Para «No se descarta diabetes.» devuelve `None`, porque esa frase no figura en la tabla. Esto no constituye una interpretación automática de la incertidumbre: simplemente evita asignar una etiqueta inventada a una entrada no contemplada.

Ejecuta desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/assertion_baseline.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Las pruebas verifican las cinco etiquetas, los rangos y la abstención ante cuatro entradas distintas. No evalúan generalización: incluso un cambio de puntuación o una frase adicional hace que la tabla devuelva `None`. Un sistema real necesitaría manejar variantes, abreviaturas, múltiples menciones y errores de entrada, además de evaluar cada atributo contra una referencia independiente.

## Una señal de negación no afecta necesariamente a toda la oración

Considera dos frases inventadas con las mismas dos menciones. En el esquema didáctico, la primera niega fiebre y afirma tos; la segunda afirma fiebre y niega tos:

```text
No presenta [fiebre], pero refiere [tos].
              negada                 afirmada

Refiere [fiebre]; no presenta [tos].
          afirmada              negada
```

Una regla que asigne `negated` a **todas** las menciones de cualquier oración que contenga la palabra «no» acierta una mención en cada frase y se equivoca en la otra. Además, en «No se descarta fiebre, pero niega tos» la misma regla convierte la fiebre posible en negada. En ese último ejemplo acierta la etiqueta de `tos` por coincidencia: la regla solo busca «no», no entiende «niega».

El ejercicio [negation_scope.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/negation_scope.py) compara esa regla deliberadamente deficiente con etiquetas asignadas a mano para seis menciones en tres frases. Los fragmentos ya están identificados: no se evalúa detección de entidades. La ejecución acierta tres de seis etiquetas, una cifra descriptiva de ejemplos seleccionados, no una estimación de rendimiento. La función rechaza una mención ausente o repetida porque no sabe a qué ocurrencia se refiere la etiqueta.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/negation_scope.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_negation_scope.py' -v
```

En un sistema de reglas más elaborado habría que definir señales, su dirección, posibles límites de alcance y expresiones que parecen negar algo sin hacerlo. Por ejemplo, NegEx distingue señales de negación, expresiones de pseudonegación y términos que pueden terminar el alcance; su [adaptación a varios idiomas](https://pmc.ncbi.nlm.nih.gov/articles/PMC3923890/) también muestra que una traducción literal de las señales no resuelve todas las ambigüedades. El ejemplo de este artículo **no implementa NegEx** y no debe utilizarse para interpretar historias clínicas.

## Medicamento y dosis: detectar dos entidades no explica su relación

Imagina esta frase puramente didáctica: «En el ejemplo, medicamento A: 5 mg; medicamento B: 10 mg». Detectar dos nombres y dos cantidades no dice por sí solo qué cantidad corresponde a cada uno. Una extracción estructurada necesita también relaciones respaldadas por el texto:

```text
medicamento A ── dosis documentada ──► 5 mg
medicamento B ── dosis documentada ──► 10 mg
```

La frase no indica vía, frecuencia ni duración. Esos campos deben quedar desconocidos, no completarse por proximidad o por lo habitual. En una nota real también puede haber cambios de dosis, negaciones o menciones históricas. El trabajo sobre [extracción de medicaciones y relaciones](https://pmc.ncbi.nlm.nih.gov/articles/PMC7489056/) ilustra la separación entre detectar entidades y asignar relaciones; no valida este ejemplo.

## Evaluar cada eslabón por separado

Para construir una referencia, define qué constituye una entidad, cómo se anotan sus límites, qué etiquetas de contexto se permiten y cuándo se marca una relación como incierta. Conserva el texto y su versión para comprobar los offsets. Revisa desacuerdos con personas capacitadas en el dominio y documenta la resolución.

Mide errores de entidad, contexto y relación por separado. Si una entidad se detecta pero se atribuye al familiar equivocado, una métrica de NER aislada puede contarla como acierto aunque el dato estructurado final sea incorrecto. También conviene evaluar el resultado completo y la proporción de casos enviados a revisión.

Como ejercicio, añade dos frases ficticias con dos menciones y marca manualmente a qué concepto afecta cada negación. Incluye una variante con «niega» sin la palabra «no» y explica por qué falla la regla. Compara tu anotación con la de otra persona antes de decidir qué sistema probarías. No uses este laboratorio para procesar notas reales.
