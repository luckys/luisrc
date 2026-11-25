---
id: "LLMOPS-EXPERIMENT"
title: "Comparar dos pipelines de IA: un experimento de latencia y coste paso a paso"
published: "2026-11-25T13:00:00Z"
locale: "es"
translationKey: "llmops-pipeline-latency-cost-experiment"
slug: "llmops-experimento-latencia-coste-pipelines"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLMOPS-TRACES", "LLMOPS-COSTS", "LLMOPS-ROUTING"]
description: "Mide dos flujos locales, estima su coste con datos ficticios y aprende qué hace falta para comparar agentes reales."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "observability", "performance", "ai-agents"]
---

Un equipo propone añadir una segunda llamada a un agente para revisar su respuesta. La revisión podría detectar errores, pero también añade tiempo y consumo. ¿Cómo saber si compensa?

La respuesta necesita al menos tres medidas: calidad, latencia y coste. En este ejercicio nos concentraremos en instrumentar las dos últimas y dejaremos explícito lo que falta para medir calidad. Usaremos un flujo local con pausas programadas: **no ejecuta un modelo ni consulta una herramienta real**. Los tokens y precios son ficticios.

## Los dos recorridos

En la [entrega sobre trazas](/posts/llmops-trazas-latencia-agentes) representamos las etapas con duraciones predefinidas. Ahora mediremos el tiempo transcurrido al ejecutar un programa local. Las pausas siguen siendo artificiales; lo medido es cuánto tardó el proceso en completarlas en ese equipo.

```text
Directo:    [modelo simulado] ─► [herramienta simulada] ─► fin

Revisado:   [modelo simulado] ─► [herramienta simulada]
                                       └─► [revisión simulada] ─► fin
```

El flujo revisado añade una pausa de 2 ms. El sistema operativo puede despertar el proceso más tarde, y la propia instrumentación consume tiempo. No esperamos que la diferencia observada sea exactamente de 2 ms ni representa el comportamiento de un servicio remoto.

## Medir duración sin registrar el prompt

El laboratorio usa [`perf_counter_ns`](https://docs.python.org/3/library/time.html#time.perf_counter_ns): un contador apropiado para medir intervalos. Se restan dos lecturas; el valor absoluto del contador no es una fecha. Se mide el recorrido completo y cada etapa, de modo que podemos ver tanto el tiempo total como el detalle.

El siguiente archivo depende de `cost_lab.py`, introducido en el artículo sobre [tokens y costes](/posts/llmops-tokens-costes-presupuestos). El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations) contiene ambos archivos y las pruebas.

```python
from statistics import median
from time import perf_counter_ns, sleep as real_sleep
from cost_lab import estimate


STEPS = {
    'direct': [('model', 0.002), ('tool', 0.001)],
    'reviewed': [('model', 0.002), ('tool', 0.001), ('review', 0.002)],
}


def run_once(pipeline, user_input, sleep=real_sleep):
    if pipeline not in STEPS:
        raise ValueError('unknown pipeline')
    del user_input  # Do not attach input to the exercise's telemetry.
    total_start = perf_counter_ns()
    spans = []
    for name, pause in STEPS[pipeline]:
        start = perf_counter_ns()
        sleep(pause)  # Represents work; this is not a model or a tool.
        spans.append({'name': name, 'duration_ns': perf_counter_ns() - start})
    total_ns = perf_counter_ns() - total_start
    cost = estimate(1000, 400, 200)  # Entirely fictional token counts and rates.
    if pipeline == 'reviewed':
        cost += estimate(500, 0, 100)
    return {'pipeline': pipeline, 'total_ns': total_ns, 'spans': spans,
            'estimated_usd': cost}


if __name__ == '__main__':
    for pipeline in STEPS:
        samples = [run_once(pipeline, 'fictional input') for _ in range(10)]
        durations_ms = [sample['total_ns'] / 1_000_000 for sample in samples]
        print(pipeline, 'runs=', len(samples), 'median_ms=', round(median(durations_ms), 3),
              'estimated_usd_per_run=', samples[0]['estimated_usd'])
```

Aquí llamamos `spans` a pequeños registros locales para relacionarlos con el concepto explicado en la serie. No son spans de OpenTelemetry: carecen de identificadores de traza, propagación y formato OTLP. Tampoco registran estados de error. Para observar servicios distribuidos habría que añadir instrumentación y propagación reales.

## Ejecutar y leer el resultado

Desde la raíz del repositorio de ejemplos, con Python 3.10 o posterior:

```bash
PYTHONPATH=packages/llmops-foundations python3 packages/llmops-foundations/experiment.py
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

Una ejecución local de diez repeticiones por ruta produjo estos resultados:

| Ruta | Mediana observada | Coste ficticio por ejecución |
| --- | ---: | ---: |
| `direct` | 3,196 ms | 0,0022 USD |
| `reviewed` | 5,333 ms | 0,0034 USD |

En esa muestra, la mediana del recorrido revisado fue 2,137 ms mayor. Es coherente con la pausa adicional programada, pero diez ejecuciones en un único equipo no permiten inferir el rendimiento de modelos, proveedores ni cargas de producción. Los resultados variarán en tu ordenador.

Las cifras de coste salen de contadores inventados: 1.000 tokens de entrada, 400 de ellos cacheados, y 200 de salida en el primer paso; la revisión añade otros 500 de entrada y 100 de salida. La fórmula y sus precios también son ficticios. No se ha tokenizado texto ni existe una factura asociada.

## Qué comprueban las pruebas y qué no

Las pruebas verifican que cada ruta produce las etapas esperadas, que la suma de costes ficticios es correcta y que un marcador en la entrada no aparece en el resultado de la simulación. Para que sean rápidas, sustituyen las pausas por una función que no espera; no prueban la precisión de los tiempos ni el comportamiento de una red.

El programa descarta la entrada antes de construir los registros. Eso reduce el riesgo en este ejemplo concreto, pero no demuestra que otro componente, SDK o proveedor evite registrar contenido sensible. La [guía de OpenTelemetry sobre datos sensibles](https://opentelemetry.io/docs/security/handling-sensitive-data/) explica por qué hay que revisar toda la cadena de telemetría y sus controles de acceso y retención.

## Pasar de la simulación a un experimento real

Para comparar dos agentes de verdad, prepara un conjunto de tareas representativas y criterios de aceptación antes de ejecutar la prueba. Ejecuta ambos recorridos sobre los mismos casos, registra versiones de configuración y documenta fallos y reintentos. Mantén separados el uso comunicado por cada proveedor, la tarifa aplicada y los cargos que no dependen de tokens.

La calidad necesita evaluación propia. La revisión adicional puede detectar errores, introducir otros o no cambiar nada; este laboratorio no permite saberlo. Compara la proporción de resultados aceptados, el coste por resultado aceptado y las distribuciones de latencia, teniendo cuidado con muestras pequeñas y con las diferencias entre tareas. El artículo sobre [comparación de modelos en RAG](/posts/rag-comparacion-ab-modelos-protocolo) muestra un protocolo más amplio.

Como ejercicio, cambia la pausa de revisión a 4 ms y vuelve a ejecutar el programa. Antes de mirar el resultado, predice cómo debería cambiar la mediana y explica por qué no puedes esperar una diferencia exacta. Después piensa qué datos adicionales necesitarías para decidir si una revisión real merece su coste.
