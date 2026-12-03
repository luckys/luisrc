---
id: "P163-INT8"
title: "Cuantización INT8: escala, punto cero y errores explicados con números"
published: "2026-12-01T13:30:00Z"
locale: "es"
translationKey: "int8-quantization-scale-rounding-saturation"
slug: "cuantizacion-int8-escala-redondeo-saturacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P163-OPTIMIZATION"]
description: "Convierte valores a INT8 paso a paso y entiende los compromisos entre precisión, rango y calibración."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "inferencia", "cuantizacion", "int8"]
---

Al cuantizar un modelo, un valor como `0,26` puede terminar representado por el entero `3`. Más tarde, al convertirlo de vuelta, obtenemos `0,30`. ¿Dónde quedaron los `0,04` de diferencia? ¿Y qué sucede si el valor original es demasiado grande para representarlo?

La respuesta depende de la escala y del rango elegidos. Vamos a recorrer una cuantización **INT8 afín** con números pequeños. Después veremos por qué esta operación aislada no basta para predecir la calidad o la velocidad de un modelo completo.

## Una cuadrícula de valores posibles

Un entero INT8 con signo puede tomar valores de `−128` a `127`. Una forma habitual de asociarlo con un número real es guardar una **escala** positiva y un **punto cero** entero:

```text
cuantizar:      q = limitar(redondear(x / escala) + punto_cero)
descuantizar:   x aproximado = escala × (q − punto_cero)
```

La función `limitar` mantiene `q` dentro del intervalo de INT8. El punto cero indica qué entero representa el valor real cero: si es `−3`, el entero `−3` se reconstruye como `0`. No debe confundirse con un valor de la entrada que necesariamente sea cero.

Podemos imaginar los valores reconstruibles como marcas igualmente espaciadas. Con escala `0,1` y punto cero `0`, algunas son:

```text
entero q:       −2      −1       0       1       2       3
valor aprox.:  −0,2    −0,1     0,0     0,1     0,2     0,3
                                                       ↑
                                              0,26 se aproxima aquí
```

No todos los números reales tienen una marca exacta. Al convertirlos, elegimos una cercana y perdemos el detalle que queda entre marcas. Este ejemplo usa una sola escala para todos los valores; una implementación también puede usar escalas diferentes por canal u otra granularidad compatible con sus operadores.

## Convertir y reconstruir un valor

Con `x = 0,26`, escala `0,1` y punto cero `0`:

1. Dividimos: `0,26 / 0,1 = 2,6`.
2. Redondeamos a `3` y sumamos el punto cero: `q = 3`.
3. Reconstruimos: `0,1 × (3 − 0) = 0,30`.

La diferencia entre el valor reconstruido y el original es `+0,04`. El signo indica la dirección del error; su magnitud es `0,04`. La descuantización no recupera los bits perdidos: devuelve el valor de la marca elegida.

El [operador `QuantizeLinear` de ONNX](https://onnx.ai/onnx/operators/onnx__QuantizeLinear.html) especifica redondeo al entero más cercano y, en caso de empate, al par más cercano. Nuestro ejemplo escalar usa esa regla mediante `round` de Python. Otras operaciones y sistemas pueden usar convenciones o tipos diferentes; además, las operaciones en coma flotante pueden no representar exactamente números decimales como `0,1`.

## Cuando el valor supera el rango

Con la misma escala y punto cero, el menor valor reconstruible es `−12,8` y el mayor `12,7`. Si intentamos cuantizar `20`, el cálculo previo daría `200`, que no cabe en INT8. La saturación lo limita a `127`:

| Valor original | Entero guardado | Valor reconstruido | Reconstruido − original |
| ---: | ---: | ---: | ---: |
| `0,26` | `3` | `0,30` | `+0,04` |
| `−0,26` | `−3` | `−0,30` | `−0,04` |
| `20,00` | `127` | `12,70` | `−7,30` |
| `−20,00` | `−128` | `−12,80` | `+7,20` |

La diferencia ya no es solo la distancia hasta una marca cercana: el valor estaba fuera del intervalo representable. Por eso la afirmación «el error es como mucho media escala» solo se aplica bajo condiciones concretas de redondeo **sin saturación**, no a cualquier entrada.

## Elegir una escala implica un compromiso

Con el mismo número de enteros disponibles, una escala mayor cubre un intervalo real más amplio, pero separa más las marcas. Una escala menor ofrece pasos más finos y, a la vez, un intervalo representable más estrecho. El punto cero desplaza ese intervalo: puede ser útil cuando los valores no se distribuyen de forma simétrica alrededor de cero.

En cuantización estática, un proceso de **calibración** usa datos representativos para estimar parámetros de ciertas activaciones. Si los datos futuros contienen valores distintos, pueden aparecer más saturaciones o errores de aproximación. Unos pocos valores extremos también pueden influir en la escala elegida y dejar menos resolución para el resto. Los métodos y sus decisiones concretas varían; no hay una escala óptima universal.

En cuantización dinámica algunos parámetros de activación se calculan durante la inferencia. Esto cambia los costes y evita fijar de antemano esos rangos concretos, pero no garantiza por sí solo mayor precisión ni menor latencia. La [documentación de ONNX Runtime](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) describe ambas modalidades.

Puedes experimentar con ese compromiso: cambia la escala y mueve el valor de entrada para ver el entero, el valor reconstruido y el error. El explorador mantiene el punto cero en `0` y utiliza pasos representables exactamente en binario para mostrar los empates de redondeo.

<iframe src="/assets/interactive/int8-quantization/explorer.html" title="Explorador de escala y saturación INT8" loading="lazy" style="width:100%;height:800px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el explorador en una pestaña](/assets/interactive/int8-quantization/explorer.html).

## Una operación no es un modelo completo

Un modelo ejecuta muchas operaciones y puede mantener algunas capas o acumulaciones en tipos de mayor precisión. Los errores pueden propagarse de formas distintas según los valores y la arquitectura. Para saber si la cuantización resulta aceptable hay que comparar salidas y métricas de la tarea con un conjunto apropiado, no deducirlo solo del error de un número.

También hay que medir tamaño y latencia en el dispositivo y runtime previstos. Un archivo más pequeño no garantiza una inferencia más rápida. En la [entrega anterior](/posts/optimizacion-modelos-onnx-cuantizacion-destilacion) medimos una red pequeña cuantizada en CPU: su estado ocupó menos, pero sus llamadas locales fueron más lentas en aquella ejecución.

## Reproducir el cálculo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/int8-quantization-basics) implementa la operación para un valor escalar:

```python
q = max(-128, min(127, round(value / scale) + zero_point))
reconstructed = scale * (q - zero_point)
```

Desde el repositorio de ejemplos, sin instalar dependencias:

```bash
cd packages/int8-quantization-basics
python3 quantization.py
python3 -m unittest -v test_quantization.py
```

Las pruebas cubren redondeo, saturación, un punto cero distinto de cero y parámetros inválidos. Este código explica la fórmula: **no cuantiza un modelo ONNX o PyTorch, no calibra datos y no mide kernels de hardware**. Para una decisión de despliegue hay que usar las herramientas del modelo y comprobar sus resultados en el entorno previsto.

## Para seguir aprendiendo

- [ONNX: operador QuantizeLinear](https://onnx.ai/onnx/operators/onnx__QuantizeLinear.html), con reglas de redondeo y saturación.
- [ONNX Runtime: cuantización de modelos](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html), sobre formatos y calibración.
- [Código y pruebas del ejemplo escalar](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/int8-quantization-basics).
- [Optimizar modelos de ML](/posts/optimizacion-modelos-onnx-cuantizacion-destilacion), la entrega anterior.
