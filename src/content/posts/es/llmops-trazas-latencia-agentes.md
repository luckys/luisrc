---
id: "LLMOPS-TRACES"
title: "Trazas y latencia en agentes de IA: descubre dónde pasa el tiempo"
published: "2026-11-24T13:00:00Z"
locale: "es"
translationKey: "llmops-agent-traces-latency"
slug: "llmops-trazas-latencia-agentes"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P059", "P118", "AGENT-DRY-RUN"]
description: "Aprende a interpretar trazas de un flujo con modelos y herramientas, a comparar latencias y a limitar los datos que envías a telemetría."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "observability", "ai-agents", "latency"]
---

Una respuesta tarda diez segundos. La aplicación registra que «la llamada al modelo» terminó correctamente, pero el flujo también consultó una herramienta y repitió una operación. Con un único tiempo total no sabemos dónde investigar.

Una **traza** ayuda a reconstruir ese recorrido. En esta primera entrega de LLMOps veremos cómo relacionar una petición con sus pasos, interpretar su duración y elegir qué información merece llegar al sistema de observabilidad. Usaremos tiempos ficticios para entender el mecanismo, no para afirmar que un modelo o proveedor sea más rápido que otro.

## Una traza cuenta el recorrido; un span representa un paso

Imagina una petición que pide un resumen de una factura. El flujo llama a un modelo y después consulta una herramienta. Cada operación medida es un **span** con principio, final y una relación con su operación padre. El conjunto forma una **trace**.

```text
trace: petición de resumen
└── request [0 ─────────────────────────────── 150 ms]
    ├── model [0 ─────────────────── 120 ms]
    └── tool                         [120 ─── 150 ms]
```

En este ejemplo los pasos son secuenciales y no hay tiempo adicional entre ellos. Por eso 120 ms + 30 ms = 150 ms. Es una simplificación: en una aplicación puede haber espera en cola, procesamiento propio, reintentos o pasos que no se hayan instrumentado.

Los spans suelen compartir un `trace_id`; cada uno tiene su `span_id` y un identificador de padre. La jerarquía expresa relaciones entre operaciones y ayuda a leer el recorrido. Si hay llamadas a otros servicios, hay que propagar el contexto para que los spans sigan correlacionados. La documentación de [trazas](https://opentelemetry.io/docs/concepts/signals/traces/) y de [propagación de contexto](https://opentelemetry.io/docs/concepts/context-propagation/) de OpenTelemetry describe estos conceptos con más detalle.

## Cómo leer duraciones sin sumarlas a ciegas

El span padre ya incluye el tiempo de sus hijos. Sumar `request + model + tool` contaría dos veces el mismo intervalo. Si varias herramientas se ejecutan en paralelo, sumar sus duraciones tampoco representa necesariamente la espera del usuario: sus intervalos se solapan.

```text
Tiempo ───────►
request  [──────────────────── 150 ms ────────────────────]
tool A   [────────────── 100 ms ──────────────]
tool B   [──────────────────── 150 ms ────────────────────]
```

Si ambos pasos comienzan juntos y la respuesta espera a los dos, la espera de esa fase es de aproximadamente 150 ms, no 250 ms. El tiempo total dependerá además del resto del recorrido. Para reducir la latencia percibida conviene investigar el **camino crítico**, la secuencia de dependencias que limita la finalización, no necesariamente el span con más trabajo acumulado.

En una respuesta en streaming también conviene diferenciar el tiempo hasta el primer contenido visible (**time to first token**, TTFT, según cómo lo defina la instrumentación) del tiempo hasta completar la respuesta. Una mejora en uno no implica automáticamente una mejora en el otro. El artículo sobre [generación y streaming](/posts/generacion-streaming-ttft-latencia) profundiza en esa distinción.

## Laboratorio: comparar dos recorridos ficticios

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations) incluye un simulador sin dependencias ni red. `direct` tiene dos pasos y `reviewed` añade una revisión simulada. Los tiempos se fijan en el código: no se ejecuta un modelo ni se mide un reloj.

```python
import json


PIPELINES = {
    'direct': [('model', 120), ('tool', 30)],
    'reviewed': [('model', 120), ('tool', 30), ('review', 80)],
}


def run_pipeline(pipeline, user_input):
    if pipeline not in PIPELINES:
        raise ValueError('unknown pipeline')

    # The input stands in for untrusted content; it is not needed in telemetry.
    del user_input
    trace_id = 'example-trace'
    root_id = 'request-0'
    elapsed = 0
    spans = []
    for index, (name, duration) in enumerate(PIPELINES[pipeline], start=1):
        spans.append({'trace_id': trace_id, 'span_id': f'step-{index}',
                      'parent_id': root_id, 'name': name,
                      'start_ms': elapsed, 'duration_ms': duration})
        elapsed += duration
    root = {'trace_id': trace_id, 'span_id': root_id, 'parent_id': None,
            'name': 'request', 'start_ms': 0, 'duration_ms': elapsed}
    return {'pipeline': pipeline, 'duration_ms': elapsed, 'spans': [root, *spans]}


if __name__ == '__main__':
    for name in PIPELINES:
        print(json.dumps(run_pipeline(name, 'fictional input'), ensure_ascii=False))
```

Ejecuta el programa y sus pruebas desde la raíz del repositorio:

```bash
python3 packages/llmops-foundations/trace_lab.py
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

| Recorrido | Modelo | Herramienta | Revisión | Total simulado |
| --- | ---: | ---: | ---: | ---: |
| `direct` | 120 ms | 30 ms | — | 150 ms |
| `reviewed` | 120 ms | 30 ms | 80 ms | 230 ms |

La diferencia de 80 ms procede del paso añadido porque así se definió el ejercicio. No demuestra cuánto cuesta una revisión real ni cuál de los dos recorridos es mejor: habría que evaluar también su calidad, tasa de errores y objetivo de negocio.

Los identificadores son constantes y el formato es propio del ejercicio. No son identificadores válidos para correlacionar peticiones reales, no usamos un SDK de OpenTelemetry y la salida no es OTLP. Una implementación real necesita generar identificadores adecuados, medir con relojes apropiados y propagar el contexto entre procesos.

## Qué información incluir en la telemetría

Para diagnosticar tiempos puede ser útil registrar el nombre controlado de la operación, su duración, el resultado y la versión de configuración. También puede interesar identificar el modelo y contar tokens cuando el proveedor ofrece esos datos. Cada atributo debe responder a una necesidad concreta y ajustarse a la política de datos del sistema.

Evita enviar por defecto el texto completo del usuario, documentos recuperados, respuestas, argumentos de herramientas o secretos. Incluso los atributos que parecen inocuos pueden identificar a una persona o revelar información comercial cuando se combinan. El laboratorio descarta su entrada y una prueba verifica que un marcador ficticio no aparezca en la salida; eso no certifica el comportamiento de un proveedor, un SDK o el resto de la aplicación.

También hay decisiones operativas: quién puede consultar las trazas, cuánto tiempo se conservan, qué ocurre con las muestras y cómo se eliminan datos. Los nombres de usuario o identificadores de factura como etiquetas de métricas pueden generar muchísimas series, además de exponer datos. Una traza individual puede ayudar a investigar un caso; las métricas agregadas permiten observar tendencias sin usar cada identificador como etiqueta.

## De una traza a una decisión

Una traza lenta es una pista, no una distribución. Antes de cambiar el sistema, compara muchas peticiones representativas, separa los recorridos y examina errores, reintentos y percentiles. Si el flujo usa herramientas o modelos distintos, documenta esas diferencias: una muestra puede contener trabajo más difícil que otra.

Para practicar, modifica en local el tiempo ficticio de `tool` y predice qué ocurrirá con el total antes de ejecutar el programa. Después dibuja dos herramientas paralelas y observa por qué habría que cambiar el simulador, que actualmente suma pasos secuenciales. En la siguiente entrega abordaremos cómo relacionar uso de tokens, precios y presupuestos sin confundir una estimación con una factura real.
