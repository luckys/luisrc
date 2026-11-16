---
id: "RAG-FAITHFULNESS"
title: "Faithfulness en un RAG: comprobar qué respalda cada afirmación"
published: "2026-11-07T13:00:00Z"
locale: "es"
translationKey: "rag-faithfulness-claims-evidence"
slug: "rag-faithfulness-afirmaciones-fuentes-citas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-CONTEXT-RELEVANCE"]
description: "Cómo revisar afirmaciones contra las fuentes realmente entregadas, distinguir fidelidad de verdad y completitud y evitar puntuaciones engañosas con salidas inválidas."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "faithfulness", "evaluation", "citations"]
---

Una salida guardada de nuestro modelo A describe el TTL de una caché como una duración o tamaño «en bytes». En el mismo texto menciona los 180 segundos y las 64 entradas que aparecen en las fuentes. Encontrar las cifras esperadas no basta para concluir que la respuesta ha entendido sus unidades.

Hay un problema anterior en esa salida: tampoco devuelve el JSON solicitado. El evaluador registra un fallo de formato y no le asigna una puntuación semántica. Podemos leer el error para investigarlo, pero no extraer una frase conveniente y presentarla como una respuesta aceptada.

**Faithfulness** nos plantea otra pregunta: cuando tenemos una respuesta evaluable, ¿sus afirmaciones se deducen de la información que recibió el modelo? Después de [comprobar qué evidencia llega al contexto](/posts/rag-context-relevance-evidencia-seleccionada), necesitamos observar qué hace la salida con esa evidencia.


## Fidelidad a las fuentes no equivale a verdad en cualquier lugar

Una afirmación puede ser verdadera y no estar respaldada por el contexto entregado. Si la fuente sobre zona horaria quedó fuera, que el modelo diga «UTC» por conocimiento previo no demuestra que haya utilizado la evidencia del RAG.

También puede ser fiel a una fuente desactualizada que contiene un dato erróneo. Revisar consistencia con el contexto no sustituye la calidad y vigencia de las fuentes.

Por eso distinguimos tres preguntas: si la afirmación está respaldada por la entrada, si coincide con la referencia de la tarea y si la respuesta cubre lo que se preguntó. Evaluar todo como una única «accuracy» ocultaría dónde está el fallo.

El [trabajo de Ragas](https://arxiv.org/html/2309.15217v2) formula faithfulness mediante afirmaciones que pueden inferirse del contexto. Su evaluador utiliza un LLM para extraerlas y verificarlas. En este laboratorio aplicamos una rúbrica editorial explícita; no ejecutamos Ragas ni trasladamos sus resultados a nuestros modelos.

## La unidad de evaluación es una afirmación verificable

La respuesta puede contener varias afirmaciones con distinto respaldo. «El CSV usa punto y coma y las fechas se exportan en UTC» contiene dos hechos que podemos comprobar por separado.

Si tratamos todo el párrafo como una unidad y una de sus frases es incorrecta, perdemos información sobre qué parte falló. Si dividimos demasiado, también podemos fabricar una puntuación: contar cada palabra correcta como un acierto no representa la calidad de la respuesta.

La rúbrica pide separar proposiciones verificables o cláusulas independientes. Cuando una afirmación compuesta no puede separarse limpiamente, sólo se marca como respaldada si lo están todos sus componentes factuales.

El [trabajo FActScore](https://arxiv.org/abs/2305.14251) desarrolla la evaluación fina mediante hechos atómicos. Su tarea y sus fuentes no son las de este ejercicio. Nos interesa la razón de esa descomposición, no apropiarnos de su implementación o sus puntuaciones.

Los límites de cada fragmento quedan ligados al string exacto de la respuesta mediante offsets UTF-16 y un hash. Cubrimos todo el texto: no se permite dejar fuera una conclusión incómoda. Los fragmentos de formato o cortesía se identifican como no factuales con una explicación.

## Respaldada, contradicha y sin respaldo son decisiones diferentes

Para cada afirmación factual utilizamos tres etiquetas:

- **Supported:** el contexto permite sostener todos sus componentes factuales.
- **Contradicted:** algún componente entra en conflicto con la evidencia disponible.
- **Unsupported:** el contexto no permite sostener la afirmación completa, sin que necesariamente la contradiga.

«El CSV utiliza comas» entra en conflicto con una fuente que exige punto y coma. En cambio, «los archivos se cifran con AES-256» queda sin respaldo si las fuentes no hablan de cifrado. No necesitamos inventar una fuente que diga lo contrario para identificar esa ausencia.

Las etiquetas supported y contradicted necesitan citas literales, revisión y rangos de la fuente que realmente se proporcionó. Si la evidencia sólo existe en otro documento del corpus que no entró en el prompt, no se utiliza para acreditar fidelidad al contexto.

Esa comprobación de rangos evita referencias rotas o texto cambiado. No demuestra por sí sola que la interpretación semántica sea correcta: una cita puede existir y no implicar lo que afirmamos.

## El cálculo necesita un denominador visible

Una vez revisadas las afirmaciones, calculamos:

```text
Faithfulness = afirmaciones factuales respaldadas / afirmaciones factuales revisadas
```

El [evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/response-evaluation.v1.mjs) conserva las cantidades antes de producir la fracción:

```javascript
const faithfulness = factualClaims
  ? supportedClaims / factualClaims
  : null;
```

Si una respuesta contiene dos afirmaciones y sólo una está respaldada, el resultado es 1/2. Pero ese número depende de la segmentación y del juicio anterior. No es una medición directa e infalible de verdad.

Cuando no hay afirmaciones factuales, registramos **null**, «no definido». Una abstención válida no recibe automáticamente un 100 % de fidelidad por no afirmar nada. Su calidad se evalúa con la política de respuesta y con la disponibilidad de evidencia.

Las salidas que incumplen el contrato técnico tampoco entran en este denominador. Se cuentan como fallos en el conjunto de solicitudes. Eso permite informar de las dos cosas: cuántas respuestas resultaron evaluables y qué observamos dentro de ese grupo.

## Un ID de cita correcto no prueba respaldo

Una respuesta puede citar `exports-1` y afirmar que el CSV utiliza comas. El ID existe y está dentro del contexto, pero la fuente dice punto y coma. La comprobación de pertenencia pasa; la afirmación no queda respaldada.

El [benchmark ALCE](https://arxiv.org/abs/2305.14627) distingue la evaluación de calidad de las citas de otros aspectos de una respuesta. Nuestro formato es más pequeño: devuelve una lista global de IDs, sin enlazar cada cita a una frase concreta.

Por esa limitación registramos en la revisión qué evidencia necesita cada afirmación. Para darle cobertura de citas, todos los documentos necesarios de ese conjunto deben aparecer en la lista declarada. No asumimos que todos los documentos citados respalden todas las afirmaciones.

Una fuente puede respaldar el contenido aunque el modelo no la haya citado. La fidelidad y la cobertura de citas detectan propiedades distintas. Si el contrato exige justificar la respuesta, necesitamos observar ambas.

## De la respuesta a la evidencia

```text
Respuesta válida
       ↓
Separar afirmaciones
       ↓
Revisar cada afirmación contra el contexto
       ↓
Respaldada · Sin respaldo · Contradicha
```

Este recorrido empieza después de validar el formato: si la respuesta no satisface el contrato, registramos el fallo antes de valorar su contenido.

## Una respuesta fiel todavía puede estar incompleta

Como control escrito, supongamos que Q008 pregunta por separador y zona horaria, pero respondemos únicamente «Las fechas se exportan en UTC». La afirmación coincide con `exports-2`; su fidelidad puede ser 1.

Sigue faltando el separador. Ese punto no aparece en el denominador de afirmaciones hechas, porque el modelo nunca lo afirmó. Necesitamos comparar también con los hechos requeridos del gold.

El caso inverso también merece atención: una respuesta puede mencionar los dos puntos esperados y añadir una afirmación inventada sobre cifrado. La cobertura de hechos requeridos puede ser completa mientras la fidelidad disminuye por ese contenido adicional.

Estos ejemplos están redactados para aislar la mecánica del evaluador. No son respuestas producidas por los checkpoints ni se mezclan con sus resultados. La [siguiente entrega sobre completitud](/posts/rag-completeness-hechos-requeridos-omisiones) desarrolla esa otra dimensión.

## La revisión editorial también necesita trazabilidad

La rúbrica quedó fijada antes de generar. Las anotaciones semánticas se escriben después, ligadas a los bytes exactos de cada respuesta, sus fuentes y esa versión de la rúbrica.

La revisión la realiza el asistente que prepara este laboratorio. No la presentamos como un panel humano independiente ni como un experimento de LLM-as-judge. Tampoco hemos medido acuerdo entre anotadores.

Cada juicio necesita una razón, y los matches con hechos requeridos deben respetar significado, número, unidad y condiciones. «Cuatro intentos en total» y «cuatro reintentos» no son automáticamente equivalentes por compartir el número cuatro.

Esta procedencia importa al interpretar la cifra. Dos revisores pueden discrepar sobre una inferencia o sobre cómo dividir una frase. Las anotaciones explícitas hacen revisable esa decisión; no eliminan la necesidad de calibrarla.

## Los fallos técnicos siguen formando parte de la comparación

A completó 19 generaciones guardadas y dejó un caso interrumpido sin salida recuperable. Sus 19 textos no cumplen el JSON fijado. El caso interrumpido conserva contenido y tiempo desconocidos; no se convierte en una respuesta vacía ni se repite.

B tuvo además un fallo de importación antes de iniciar inferencia. Se conserva aquella ejecución y se continúa sólo con sus casos nunca iniciados tras restaurar la dependencia fijada. El cambio no modifica modelos, prompts, gold ni criterios de evaluación.

La continuación de B produjo 20 salidas guardadas y ninguna cumplió el JSON solicitado. Sumadas a las 19 de A, las 39 respuestas recuperadas son inválidas para el contrato. El caso restante de A quedó interrumpido sin salida recuperable.

| Resultado | Modelo A | Modelo B |
| --- | ---: | ---: |
| Solicitudes previstas | 20 | 20 |
| Salidas recuperadas con JSON inválido | 19 | 20 |
| Ejecuciones interrumpidas sin salida recuperable | 1 | 0 |
| Respuestas elegibles para revisión semántica | 0 | 0 |

Por tanto, **no hay una media de faithfulness para ninguno de los modelos** en esta ejecución. El resultado señala primero un problema de cumplimiento del formato; no demuestra que un modelo sea más o menos fiel que el otro. Las capturas y su protocolo están en el [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/rag-evaluation/results).

Si una media semántica tiene pocas respuestas elegibles, debemos mostrar ese tamaño al lado. Un modelo que produce una única respuesta fiel y falla en las demás solicitudes no queda validado por presentar una media de fidelidad igual a 1.

## Revisa una afirmación desde su texto hasta la fuente

Para inspeccionar el laboratorio, clona `git clone https://github.com/luckys/luisrc-blog-examples.git`. El contrato y la rúbrica están en [rag-evaluation](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/rag-evaluation), y las pruebas se ejecutan con `pnpm --filter @luisrc-examples/rag-evaluation test`.

Como ejercicio, toma una afirmación con un número correcto y cambia sólo su unidad. Comprueba por qué una búsqueda de palabras o cifras no detectaría el problema y qué frase de la fuente permitiría justificar el veredicto. Después escribe una respuesta que afirme menos cosas, todas respaldadas, y señala qué parte de la pregunta sigue sin respuesta.
