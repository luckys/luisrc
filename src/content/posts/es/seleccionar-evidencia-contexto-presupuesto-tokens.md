---
id: "RERANK-EVIDENCE"
title: "Seleccionar evidencia: qué entra en el contexto y qué se queda fuera"
published: "2026-11-05T10:00:00Z"
locale: "es"
translationKey: "rerank-evidence"
slug: "seleccionar-evidencia-contexto-presupuesto-tokens"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RERANK-CANDIDATES"]
description: "Fragmentos completos, tokens reales, límites de contexto y trazabilidad. Cómo mantener el mismo contrato al comparar respuestas con y sin reranking."
author: "Luis Ramírez Calle"
series: "De los candidatos a la respuesta: reranking, grounding y citas"
tags: ["rag", "reranking", "grounding", "evaluation"]
---

Un sistema puede recuperar el fragmento correcto y dejarlo fuera al construir el prompt. También puede cortarlo a mitad de una condición y enviar una instrucción que ya no significa lo mismo. La selección de evidencia necesita su propio contrato.

Llamamos **evidence selection** a la decisión de qué partes de los candidatos entregamos al generador. Incluye cuántos fragmentos, en qué orden, con qué identificadores y bajo qué límite de longitud. Es una etapa observable entre ranking y respuesta.

Después del [presupuesto de candidatos](/posts/reranking-presupuesto-candidatos-recall), mantendremos los textos versionados y mediremos el contexto que realmente construimos. No trataremos una lista de IDs como prueba de que su contenido llegó íntegro al modelo.

## El presupuesto pertenece a una representación concreta

Las unidades de origen de P112 no son tokens del generador. Tampoco podemos reutilizar sin comprobar el contador del tokenizer del reranker: aquí codifica otro modelo, con otra configuración.

Para seleccionar contexto usamos el tokenizer del generador **Qwen2.5-0.5B-Instruct**, fijado por revisión. Contamos el texto renderizado que incluye alias y separadores entre fuentes, sin añadir special tokens en ese contador.

El prompt completo incorpora además instrucciones, pregunta y plantilla de chat. Lo comprobamos después por separado. Un presupuesto de contexto de 256 tokens no significa que el prompt entero mida 256.

Esta distinción evita una comprobación que parece correcta mientras olvida el espacio ocupado por otras partes de la entrada. Los límites de este laboratorio son de trabajo, no una afirmación sobre la capacidad máxima de todos los modelos Qwen.

## Cada alias corresponde a un fragmento inmutable

Asignamos **S01 a S13** a los trece chunks del registro. El generador ve un alias corto junto al texto; el sistema conserva su correspondencia con ID, documento, versión, representación y offsets.

El renderizado es deliberadamente sencillo:

```javascript
export function renderContext(chunks){return chunks.map(chunk=>'['+chunk.alias+']\n'+chunk.text).join('\n\n');}
```

El [módulo del contrato](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/core.mjs) mantiene esa misma función al contar y al construir el contexto. Si contásemos una representación y enviásemos otra, sus separadores o etiquetas podrían romper la garantía de longitud.

Un alias es local a este registro fijado. No sustituye un identificador persistente de fuente ni autoriza reutilizar la misma cita después de cambiar el corpus. Esa identidad completa se recuperará al resolver el enlace.

## La política conserva chunks completos

Recorremos los candidatos en su orden y proponemos añadir cada uno. Si el contexto renderizado supera el presupuesto, lo descartamos y seguimos examinando los restantes. También fijamos un máximo de tres chunks.

La decisión de no recortar texto evita crear una cita que afirme contener un fragmento entero cuando el modelo recibió solo su principio. No garantiza que el fragmento sea autosuficiente: puede seguir dependiendo de otro chunk.

Este extracto muestra el control de longitud acumulada:

```javascript
const tokens=countTokens(renderContext([...selected,chunk]));
if(tokens>tokenBudget){skipped.push({id:row.id,reason:'token_budget',candidateTokens:tokens});continue;}
selected.push(chunk);
```

`countTokens` utiliza el tokenizer real. El registro guarda por qué se descartó cada candidato: exceso de tokens o límite de número de chunks. Así podemos distinguir una pérdida por longitud de una decisión del ranking.

<img src="/assets/visuals/reranking-grounding/RERANK-EVIDENCE.svg" alt="Candidatos ordenados se convierten en fuentes con alias. Antes de aceptar cada chunk se cuentan los tokens del contexto completo propuesto; se guardan seleccionados y descartes y se verifica después el prompt total." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Saltar un candidato grande puede cambiar qué evidencia queda

La política es **greedy**, no una optimización global de utilidad. Si un fragmento no cabe, puede admitir otro posterior más corto. Eso respeta el presupuesto, pero no demuestra que la combinación elegida responda mejor.

Tampoco fusionamos fragmentos vecinos ni eliminamos texto repetido por significado. Añadir esas operaciones cambiaría el contrato de fuente y requeriría registrar nuevas decisiones, rangos y posibles pérdidas.

En una pregunta con varios hechos, la selección puede conservar uno y perder otro. Que cada chunk aceptado tenga buen score no demuestra que el conjunto cubra todo lo requerido. Las etiquetas por hechos y alternativas permiten comprobarlo sin confundir relevancia de un fragmento con suficiencia de la respuesta.

### El orden puede cambiar la combinación que cabe

En un control deliberadamente pequeño usamos **caracteres, no tokens de modelo**, como unidad de presupuesto. Con el mismo renderizado de alias y separadores, A ocupa 16 caracteres; B y C juntos también ocupan 16. Fijamos el presupuesto en 16 y permitimos hasta tres chunks.

| Orden de candidatos | Selección voraz | Motivo de los descartes |
| --- | --- | --- |
| A, B, C | A | Añadir B o C superaría 16 |
| B, C, A | B y C | Añadir A superaría 16 |

El [control ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/greedy-order.mjs) usa la misma función de selección y conserva el texto renderizado. Muestra la dependencia del orden, no que dos chunks sean necesariamente mejores que uno: esa decisión requiere saber qué hechos contienen y qué necesita la pregunta.

En el experimento real el contador utiliza el tokenizer fijado y los textos versionados. El ejemplo de caracteres no sustituye esas mediciones ni permite predecir cuántos tokens ocuparía otro contexto.

## Tres presupuestos muestran qué texto entra realmente

Comparamos 96, 160 y 256 tokens de contexto renderizado en los mismos ochenta escenarios. Cada escenario combina una pregunta, una primera etapa y la presencia o ausencia de reranking.

<div role="region" aria-label="Selección de contexto según el presupuesto de tokens" tabindex="0" style="max-width:100%;overflow-x:auto">

| Presupuesto | Chunks seleccionados, suma de 80 escenarios | Máximo de tokens observado |
| ---: | ---: | ---: |
| 96 | 150 | 94 |
| 160 | 232 | 160 |
| 256 | 234 | 177 |

</div>

<img src="/assets/interactive/reranking-grounding/context-budgets.svg" alt="Al aumentar el presupuesto de 96 a 160 y 256 tokens, la suma de chunks seleccionados pasa de 150 a 232 y 234. Los contadores corresponden a ochenta escenarios, no a documentos únicos." width="360" height="500" loading="lazy" style="width:100%;height:auto" />

La suma cuenta apariciones de chunks entre escenarios, no fuentes únicas. Hay dos escenarios BM25 sin candidatos para Q20; con 256 tokens, los otros 78 conservan tres chunks y producen 234 apariciones.

El máximo observado de 177 no significa que un presupuesto de 256 se desperdicie por definición. Describe este corpus breve. No hemos medido cuál sería la selección adecuada con documentos largos ni ejecutado el generador para los tres presupuestos.

## La comparación de respuestas mantiene un único presupuesto

Para las respuestas fijamos 256 tokens de contexto y tres chunks como máximo, tanto con reranking como sin él. Cambiar ambos factores a la vez haría más difícil atribuir una diferencia.

Las ochenta combinaciones producen **61 prompts distintos**. Cuando dos escenarios tienen exactamente el mismo prompt y perfil de generación, comparten una única salida guardada. No elegimos una repetición favorable entre varias respuestas al mismo texto.

El mayor prompt completo ocupa **396 tokens** y queda bajo el límite de trabajo de 1024. No truncamos. Se conservan mensajes, plantilla renderizada, IDs de entrada y aliases seleccionados para poder comprobar que el modelo recibió lo declarado.

## El contenido de una fuente sigue siendo contenido

El prompt identifica los fragmentos como datos de contexto. Una instrucción escrita dentro de una fuente no debería convertirse en una orden del sistema. Esa separación necesita mecanismos y evaluación adicionales cuando aceptamos documentos no controlados.

Nuestro corpus es sintético y conocido; esta prueba no demuestra resistencia a prompt injection. El contrato de selección conserva texto y procedencia, sin atribuirle una protección que no se ha ensayado.

Del mismo modo, el idioma del texto no es un permiso y una cita válida no garantiza que el contenido sea verdadero en el mundo. La trazabilidad permite inspeccionar qué se usó y evaluar su relación con la afirmación.

## Visor: sigue un descarte hasta su motivo

En **Contexto**, cambia pregunta, primera etapa, reranking y presupuesto. Lee los fragmentos seleccionados y los descartes. Compara el contador de contexto con la longitud del prompt completo del escenario de respuesta.

<iframe src="/assets/interactive/reranking-grounding/explorer.html" title="Selección de evidencia con tokens reales, aliases y motivos de descarte" width="100%" height="1080" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, busca un caso donde un fragmento se descarte con 96 tokens y entre con 160. Identifica qué hecho aporta y qué ocurre con la suficiencia del contexto. No conviertas el contador de chunks en una medida de calidad sin mirar su texto.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reranking-grounding) conserva [los 240 registros de selección](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/reranking-grounding/results/answer-inputs.json). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm. La [model card de Qwen](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) documenta su uso con plantilla de chat; la siguiente entrega estudia [el formato de las respuestas](/posts/validar-respuestas-llm-formato-contrato), porque recibir el contexto no garantiza cumplir el contrato de salida.
