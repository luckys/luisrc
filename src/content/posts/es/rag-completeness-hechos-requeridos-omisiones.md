---
id: "RAG-COMPLETENESS"
title: "Completitud en un RAG: detectar lo que una respuesta deja sin contestar"
published: "2026-11-07T14:00:00Z"
locale: "es"
translationKey: "rag-answer-completeness-required-facts"
slug: "rag-completeness-hechos-requeridos-omisiones"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-FAITHFULNESS"]
description: "Cómo medir los puntos que una respuesta cubre u omite, distinguir cobertura del contexto de cobertura de la salida y tratar abstenciones sin premiar silencios."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "completeness", "evaluation", "grounding"]
---

Preguntamos qué separador usa el CSV y qué zona horaria tienen sus fechas. «Las fechas se exportan en UTC» es una afirmación respaldada por la fuente, pero deja sin contestar la mitad de la pregunta. Si sólo comprobamos que lo dicho sea correcto, esa omisión puede pasar inadvertida.

**Completeness**, o completitud, compara la respuesta con los puntos que debía cubrir. Su denominador mira los requisitos de la pregunta; el de [faithfulness](/posts/rag-faithfulness-afirmaciones-fuentes-citas) mira las afirmaciones que la respuesta efectivamente hace.

Esa diferencia explica por qué una respuesta corta puede ser fiel e incompleta, y por qué un texto largo tampoco garantiza que hayamos contestado lo necesario.


## Los hechos requeridos se fijan antes de mirar las respuestas

En el [gold de esta serie](/posts/evaluar-rag-gold-dataset-splits-etiquetas) cada pregunta tiene IDs de hechos requeridos y referencias a sus fuentes. Para Q008, los dos puntos son el separador del CSV y la zona UTC.

No exigimos una frase literal como respuesta. «El CSV se delimita con punto y coma» puede expresar el mismo hecho que la fuente. Lo que necesitamos preservar es su significado, incluidos valores, unidades y condiciones.

Definir esos puntos después de ver las salidas introduciría un sesgo fácil: podríamos declarar opcional justo lo que el modelo olvidó. Si descubrimos que el gold estaba equivocado, debemos corregirlo en otra versión, explicar el motivo y conservar la comparación anterior.

Nuestro gold es sintético, público y conocido por su redactor. No hay un panel independiente de expertos ni una distribución de preguntas reales detrás de veinte ejemplos. La métrica queda limitada por esa referencia.

## La cobertura de la respuesta cuenta hechos, no palabras

El cálculo básico es:

```text
Completitud = hechos requeridos correctamente expresados / hechos requeridos
```

La respuesta sobre UTC cubre uno de los dos puntos: 1/2. Si añade correctamente el separador, llega a 2/2.

Repetir «UTC» tres veces no aporta tres aciertos. El evaluador utiliza un conjunto de IDs cubiertos para que cada hecho requerido cuente una vez. Tampoco premia una frase adicional sobre copias de seguridad si no responde a un punto de esta pregunta.

El [código del evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/response-evaluation.v1.mjs) conserva primero los hechos identificados y después calcula:

```javascript
const requiredCompleteness = corpusAnswerable
  ? covered.size / label.requiredFactIds.length
  : null;
```

La operación es sencilla. La parte que necesita criterio es decidir si una afirmación expresa de verdad el hecho. Un número coincidente sin la unidad correcta, o con una condición distinta, no recibe crédito por una búsqueda de strings.

## Una afirmación compuesta puede cubrir varios puntos

«El CSV usa punto y coma y las fechas se exportan en UTC» contiene los dos hechos de Q008. La revisión puede dividir sus cláusulas para verificar cada una contra su fuente.

En otras preguntas, una afirmación puede requerir varios detalles inseparables. «Hasta cuatro intentos en total» no equivale a «cuatro reintentos después del primero». El alcance de la cantidad forma parte del hecho.

La rúbrica pide explicar cada correspondencia con el gold. No añadimos un ID porque la respuesta contenga alguna palabra del documento. Los rangos exactos permiten revisar el texto que motivó la decisión, pero no demuestran automáticamente la equivalencia semántica.

Si un punto necesita una explicación extensa, conviene descomponerlo en subrequisitos antes del experimento. Esa descomposición cambia el denominador y la interpretación de la puntuación; por eso también necesita versión.

## Dónde puede aparecer una omisión

```text
Pregunta → Hechos requeridos
                 ↓
          Contexto seleccionado → ¿Llegó la evidencia?
                 ↓
           Respuesta válida → ¿Qué hechos expresó?
```

El contexto permite distinguir entre una fuente que no llegó al modelo y un hecho disponible que la respuesta omitió.

## Cobertura del contexto y completitud de la respuesta no son lo mismo

En la entrega de [context relevance](/posts/rag-context-relevance-evidencia-seleccionada) comprobamos qué hechos requeridos estaban disponibles en las fuentes admitidas. Ahora observamos cuáles termina expresando la salida.

Con Q008 a un presupuesto suficiente, las dos fuentes necesarias están en la entrada. Una respuesta que sólo menciona UTC deja una omisión atribuible a la generación o a sus instrucciones, no a la ausencia de la fuente del separador.

Q002 es diferente. Su contexto no contiene `backups-2`, donde está parte de la evidencia requerida. La capacidad de respuesta ya era parcial antes de llamar al modelo. Una omisión posterior necesita ese contexto para interpretarse.

Esto permite localizar el trabajo siguiente. Si falta evidencia en la entrada, habrá que revisar recuperación o selección. Si la evidencia está y la respuesta la omite, estudiar retrieval de nuevo quizá no resuelva ese fallo.

## Un hecho correcto puede carecer de respaldo en la entrada

Supongamos como control escrito que la entrada sólo contiene la fuente del separador, pero la respuesta también dice correctamente UTC por conocimiento externo. Frente al gold, puede cubrir ambos hechos. Frente al contexto realmente entregado, el segundo carece de respaldo.

Por eso conservamos dos indicadores:

- **Required completeness:** hechos requeridos expresados correctamente, según la revisión frente al gold.
- **Grounded completeness:** hechos requeridos expresados mediante afirmaciones respaldadas por la entrada y con sus fuentes necesarias citadas.

La diferencia no convierte una evaluación en sustituta de la otra. Permite ver si la información correcta está justificada por el proceso que pretendemos ofrecer.

Este ejemplo es un control didáctico, no una salida que atribuyamos a los modelos. En los resultados reales sólo se anotan afirmaciones que existen en los textos guardados y se conserva su procedencia.

## No basta con citar un documento del contexto

El formato de salida usa una lista global de citas. Un ID puede pertenecer al contexto y seguir sin respaldar una afirmación concreta. También podemos tener una respuesta correcta y completa cuyas citas sólo justifiquen uno de los puntos.

La revisión declara un conjunto suficiente de evidencia necesaria para cada afirmación. Para acreditar cobertura de citas, todos esos documentos deben estar en la lista declarada. No añadimos referencias redundantes para alterar el requisito ni asumimos que cualquier fuente de la lista sirve para todo el texto.

El [trabajo ALCE](https://arxiv.org/abs/2305.14627) estudia conjuntamente distintos aspectos de generación con citas. Aquí utilizamos un contrato y una rúbrica propios, sin ejecutar ese benchmark ni comparar nuestros porcentajes con los suyos.

Para aceptar una respuesta bajo esta política pedimos fidelidad, completitud grounded y cobertura de citas completas. Es un criterio del laboratorio. No incluye por sí mismo una evaluación de estilo, utilidad pedagógica o satisfacción de usuarios.

## Abstenerse puede ser correcto y dejar la necesidad sin resolver

Cuando faltan fuentes para responder todos los puntos, el contrato pide abstenerse. En Q002 esa decisión puede ser adecuada al contexto y, aun así, dejar sin responder una pregunta que el corpus completo sí permite contestar.

Por eso informamos de dos resultados diferentes: cumplimiento de la política con la evidencia disponible y éxito de respuesta para la pregunta del corpus. Una abstención apropiada por una carencia de retrieval no se convierte en una respuesta completa.

Para una pregunta answerable, una abstención válida obtiene completitud 0: no expresa sus hechos requeridos. Su faithfulness queda sin definir porque no contiene afirmaciones factuales.

Para una pregunta unanswerable en este gold, no hay hechos requeridos que sirvan de denominador. La completitud queda sin definir. La evaluamos mediante el comportamiento de **no-answer**, no inventando una división entre cero.

## Un fallo de formato tampoco equivale a una omisión normal

Una respuesta con JSON inválido no tiene una estructura aceptada que podamos enviar al evaluador semántico del pipeline. Conservamos su fallo técnico y dejamos sus métricas semánticas sin definir.

Eso no significa que desaparezca de la comparación. Cuenta entre todas las solicitudes y reduce la proporción de respuestas utilizables. La tasa de éxito sobre las preguntas previstas evita que una media calculada sólo sobre unas pocas salidas válidas oculte el resto de los fallos.

Un caso interrumpido sin salida recuperable conserva contenido y tiempo desconocidos. No se convierte en una respuesta vacía con cero tokens. Esa distinción está presente en el journal del experimento y en el código de reanudación.

A tiene 19 salidas guardadas que incumplen el JSON y un caso interrumpido. B se ejecuta en una continuación que conserva su fallo de importación anterior a la inferencia. Los resultados originales no se sobrescriben para mejorar una tabla.

La continuación de B terminó con 20 salidas guardadas y las 20 incumplen el JSON requerido. Así, de las 40 solicitudes previstas entre ambos modelos, 39 tienen una salida recuperada inválida y una quedó interrumpida sin salida recuperable. Ninguna es elegible para evaluar completitud con el contrato fijado.

No calculamos una media de completitud ni concluimos qué modelo cubre mejor los hechos. Esos resultados requieren respuestas técnicamente válidas y una revisión semántica posterior. Las capturas completas se conservan en el [repositorio del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/rag-evaluation/results).

## Una media necesita mostrar qué preguntas entran

Podemos promediar completitud entre salidas técnicamente válidas de preguntas answerable, incluyendo abstenciones válidas como cero. Las salidas inválidas se informan aparte, y todas las solicitudes permanecen en la tasa de éxito del sistema.

Ese informe necesita recuentos: preguntas previstas, ejecuciones observadas, fallos, abstenciones y respuestas evaluadas. No basta con publicar un porcentaje sin indicar qué quedó fuera del denominador.

Tampoco conviene ponderar por longitud de respuesta sin decirlo. Un texto largo no debería tener más peso en la cobertura de puntos requeridos sólo porque repita explicaciones. Nuestra media por pregunta mantiene esa unidad de comparación y muestra los resultados individuales.

Las etiquetas semánticas las escribe el asistente que prepara el laboratorio. Su trazabilidad facilita revisarlas, pero no equivale a calibración humana independiente o acuerdo medido entre anotadores. La siguiente serie desarrollará esas decisiones de evaluación.

## Prueba una omisión sin cambiar el gold

Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecuta `pnpm --filter @luisrc-examples/rag-evaluation test`. Las pruebas de [response-evaluation.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/response-evaluation.v1.mjs) incluyen una respuesta fiel pero parcial, un hecho correcto fuera del contexto, una cita insuficiente y una abstención apropiada que no resuelve la pregunta.

Como ejercicio, elimina de un control una cláusula que responda a uno de los hechos requeridos. Mantén intactas las fuentes y las anotaciones de referencia. Comprueba que la fidelidad pueda seguir siendo 1 mientras baja la completitud, y señala qué dato del informe necesitarías antes de atribuir esa regresión al modelo.
