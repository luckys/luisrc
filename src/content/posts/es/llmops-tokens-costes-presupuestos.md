---
id: "LLMOPS-COSTS"
title: "Tokens y costes de un agente de IA: cómo hacer una estimación útil"
published: "2026-11-24T14:00:00Z"
locale: "es"
translationKey: "llmops-token-costs-budgets"
slug: "llmops-tokens-costes-presupuestos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLMOPS-TRACES", "P066"]
description: "Aprende a estimar el coste de llamadas a modelos, sumar reintentos y diseñar límites sin confundir una simulación con una factura."
author: "Luis Ramírez Calle"
series: "LLMOps: observabilidad, coste y operación"
tags: ["llmops", "tokens", "cost", "ai-agents"]
---

Una petición al agente cuesta menos de un céntimo en la estimación inicial. Después aparecen las llamadas a herramientas, una segunda consulta al modelo y los reintentos cuando falla el formato. El coste de la operación completa ya no se parece al de la primera llamada.

En la [entrega anterior](/posts/llmops-trazas-latencia-agentes) seguimos el tiempo de un flujo con trazas. Ahora vamos a contar el uso de cada llamada y convertirlo en una estimación de coste. Los precios de los ejemplos son **ficticios** y no representan ninguna oferta ni factura.

## Qué se cuenta en una llamada a un modelo

Una aplicación envía al modelo instrucciones, mensajes y, en ocasiones, documentos o resultados de herramientas. El modelo produce una salida. Ambos lados pueden medirse en **tokens**, unidades determinadas por el tokenizador y el servicio que se utilice. Un token no equivale siempre a una palabra ni a un número fijo de caracteres.

En algunos servicios, una parte de la entrada puede recuperarse desde una caché y facturarse con una tarifa diferente. El detalle depende del proveedor. Por ejemplo, la documentación de [Google Cloud sobre context caching](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/context-cache/context-cache-overview) explica el campo de tokens cacheados; no conviene asumir que todos los proveedores presentan los contadores de la misma forma.

```text
Petición del usuario
  ├─ llamada 1: instrucciones + documento ──► salida del modelo
  ├─ herramienta: consulta                       └─ posible coste propio
  └─ llamada 2: contexto + resultado ────────► respuesta final
                         └─ un reintento añadiría otra llamada
```

El mismo contexto puede enviarse más de una vez y contribuir al uso de varias llamadas. También puede haber costes de búsqueda, almacenamiento, herramientas o infraestructura que no aparezcan en el contador de tokens. Para analizar la operación completa hay que decidir qué partidas incluir.

## Una fórmula con precios inventados

Supongamos que una respuesta del proveedor indica `1.000` tokens totales de entrada, de los que `400` se sirvieron desde caché, y `200` tokens de salida. Para este ejemplo elegimos estas tarifas ficticias por millón de tokens:

| Categoría | Precio ficticio |
| --- | ---: |
| Entrada no cacheada | 1 USD |
| Entrada cacheada | 0,50 USD |
| Salida | 7 USD |

La entrada cacheada es un **subconjunto** de la entrada total en este ejemplo. Por tanto, se restan los 400 tokens antes de aplicar la tarifa normal; sumarlos al total cobraría esa parte dos veces.

```text
coste = (600 × 1 + 400 × 0,50 + 200 × 7) / 1.000.000
      = 0,0022 USD por la llamada ficticia
```

Si hay un reintento con 500 tokens de entrada no cacheada y 100 de salida, el coste ficticio de ese segundo intento es `0,0012 USD`. El total de ambos intentos es `0,0034 USD`, aunque la primera respuesta no haya sido útil.

La fórmula es deliberadamente sencilla. Un contrato real puede cobrar creación o almacenamiento de caché, distintas modalidades, herramientas, tramos, impuestos o condiciones adicionales. La página de [precios de Google Cloud](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing) muestra ejemplos de categorías y tarifas variables. Para obtener una cifra real, consulta el contrato y la versión de precios aplicable, y reconcilia después con el consumo facturado.

## Laboratorio: calcular el coste por intento

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llmops-foundations) implementa esa fórmula con `Decimal` para evitar depender de la representación binaria de decimales. Las tarifas son constantes de prueba, no una lista de precios mantenida.

```python
from decimal import Decimal

INPUT_RATE = Decimal('1')
CACHED_RATE = Decimal('0.5')
OUTPUT_RATE = Decimal('7')
MILLION = Decimal('1000000')


def estimate(input_tokens, cached_tokens, output_tokens):
    counts = (input_tokens, cached_tokens, output_tokens)
    if any(type(count) is not int or count < 0 for count in counts):
        raise ValueError('token counts must be non-negative integers')
    if cached_tokens > input_tokens:
        raise ValueError('cached tokens cannot exceed input tokens')
    return ((input_tokens - cached_tokens) * INPUT_RATE
            + cached_tokens * CACHED_RATE
            + output_tokens * OUTPUT_RATE) / MILLION


def under_budget(estimated_cost, budget):
    if not all(isinstance(value, Decimal) and value.is_finite() and value >= 0
               for value in (estimated_cost, budget)):
        raise ValueError('cost and budget must be finite non-negative Decimals')
    return estimated_cost <= budget
```

Para sumar los dos intentos y comparar el resultado con un presupuesto ficticio:

```python
from decimal import Decimal
from cost_lab import estimate, under_budget

total = estimate(1000, 400, 200) + estimate(500, 0, 100)
print(total)  # 0.0034
print(under_budget(total, Decimal('0.0033')))  # False
```

Desde la raíz del repositorio de ejemplos, ejecuta las pruebas con:

```bash
PYTHONPATH=packages/llmops-foundations python3 -m unittest discover -s packages/llmops-foundations/tests -v
```

Las pruebas comprueban la resta de tokens cacheados, la suma de intentos, los valores inválidos y el límite del presupuesto. Usa los dos fragmentos en un archivo situado junto a `cost_lab.py`, o ejecuta el segundo con ese directorio en `PYTHONPATH`.

## Un presupuesto necesita actuar antes de gastar

`under_budget` compara un coste con un límite después de recibir dos valores. No impide ninguna llamada, no reserva dinero y no coordina peticiones concurrentes. Dos procesos podrían comprobar a la vez el mismo saldo disponible y ambos comenzar una operación que, sumada, lo exceda.

Un control operativo necesita una política más completa. Antes de cada llamada se puede estimar una reserva conservadora a partir de la entrada y del máximo de salida permitido; al finalizar se registra el uso conocido y se ajusta la reserva. Hay que decidir cómo gestionar fallos, información de uso ausente, peticiones que permanecen en curso y reintentos. Si varios procesos comparten el presupuesto, la reserva requiere coordinación atómica o un mecanismo equivalente.

Incluso así, un límite interno puede no coincidir exactamente con la factura: las tarifas, el redondeo y los cargos externos dependen del contrato. Una alerta, un límite por petición y un presupuesto compartido resuelven problemas distintos. Elige qué hacer cuando se alcanza cada uno: detener, pedir autorización o dirigir al usuario a otro flujo. Cambiar a un modelo más barato también requiere evaluar si sigue cumpliendo la tarea.

## Medir coste por resultado útil

El gasto total ayuda a gestionar una factura, pero no explica por sí solo la calidad del sistema. Si dos recorridos atienden el mismo conjunto de tareas, compara su coste total con el número de resultados que cumplen criterios acordados. Incluye las llamadas fallidas y los reintentos en el numerador.

Por ejemplo, si una prueba ficticia cuesta `10 USD` en total y produce 80 resultados aceptados, el coste observado por resultado aceptado es `0,125 USD` para esa muestra. No significa que los 20 restantes fueran gratuitos ni garantiza el mismo valor con otras tareas. Si no hay resultados aceptados, el cociente no está definido y conviene investigar el fallo en vez de presentar un coste por respuesta útil.

Para continuar el ejercicio, cambia el número de reintentos y compara el coste total con un presupuesto. Después enumera qué datos faltan para estimar tu propio flujo: tarifas vigentes, uso de herramientas, límites de salida, calidad y frecuencia de fallos. Esa lista será más útil que copiar el precio ficticio de este artículo.
