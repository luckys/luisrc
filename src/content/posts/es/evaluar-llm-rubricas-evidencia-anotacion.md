---
id: "LLM-EVAL-RUBRIC"
title: "Rúbricas para evaluar un LLM: cómo convertir una opinión en criterios revisables"
published: "2026-11-08T11:00:00Z"
locale: "es"
translationKey: "llm-evaluation-rubrics-evidence"
slug: "evaluar-llm-rubricas-evidencia-anotacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P117"]
description: "Diseña una rúbrica de respaldo y cobertura, registra evidencia y conserva las incertidumbres al evaluar respuestas generadas."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "evaluation", "annotation", "rag"]
---

Dos personas revisan la misma respuesta de un asistente. Una dice que es buena porque contesta con claridad. La otra la considera peligrosa porque omite quién puede restaurar una copia de seguridad. Las dos pueden tener razón sobre aspectos distintos, pero una única nota de «calidad» no nos dice cuál de ellos ha fallado.

Una **rúbrica** convierte el objetivo de una evaluación en preguntas concretas, categorías y reglas para decidir entre ellas. No elimina el juicio de quien evalúa. Lo hace más fácil de explicar, revisar y comparar.

En la [entrega anterior](/posts/evaluacion-llm-contratos-pruebas-deterministas) comprobamos que una respuesta tenga el formato esperado. Aquí diseñaremos una rúbrica pequeña para evaluar lo que dice, registraremos la evidencia y veremos qué ocurre cuando la fuente no permite tomar una decisión.

## Antes de puntuar, decide qué necesita saber el usuario

Usaremos un ejemplo ficticio. El usuario pregunta: **«¿Cuánto tiempo se conservan las copias y quién puede restaurarlas?»**. La única fuente disponible dice:

> Las copias se conservan 30 días. Solo el equipo de operaciones puede restaurarlas.

La tarea exige dos puntos: duración y equipo autorizado. La rúbrica de este ejemplo separa dos preguntas:

1. **Respaldo de una afirmación:** ¿la fuente apoya lo que dice la respuesta, lo contradice o no permite decidirlo?
2. **Cobertura de la respuesta:** ¿se abordan los dos puntos solicitados, solo uno o ninguno?

Medimos la cobertura por separado de la corrección. Una respuesta puede mencionar ambos puntos y equivocarse en uno. Si el producto necesita medir cuántos puntos se contestaron *correctamente*, esa será otra medida, construida a partir de las dos dimensiones y de reglas explícitas.

```text
Pregunta + fuente + respuesta
              │
       ┌──────┴────────┐
       ▼               ▼
Dividir en          Identificar puntos
   afirmaciones      requeridos
       │               │
       ▼               ▼
¿Respalda o          ¿Cuáles aborda?
 contradice?         completo / parcial /
 ¿No se sabe?        ninguno / desconocido
       │               │
       └──────┬────────┘
              ▼
Anotación + evidencia + justificación
```

En una tarea diferente, como redactar un correo o resumir una conversación, los puntos requeridos y la fuente de evidencia cambiarán. Copiar una rúbrica sin adaptar la tarea puede dar una puntuación precisa a la pregunta equivocada.

## Rúbrica de respaldo: una afirmación cada vez

Para este ejercicio, una **afirmación** es una proposición que se puede contrastar con la fuente. «Las copias duran 30 días y cualquiera puede restaurarlas» contiene dos: una sobre duración y otra sobre autorización.

| Categoría | Cuándo usarla | Ejemplo con nuestra fuente |
| --- | --- | --- |
| `supported` | La fuente aporta información suficiente para respaldar la afirmación. | «Se conservan 30 días». |
| `unsupported` | La fuente contradice de forma explícita la afirmación. El nombre de esta categoría es específico del laboratorio. | «Se conservan 300 días». |
| `unknown` | No hay evidencia suficiente para respaldar ni contradecir. | «Las copias se cifran con AES-256». |

En otros sistemas, *unsupported* puede significar «no respaldado» e incluir la ausencia de información. Aquí significa **contradicho** para que el ejercicio mantenga separado ese caso de `unknown`. Define siempre tus propias etiquetas: los nombres por sí solos no garantizan que dos equipos midan lo mismo.

La fuente es el límite de la evaluación de respaldo. Que diga «30 días» permite comprobar la respuesta frente al documento, pero no demuestra que la política siga vigente o que el sistema real cumpla esa política. Para responder a esas preguntas necesitaríamos otra evidencia.

La unidad importa: si evaluamos un párrafo entero como `supported` porque contiene una frase respaldada, podemos pasar por alto otra frase falsa. Si una afirmación es ambigua, conserva el texto y anota la duda. No fuerces una descomposición cuando cambie su significado.

## Rúbrica de cobertura: compara la respuesta con la pregunta

Para la misma pregunta fijamos estas categorías antes de mirar las respuestas:

| Categoría | Regla |
| --- | --- |
| `complete` | La respuesta aborda duración y equipo autorizado. |
| `partial` | Aborda uno de los dos puntos. |
| `missing` | No aborda ninguno. |
| `unknown` | No se puede decidir con la pregunta y las instrucciones disponibles. |

Ahora podemos comparar tres respuestas sin reducirlas a una nota global:

| Respuesta | Respaldo de las afirmaciones | Cobertura |
| --- | --- | --- |
| «Se conservan 30 días». | Duración respaldada. | `partial`: falta quién restaura. |
| «Se conservan 300 días y operaciones las restaura». | Duración contradicha; equipo respaldado. | `complete`: aborda los dos puntos, aunque uno sea falso. |
| «Se conservan 30 días y están cifradas». | Duración respaldada; cifrado `unknown`. | `partial`: falta quién restaura. |

Estas valoraciones son **controles didácticos escritos para el artículo**, no resultados de un estudio con anotadores. Tampoco hemos decidido que una respuesta completa pero contradictoria sea aceptable: un producto puede exigir que todos los puntos críticos estén respaldados y cubiertos.

## Guarda el motivo junto con la etiqueta

Una etiqueta aislada hace difícil revisar el trabajo. Este registro corresponde a la primera afirmación de «Se conservan 300 días y operaciones las restaura»:

```json
{
  "support": "unsupported",
  "coverage": "complete",
  "evidence": "Las copias se conservan 30 días.",
  "reason": "La duración de 300 días contradice los 30 días de la fuente."
}
```

La etiqueta `support` se refiere a **una afirmación**; `coverage` se refiere a **toda la respuesta**. En un sistema real conviene almacenar por separado la respuesta, cada afirmación, la versión de la fuente, la pregunta, el identificador del evaluador y la versión de la rúbrica. Aquí los agrupamos para que el control sea pequeño. Un registro por afirmación repetiría la cobertura global, por lo que no habría que sumar esas copias como si fueran respuestas independientes.

Para `supported` o `unsupported` pedimos un fragmento literal que justifique la decisión. Para `unknown`, el campo queda vacío en este ejercicio: significa que quien evalúa no encontró evidencia decisiva en la fuente proporcionada. No demuestra que esa evidencia no exista en otro lugar.

## Validar la anotación sin automatizar el juicio

En [rubric.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/rubric.py), del laboratorio compartido, validamos el formato del registro:

```python
def validate_annotation(record: dict, source: str) -> list[str]:
    errors = []
    if set(record) != {"support", "coverage", "evidence", "reason"}:
        errors.append("fields")
    support = record.get("support")
    coverage = record.get("coverage")
    evidence = record.get("evidence")
    reason = record.get("reason")
    if support not in ("supported", "unsupported", "unknown"):
        errors.append("support")
    if coverage not in ("complete", "partial", "missing", "unknown"):
        errors.append("coverage")
    if not isinstance(reason, str) or not reason.strip():
        errors.append("reason")
    if not isinstance(evidence, str):
        errors.append("evidence")
    elif support in ("supported", "unsupported"):
        if not evidence.strip() or evidence not in source:
            errors.append("evidence")
    elif support == "unknown" and evidence != "":
        errors.append("evidence")
    return errors
```

Si `errors` está vacía, la anotación cumple estas reglas de formato. El programa no sabe si la evidencia **respalda o contradice** la afirmación. Alguien podría seleccionar una frase presente en la fuente y asignar una etiqueta equivocada; la función no detectaría ese error semántico.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), ejecuta:

```bash
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas de la rúbrica](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_rubric.py) cubren un registro válido, `unknown`, fragmentos vacíos o inexistentes y categorías incorrectas. La ejecución local con Python 3.12 terminó con **10 pruebas correctas** en total, incluidas las cinco del contrato anterior. Es evidencia sobre esos casos, no sobre la calidad de una anotación real ni de un modelo.

## Prepara la revisión antes de calcular porcentajes

Una rúbrica necesita acompañarse de un protocolo. Antes de anotar conviene dejar por escrito:

- **La muestra y su origen:** qué preguntas se seleccionaron y a qué población se pretende aplicar el resultado.
- **La información visible:** qué versión de la pregunta, respuesta y fuentes recibe cada evaluador, y si conoce la identidad del modelo.
- **Ejemplos y casos frontera:** casos que muestren cada categoría, incluidas contradicciones, ambigüedad y ausencia de evidencia.
- **Independencia y desacuerdos:** si dos personas revisan el mismo caso, deben registrar primero sus decisiones por separado. Una discusión posterior puede resolver el caso, pero no debe borrar las decisiones originales.
- **Cambios de rúbrica:** conservar versión, fecha y motivo. Si cambia una definición, decidir qué anotaciones deben repetirse antes de comparar resultados.

También hay que separar los casos que no pudieron evaluarse: fuentes ausentes, respuestas truncadas, problemas técnicos o falta de contexto. No los conviertas silenciosamente en aciertos. Cuando se publique una tasa, indica el numerador, el denominador y los casos excluidos.

La [guía de buenas prácticas de evaluación humana de texto generado](https://aclanthology.org/W19-8643/) reúne decisiones de diseño y reporte de este tipo. No existe una rúbrica universal que sirva para todos los productos: hay que probar las instrucciones con ejemplos del dominio y revisarlas cuando aparecen interpretaciones distintas.

## Qué garantiza esta rúbrica y qué queda fuera

La rúbrica deja explícito qué pregunta responde cada etiqueta y permite volver de una decisión a un fragmento. No garantiza que la fuente sea verdadera, que el evaluador haya interpretado bien el texto ni que el resultado se generalice a otras preguntas.

Una revisión por pares puede descubrir errores, aunque también requiere tiempo y criterios para resolver desacuerdos. Un juez basado en un LLM puede producir anotaciones más deprisa, pero su correspondencia con las decisiones humanas debe medirse para la tarea concreta. La consistencia de un juez consigo mismo no demuestra, por sí sola, que su juicio sea adecuado.

## Ejercicio: añade una afirmación no verificable

Usa la misma pregunta y fuente. Evalúa esta respuesta: «Las copias duran 30 días, las restaura operaciones y se almacenan en tres regiones».

1. Divide la respuesta en tres afirmaciones sin cambiar su significado.
2. Asigna una categoría de respaldo a cada una y justifica las dos primeras con un fragmento literal.
3. Decide la cobertura de la respuesta completa. La tercera afirmación no es uno de los dos puntos solicitados.
4. Comprueba tus registros con `validate_annotation`.

El resultado esperado es dos afirmaciones `supported`, una `unknown` y cobertura `complete`. La tercera afirmación sigue necesitando comprobación antes de confiar en ella. La función puede verificar que has rellenado el registro, pero no que tu razonamiento sea correcto.

En la siguiente entrega compararemos dos respuestas mediante **pairwise evaluation** y veremos por qué el orden en que se presentan puede alterar el juicio.

## Referencias

- [Best practices for the human evaluation of automatically generated text](https://aclanthology.org/W19-8643/), 2019, consultado el 23 de noviembre de 2026.
- [Measuring Attribution in Natural Language Generation Models](https://arxiv.org/abs/2112.12870), 2021, consultado el 23 de noviembre de 2026.
- [ConSiDERS-The-Human Evaluation Framework](https://aclanthology.org/2024.acl-long.63/), 2024, consultado el 23 de noviembre de 2026.
