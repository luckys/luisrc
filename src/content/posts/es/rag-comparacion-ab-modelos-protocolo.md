---
id: "RAG-AB-BENCHMARK"
title: "Comparación A/B en un RAG: qué cambia al evaluar dos modelos con protocolo fijado"
published: "2026-11-07T15:00:00Z"
locale: "es"
translationKey: "rag-ab-benchmark-fixed-protocol"
slug: "rag-comparacion-ab-modelos-protocolo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-COMPLETENESS"]
description: "Cómo fijar un protocolo A/B reproducible antes de ver salidas, emparejar resultados por pregunta, conservar fallos de infraestructura y evitar conclusiones sin denominador válido."
author: "Luis Ramírez Calle"
series: "Evaluación RAG: datos, métricas y regresiones"
tags: ["rag", "ab-testing", "benchmark", "evaluation"]
---

Cambiar de un modelo de 0,5B parámetros a uno de 1,5B dentro de la misma familia suele presentarse como una mejora evidente. En nuestro laboratorio ejecutamos los dos checkpoints fijados sobre exactamente las mismas veinte preguntas y las mismas fuentes recuperadas por BM25. Ninguno de los dos produjo una sola respuesta que cumpliera el contrato JSON exigido.

Si hubiéramos limpiado manualmente las cercas Markdown, reintentado las preguntas incómodas o ajustado el prompt después de mirar las salidas de test, podríamos haber fabricado una tabla con porcentajes presentables. También habríamos destruido lo único que convierte una prueba A/B en evidencia: saber qué pasó bajo unas reglas fijadas antes de mirar los resultados.

Después de medir [faithfulness](/posts/rag-faithfulness-afirmaciones-fuentes-citas) y [completitud](/posts/rag-completeness-hechos-requeridos-omisiones) por separado, toca unir el flujo completo y comparar dos candidatos reales. En un RAG, una comparación A/B útil no es una carrera de medias globales; es un experimento emparejado donde cada componente congelado deja claro qué variable cambió y qué fallos siguen abiertos.

## Una comparación A/B sólo aísla lo que congelas antes de ejecutar

Si cambias el modelo generador, el prompt del sistema, el número de fuentes `k` y la plantilla de chat al mismo tiempo, la diferencia final mezcla cuatro causas distintas. Aunque B saque mejor nota que A, no sabrás si ganó por sus pesos, por una instrucción más clara o por haber recibido un documento distinto.

En el [plan de comparación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/comparison-plan.v1.json) fijamos antes de ejecutar la generación qué permanece idéntico y qué varía:

- **Qué cambia:** únicamente el checkpoint cuantizado (`q8` en CPU), entre `onnx-community/Qwen2.5-0.5B-Instruct` (modelo A, revisión `22942cb7`) y `onnx-community/Qwen2.5-1.5B-Instruct` (modelo B, revisión `d54957e3`), junto con su tokenizer fijado.
- **Qué permanece fijo:** el corpus de 16 documentos, las 20 preguntas del [gold de la serie](/posts/evaluar-rag-gold-dataset-splits-etiquetas) divididas en 5 de `dev` y 15 de `test`, el perfil BM25 con `k = 3`, el límite de 1536 tokens de entrada, el archivo `comparison-system.v1.txt`, el decodificado determinista (`do_sample: false`, `num_beams: 1`, `max_new_tokens: 192`) y el validador estricto de contrato JSON.
- **Qué nunca entra en la entrada:** ni los juicios de relevancia ni los hechos requeridos del gold. Como verificamos en [context relevance](/posts/rag-context-relevance-evidencia-seleccionada), los 20 pares del presupuesto 1536 reciben el texto completo e idéntico de las mismas fuentes seleccionadas.

Esta disciplina no garantiza que los modelos vayan a rendir bien. Garantiza que, cuando algo salga mal, podamos atribuir el fallo a un eslabón concreto en lugar de adivinar.

## Emparejar por pregunta revela lo que la media global oculta

![De consultas planificadas a respuestas válidas y pares puntuados; los fallos y las respuestas sin evaluación se conservan fuera de la comparación semántica](/assets/visuals/rag-comparacion/denominadores.svg)

Un error habitual al comparar A y B es calcular un promedio independiente para cada modelo y restar los dos números. Esa resta pierde la estructura emparejada del experimento: ambos modelos contestaron exactamente a la misma consulta `Q008` con el mismo contexto.

Al emparejar por pregunta distinguimos victorias de B, victorias de A, empates y pares sin comparación. Un par puede quedar sin puntuar porque falta una salida, falla el contrato o falta una evaluación semántica, aunque el JSON sea válido.

```text
Misma pregunta (Q001..Q020) + Mismo contexto top-3
                 │
        ┌────────┴────────┐
        ▼                 ▼
    Modelo A          Modelo B
        │                 │
   ¿JSON válido?     ¿JSON válido?
        └────────┬────────┘
                 ▼
   Ambos válidos y puntuados → Par comparable (gana B / gana A / empate)
   Inválido o sin puntuación → Par no puntuado (se conserva su estado)
```

La validez del contrato es necesaria, pero no suficiente para comparar calidad. Cada lado también necesita una puntuación semántica obtenida con la misma rúbrica y una revisión trazable. Por ejemplo, con una escala explícita de 0 a 1:

```javascript
const evaluable = record =>
  record?.outcome === 'generated' &&
  record.validation?.valid === true &&
  Number.isFinite(record.score) && record.score >= 0 && record.score <= 1;

if (evaluable(a) && evaluable(b)) {
  // Comparar las puntuaciones reales; conservar el identificador de consulta.
} else {
  // Registrar el par sin puntuación, sin convertirlo en empate.
}
```

La versión original de [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs) usa `score ?? 1`: si una respuesta válida carece de puntuación, podría inventar un empate o un ganador. **No debe usarse para comparar calidad semántica de nuevos casos sin corregir esa condición.** En esta captura concreta ninguna respuesta fue válida, así que ese valor por defecto no se ejecutó y no altera los recuentos de cero pares válidos.

La [versión de comprobación](https://github.com/luckys/luisrc/blob/posts-series/examples/rag-evaluacion/comparacion.mjs) cuenta por separado los pares puntuados y los no puntuados, rechaza identificadores duplicados y no asigna un valor a puntuaciones ausentes. Sus pruebas usan controles sintéticos; no son nuevas respuestas del modelo. La implementación une los IDs recibidos: si faltan ambas respuestas de una consulta, necesita una lista externa de casos planificados para detectar esa ausencia. Tampoco comprueba por sí sola la procedencia de las puntuaciones ni que ambos lados usen la misma rúbrica y contexto.

Separar pares puntuados de pares no puntuados evita un espejismo frecuente. Si A produce 18 respuestas válidas con una media de 0,75 y B produce sólo 2 respuestas válidas con una media de 1,00, mirar las medias por separado haría parecer que B gana por 25 puntos. El resumen emparejado debe mostrar cuántos pares tienen dos respuestas válidas y puntuaciones trazables; con solo dos respuestas válidas de B no puede haber más de dos pares comparables.

## Qué hacer cuando la infraestructura falla a mitad del benchmark

En un experimento real sobre CPU local ocurren interrupciones y errores de entorno. Lo que decide si el experimento sigue siendo honesto no es fingir que no ocurrieron, sino cómo los registra el journal y qué casos pueden continuarse sin sesgar la muestra.

En nuestra primera captura (`results/generation.v1.json`) pasaron dos cosas distintas:

1. **Interrupción en medio de un caso (`A-Q011`):** el modelo A completó 10 casos en la sesión `A-01`, se interrumpió mientras procesaba `A-Q011` y reanudó en la sesión `A-02` con los 9 casos nunca iniciados restantes. Porque `A-Q011` ya tenía un evento `case_started` sin salida guardada, el protocolo lo clasificó como `interrupted_unknown`, con texto y tiempos nulos, y **prohibió repetirlo**.
2. **Fallo previo a la inferencia en B:** el proceso del modelo B falló durante la importación estática de `@huggingface/transformers` antes de cargar el modelo o iniciar ningún caso. Los 20 registros de B en `v1` quedaron marcados como `not_executed`.

Para completar la ejecución de B sin alterar el pasado, creamos una continuación explícita (`results/generation.v2.json`) documentada en [generation-continuation.v2.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/generation-continuation.v2.json). La regla fue estricta: restaurar con lockfile congelado exactamente la misma dependencia `3.8.1`, sin cambiar pesos, prompts, entradas, validador ni gold, y ejecutar únicamente los 20 casos de B que jamás habían empezado.

La captura `v1` original no se sobrescribe ni se borra. El análisis conjunto toma los 20 registros de A de `v1` y los 20 registros de B de `v2`, conservando el rastro del fallo de infraestructura previo, la interrupción de `A-Q011` y las sesiones separadas (`A-01`, `A-02` y `B-01`).

## Qué ocurrió realmente al enfrentar A y B

La tabla siguiente reúne el resultado verificado de los 40 casos previstos (20 por modelo), separando `dev` y `test` y preservando los estados exactos de las capturas [generation.v1.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/generation.v1.json) y [generation.v2.json](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/results/generation.v2.json):

| Métrica | Modelo A (`0.5B`, v1) | Modelo B (`1.5B`, v2) |
| --- | ---: | ---: |
| Preguntas previstas (`dev` / `test`) | 20 (5 / 15) | 20 (5 / 15) |
| Generaciones guardadas (`dev` / `test`) | 19 (5 / 14) | 20 (5 / 15) |
| Interrumpidas sin resultado (`interrupted_unknown`) | 1 (0 / 1, `A-Q011`) | 0 |
| Salidas que agotaron `max_new_tokens = 192` | 14 de 19 | 20 de 20 |
| Salidas con cercas Markdown en el texto crudo | 10 de 19 | 4 de 20 |
| Respuestas técnicamente válidas (JSON exacto) | 0 de 19 | 0 de 20 |
| Pares comparables para calidad semántica | 0 de 20 | 0 de 20 |

Los dos modelos fracasan en la misma barrera inicial: el cumplimiento estricto del contrato JSON. Al inspeccionar las salidas crudas se ve por qué:

- En `A-Q001`, el modelo A responde en prosa explicando que las fuentes parecen mal formadas en lugar de emitir el objeto JSON pedido.
- En `A-Q008`, el modelo A escribe `RESPUESTA:` seguido de un párrafo libre y agota los 192 tokens antes de terminar.
- En `B-Q001` y `B-Q008`, el modelo B repite la estructura de la pregunta o inicia una explicación en texto plano y agota el límite de 192 tokens en los 20 casos sin excepción.

Este resultado negativo es más valioso que una tabla maquillada. Demuestra dos cosas concretas antes de gastar tiempo ajustando embeddings o rerankers: que bajo este prompt libre y sin decodificación estructurada ninguno de los dos checkpoints sirve para el contrato exigido, y que subir de 0,5B a 1,5B no resolvió el fallo de formato ni una sola vez.

## Por qué no reparamos el JSON ni reajustamos el prompt sobre `test`

Ante un 0/19 frente a 0/20, la tentación inmediata es escribir un regex que recorte bloques ```` ```json ```` o añadir un reintento automático cuando `JSON.parse` falla, y volver a medir sobre las mismas 15 preguntas de `test`.

Esa maniobra introduce dos sesgos distintos:

1. **Cambia el sistema evaluado en mitad del experimento:** un modelo con *post-processing* y reintentos es un pipeline distinto, con otra latencia, otro coste y otros modos de fallo silencioso (por ejemplo, recortar un bloque parcial que omite una cita).
2. **Contamina `test`:** si ajustas el prompt mirando cómo fallaron `Q008` o `Q018` en `test`, dejas de medir generalización fuera de muestra y pasas a memorizar las quince preguntas públicas del benchmark.

El protocolo correcto cuando un experimento A/B falla por contrato es cerrar la versión `v1` con su resultado real, documentar el cuello de botella técnico y abrir una **nueva versión de protocolo** trabajando primero sobre `dev` (o con decodificación guiada por gramática / *structured outputs*), nunca reescribir los resultados anteriores para que salgan verdes.

## Controles emparejados frente a capturas reales

Para comprobar que el código de análisis sí detecta mejoras y regresiones cuando existen respuestas válidas, la suite de pruebas de [ab-analysis.test.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/tests/ab-analysis.test.mjs) incluye controles escritos aparte de las capturas reales.

En uno de esos controles, A y B contestan válidamente a cuatro preguntas con la misma media global de 0,50: A acierta Q1 y Q2 y falla Q3 y Q4; B falla Q1 y Q2 y acierta Q3 y Q4. La diferencia de medias es exactamente cero, pero el resumen emparejado registra `bWins: 2` y `aWins: 2`. Cambiar a B sin mirar los pares habría roto dos preguntas que antes funcionaban.

Estos controles prueban la lógica del comparador; nunca se mezclan con los resultados de los modelos ni se presentan como comportamiento observado de Qwen2.5.

## Límites de este benchmark A/B

Conviene dejar visibles cuatro límites antes de pasar a medir tiempos y costes:

- **Tamaño y origen del dataset:** 20 preguntas sintéticas escritas por el mismo autor del laboratorio (5 `dev`, 15 `test`) no representan tráfico real de producción ni permiten generalizar el comportamiento de Qwen2.5 a otros dominios o idiomas.
- **Un único perfil de ejecución:** CPU local de un solo hilo, cuantización `q8`, `max_new_tokens: 192` y prompt libre sin gramática JSON restringida. Los mismos pesos con *structured decoding* o un presupuesto mayor de salida podrían comportarse de forma distinta en un experimento posterior.
- **Sesiones separadas:** A se ejecutó en dos sesiones (`A-01` y `A-02`) con un caso interrumpido (`A-Q011`); B se ejecutó en una sesión posterior (`B-01`) tras reparar la instalación local.
- **Sin ganadores semánticos:** con 0 pares válidos, este experimento no demuestra qué modelo es más fiel ni más completo. El trabajo de [TREC](https://trec.nist.gov/) sobre evaluación controlada y el enfoque de evaluación por dimensiones de [Ragas](https://arxiv.org/html/2309.15217v2) insisten en separar las etapas del pipeline; aquí el fallo aparece antes de poder puntuar la semántica.

En la [siguiente entrega sobre latencia, tokens y coste](/posts/rag-latencia-tokens-coste-medicion) analizaremos cuánto tardó realmente cada fase de estas mismas 39 generaciones y qué parte de ese gasto fue trabajo desperdiciado.

## Verifica la captura conjunta y prueba un escenario emparejado

Clona el repositorio con `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecuta:

```bash
pnpm --filter @luisrc-examples/rag-evaluation test
```

El verificador de [ab-analysis.v1.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-evaluation/ab-analysis.v1.mjs) comprueba los 27 hashes de fuentes y los 20 archivos de respuesta de `generation.v2.json`, y los combina con `generation.v1.json` sin repetir inferencias.

Como ejercicio, añade un control en `tests/ab-analysis.test.mjs` donde el modelo A tenga 10 salidas válidas con puntuación 0,80 y el modelo B tenga 3 salidas válidas con puntuación 1,00 y 7 fallos de contrato. Comprueba qué dice la diferencia de medias sobre salidas válidas frente a lo que muestra `summarizePairedAB`, y decide qué información mínima exigirías en un informe A/B antes de aprobar un cambio de modelo.
