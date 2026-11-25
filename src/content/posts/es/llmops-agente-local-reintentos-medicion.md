---
id: "LLMOPS-LOCAL-AGENT"
title: "Medir un agente local: qué costó reintentar una respuesta inválida"
published: "2026-11-25T14:00:00Z"
locale: "es"
translationKey: "llmops-local-agent-retry-measurement"
slug: "llmops-agente-local-reintentos-medicion"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["LLMOPS-EXPERIMENT", "LLMOPS-ROUTING", "P118"]
description: "Instrumenta un agente con un modelo local y compara una ejecución directa con otra que reintenta un error de protocolo."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "ai-agents", "observability", "local-llm"]
---

Una llamada a un modelo puede devolver texto que la aplicación no sabe interpretar. Reintentarlo parece una solución sencilla, pero consume más tiempo y más tokens, y no garantiza que el siguiente intento produzca una respuesta útil.

En el [experimento anterior](/posts/llmops-experimento-latencia-coste-pipelines) medimos pausas artificiales. Esta vez usaremos un modelo local y el agente de revisión de facturas de la serie sobre agentes. La factura y los permisos son ficticios; el agente solo puede proponer una revisión, no modificar la factura.

## Dos recorridos, un mismo objetivo

Ambos recorridos solicitan una propuesta para `F-01` usando el mismo adaptador y modelo. La diferencia es la reacción del cliente cuando el texto del modelo no es JSON válido o no es un objeto JSON:

```text
                  ┌─ direct ─────► una llamada por turno ───────┐
Solicitud F-01 ───┤                                             ├─► resultado
                  └─ retry_once ─► un reintento de JSON inválido ┘
```

El reintento se aplica a ese error de decodificación o de tipo, no a cualquier error posible. Una respuesta que es un objeto JSON pero incumple el resto del protocolo no activa este mecanismo. La llamada repetida usa el mismo historial; no incluye una explicación nueva para corregir al modelo.

## Modelo, datos y límites del experimento

Usamos `onnx-community/Qwen2.5-1.5B-Instruct`, revisión `d54957e3af1be04546436e874a60fe386041b244`, cuantización `q8`, CPU con un hilo y Transformers.js 3.8.1. El adaptador comprueba hashes de los archivos locales y desactiva la descarga remota. Python 3.12.3 y Node 26.13.1 ejecutaron la prueba.

El adaptador inicia un proceso nuevo y carga el modelo **en cada llamada**. Por ello, los tiempos registrados incluyen arranque, carga y generación; no representan la latencia de un servidor que mantiene el modelo caliente. Solo hicimos una ejecución por recorrido, en orden fijo. No hay muestra suficiente para obtener percentiles ni para generalizar la diferencia.

El agente usa un protocolo didáctico de JSON libre, no una API nativa de herramientas. El principal y el estado de la factura están en memoria y son ficticios; no hay autenticación ni escritura. Puedes consultar el [código del agente y su adaptador](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/agent-workflows) y la [instrumentación de este experimento](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations).

## Qué ocurrió en esta ejecución

| Medida | Directo | Un reintento |
| --- | ---: | ---: |
| Resultado | `not_completed` | `not_completed` |
| Llamadas al modelo | 1 | 2 |
| Tokens de entrada totales | 104 | 208 |
| Tokens de salida totales | 7 | 14 |
| Tiempo total, incluida carga en frío | 20,546 s | 38,791 s |
| Estado de la factura al terminar | `open` | `open` |

Los tokens se contaron a partir de los identificadores del tokenizer de este modelo. El recorrido con reintento consumió el doble de tokens registrados y tardó 18,245 segundos más en esta ejecución. Ambos terminaron sin propuesta completada. Eso no demuestra que el reintento nunca ayude; muestra que aquí no resolvió el problema.

La [captura agregada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llmops-foundations/local-agent-experiment.v1.json) conserva duraciones, cantidades, configuración y estados. No conserva el texto del modelo, por lo que no permite inspeccionar la causa exacta de la respuesta inválida. Sabemos que se activó la rama de reintento del adaptador, pero no debemos atribuirle una forma concreta a partir de esta captura.

## Convertir tokens en una hipótesis de coste

El modelo se ejecutó localmente: **no hay factura por token**. Si aplicamos únicamente como ejercicio las tarifas ficticias de la [entrega sobre costes](/posts/llmops-tokens-costes-presupuestos), 1 USD por millón de tokens de entrada y 7 USD por millón de salida, sin caché:

```text
Directo:     (104 × 1 + 7 × 7) / 1.000.000 = 0,000153 USD
Un reintento: (208 × 1 + 14 × 7) / 1.000.000 = 0,000306 USD
```

Son conversiones hipotéticas, no el coste de ejecutar este modelo en CPU ni el precio de un proveedor. Una estimación real tendría que usar las condiciones vigentes e incluir otras partidas aplicables, como infraestructura y llamadas a herramientas.

## Instrumentar sin guardar el contenido

La pieza central mide cada llamada al adaptador y guarda solo duración y cantidades. El texto generado se devuelve al parser, pero no se añade al registro de mediciones:

```python
from time import perf_counter_ns
from model_adapter import JsonModel


class MeasuredModel:
    def __init__(self, generate, retry):
        self.generate = generate
        self.retry = retry
        self.calls = []

    def next(self, history):
        def measured(history):
            start = perf_counter_ns()
            record = self.generate(history)
            duration = perf_counter_ns() - start
            self.calls.append({'duration_ns': duration, 'input_tokens': record['inputTokens'],
                               'output_tokens': len(record['generatedIds'])})
            return record['raw']

        model = JsonModel(measured)
        try:
            return model.next(history)
        except ValueError:
            if not self.retry:
                raise
            return model.next(history)
```

Si el adaptador falla antes de devolver un registro, este código no guarda una duración individual para esa llamada; el tiempo total sí incluye la espera hasta que el agente termina. Para producción habría que registrar los intentos fallidos con estados controlados, sin volcar mensajes de excepción o contenido sensible, y medir por separado la ejecución de herramientas. La instrumentación local tampoco propaga contexto distribuido ni implementa OpenTelemetry.

## Reproducir y ampliar la comparación

El modelo y las dependencias deben estar preparados previamente en el repositorio de ejemplos; el script no los descarga. Desde la raíz, ejecuta:

```bash
PYTHONPATH=packages/llmops-foundations:packages/agent-workflows python3 packages/llmops-foundations/local_agent_experiment.py
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

Las pruebas usan respuestas controladas para comprobar la lógica, incluyendo un caso que sí propone una revisión. Esa prueba no demuestra que el modelo local haya producido una llamada válida. Una prueba específica comprueba que un marcador ficticio en la respuesta no aparezca en la telemetría; no certifica la privacidad del resto de componentes.

Para evaluar una política real de reintentos, utiliza más casos representativos, alterna el orden de ejecución, conserva tanto éxitos como fallos y registra las versiones y condiciones de cada ruta. Compara calidad, latencia y coste por resultado aceptado. En particular, evita concluir que un reintento merece la pena solo porque aumenta el número de respuestas si no sabes cuántas son correctas.
