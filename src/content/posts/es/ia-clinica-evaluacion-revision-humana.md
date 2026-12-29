---
id: "P134"
title: "Evaluar IA clínica: cómo revisar una extracción y registrar correcciones"
published: "2026-11-26T19:00:00Z"
locale: "es"
translationKey: "clinical-ai-evaluation-human-review"
slug: "ia-clinica-evaluacion-revision-humana"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P093", "P095", "P125-REDACTION", "P126", "P130"]
description: "Mide errores de extracción clínica y prueba una revisión humana ficticia con decisiones y límites explícitos."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "evaluation", "human-in-the-loop", "ai"]
---

Un extractor encuentra la palabra «fiebre» en una nota y la marca como presente. La frase dice «la persona niega fiebre hoy». Si solo medimos que encontró la entidad, podemos contar un acierto mientras el dato estructurado afirma lo contrario.

En la [entrega sobre NLP clínico](/posts/nlp-clinico-entidades-negacion-tiempo-relaciones) distinguimos la entidad de su contexto. Ahora veremos qué medir y cómo presentar una propuesta para que una persona pueda revisarla. El ejercicio interactivo usa solo datos inventados y no es un sistema clínico.

## La puntuación de entidades no cuenta toda la historia

En una evaluación de NER podemos comparar cada entidad predicha con una referencia usando sus límites y tipo. Con coincidencia exacta, una predicción parcial no cuenta como acierto completo. A partir de verdaderos positivos (**TP**), falsos positivos (**FP**) y falsos negativos (**FN**) calculamos:

```text
precisión = TP / (TP + FP)
cobertura = TP / (TP + FN)
F1        = 2 × precisión × cobertura / (precisión + cobertura)
```

Si, en un ejemplo inventado, hay 8 aciertos, 2 predicciones adicionales y 2 entidades omitidas, la precisión y la cobertura son `8/10 = 0,8`; el F1 también es `0,8`. Es una cuenta ilustrativa, no el resultado de un modelo del laboratorio. Hay que definir cómo tratar denominadores cero, anotaciones solapadas y coincidencias parciales antes de comparar sistemas.

Una entidad correcta puede tener mal la **negación**, el sujeto, la fecha o la unidad. Por eso conviene informar cada dimensión con su denominador. Por ejemplo, la precisión de negación podría calcularse sobre las menciones de referencia para las que se ha definido y evaluado ese atributo. Si solo se cuentan las entidades detectadas, las entidades omitidas quedan fuera de esa cifra; deben aparecer en otras métricas.

## Errores que una media puede ocultar

| Qué revisar | Ejemplo ficticio | Pregunta de evaluación |
| --- | --- | --- |
| Negación | «Niega fiebre» se convierte en fiebre afirmada. | ¿Se atribuyó correctamente el estado a cada mención evaluable? |
| Unidad | Una fuente dice `mmol/L` y la salida muestra `mg/dL`. | ¿Se conservó o convirtió correctamente, con las reglas aplicables? |
| Afirmación sin respaldo | La salida añade una dosis que no aparece en la nota. | ¿Hay evidencia suficiente y pertinente para cada campo? |
| Abstención | El sistema no decide ante una frase ambigua. | ¿Cuántos casos se derivan y qué errores permanecen entre los aceptados? |
| Contexto | Un antecedente de la madre se atribuye al paciente. | ¿Se identificó al sujeto y al momento correctos? |

Una cita literal también puede ser insuficiente si ignora una negación, como comprobamos en el [laboratorio de evidencia](/posts/extraccion-clinica-esquema-evidencia-limites). Para investigar estos fallos hacen falta ejemplos revisados, criterios de anotación, acuerdo sobre casos ambiguos y análisis por categoría y población cuando los datos lo permitan.

## La revisión necesita fuente, propuesta y una forma de disentir

Una interfaz de revisión debería permitir contrastar la propuesta con la fuente y su contexto, corregirla o no decidir. También debe poder mostrar qué no se extrajo: si solo aparecen las propuestas del modelo, una entidad omitida puede pasar desapercibida.

```text
Fuente y contexto ──► propuesta ──► revisión
                                      │
                      ┌───────────────┼───────────────┐
                      ▼               ▼               ▼
                  confirmar        corregir       no decidir
                      └───────────────┴───────────────┘
                                      ▼
                    registrar decisión y procedencia
```

La revisión humana no elimina automáticamente el sesgo de automatización: una persona puede confiar demasiado en una sugerencia, especialmente si no dispone de tiempo o evidencia suficiente. La [FDA trata esta cuestión](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software) para determinadas funciones de soporte a decisiones clínicas; su guía tiene un ámbito jurídico concreto y no clasifica por sí sola cualquier aplicación.

## Prueba interactiva con tres casos inventados

Abre la [demostración de revisión](/assets/interactive/clinical-review/index.html). Permite elegir un caso, leer la fuente y la propuesta, y confirmar, corregir, añadir una mención omitida o seleccionar «No decidir», según el caso. El registro aparece en pantalla y se borra al recargar; no se envía a un servidor.

El primer caso propone `affirmed` para una frase que niega fiebre. El segundo propone `mg/dL` cuando el texto ficticio muestra `mmol/L`. El tercero muestra una frase que menciona tos, pero no presenta una propuesta para ese campo: puedes añadir la mención con la etiqueta que elijas o abstenerte. El ejercicio no detecta omisiones automáticamente ni calcula conversiones de unidades; todos los casos y propuestas están preparados de antemano.

La lógica que registra una decisión está en el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records):

```javascript
export function createReview() {
  const log = [];
  return {
    decide(caseId, action, corrected) {
      const item = CASES.find(entry => entry.id === caseId);
      if (!item || !['confirm', 'correct', 'add', 'abstain'].includes(action)) throw new Error('invalid decision');
      if ((action === 'add' && item.proposed !== null) ||
          (['confirm', 'correct'].includes(action) && item.proposed === null)) throw new Error('action unavailable');
      if (action === 'correct' && (!item.choices.includes(corrected) || corrected === item.proposed)) {
        throw new Error('choose a different allowed value');
      }
      if (action === 'add' && !item.choices.includes(corrected)) throw new Error('choose an allowed value');
      const after = action === 'abstain' ? null : ['correct', 'add'].includes(action) ? corrected : item.proposed;
      log.push({caseId, action, before: item.proposed, after});
    },
    events() { return log.map(event => ({...event})); },
  };
}
```

Cada decisión se refiere a la propuesta original del caso; para una omisión, `before: null` y `action: add` registran la adición, mientras que la abstención no registra un valor. Las acciones de confirmar o corregir se rechazan si no hay propuesta; la demostración permite registrar varias decisiones sobre el mismo caso. No hay usuario autenticado, fecha, versión del documento, persistencia ni protección del registro frente a modificaciones. Por eso la lista es un recurso didáctico, **no una auditoría clínica**.

Las pruebas verifican correcciones, adición de una mención omitida, abstención, rechazo de acciones y valores no permitidos y que modificar una copia de los eventos no cambie el registro interno. Otra prueba comprueba botones y mensajes con un DOM simulado. La revisión visual y de teclado en un navegador real sigue pendiente en este entorno.

```bash
node --test packages/clinical-records/tests/review-demo.test.mjs packages/clinical-records/tests/review-ui.test.mjs
```

## Del prototipo a una evaluación responsable

Para una aplicación real hay que definir la tarea, la población y el uso previsto; construir referencias revisadas por profesionales; medir errores relevantes y evaluar qué pasa antes y después de la revisión. También hay que estudiar carga de trabajo, omisiones, desacuerdos y acceso a la evidencia. Un botón de aprobación o un F1 agregado no demuestran seguridad ni eficacia.

Un registro operativo necesita diseñar identidad, integridad, permisos, retención y trazabilidad de la versión del documento, la propuesta y la corrección. Esas decisiones deben respetar la normativa y los acuerdos aplicables. La [OMS recomienda](https://www.who.int/news/item/19-10-2023-who-outlines-considerations-for-regulation-of-artificial-intelligence-for-health) considerar validación, gestión de riesgos e intervención humana según el uso del sistema.

Como ejercicio, revisa los tres casos de la demo y registra una abstención. En el caso de la omisión, explica qué texto respalda la etiqueta que añadirías. Después identifica qué necesitaría una interfaz real para localizar omisiones no previstas por el ejemplo y registrar quién las detectó, con qué versión de la fuente y bajo qué permisos.
