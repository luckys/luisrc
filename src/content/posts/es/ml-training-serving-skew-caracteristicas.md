---
id: "P158-SKEW"
title: "Training-serving skew: cuando una misma característica cambia al llegar a producción"
published: "2026-11-30T09:30:00Z"
locale: "es"
translationKey: "ml-training-serving-skew-feature-parity"
slug: "ml-training-serving-skew-caracteristicas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P157-DATA", "P158-VERSION"]
description: "Detecta diferencias entre características de entrenamiento e inferencia con ejemplos de ventanas temporales, disponibilidad y unidades."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "feature-engineering", "calidad-de-datos", "inferencia"]
---

Un modelo funciona bien durante la evaluación, pero sus predicciones cambian al desplegarlo. Los pesos son los mismos y el servicio responde sin errores. Al revisar una característica, el equipo descubre que el entrenamiento suma importes en céntimos y el servicio envía euros.

El problema no está en la fórmula del modelo: está recibiendo un dato con un significado distinto al que aprendió. Vamos a reproducir esa situación y otra más sutil: dos cálculos que difieren únicamente en si incluyen el extremo de una ventana temporal.

## Qué esperamos que permanezca igual

El **training-serving skew** describe diferencias entre entrenamiento e inferencia que pueden afectar al comportamiento del modelo. Pueden aparecer por transformaciones distintas, cambios en los datos o bucles de retroalimentación. En este artículo nos centraremos en un caso concreto: **la misma característica calculada de forma diferente** en ambos caminos.

```text
eventos históricos ─→ transformación de entrenamiento ─→ característica ─┐
                                                                       ├─→ comparar
eventos disponibles ─→ transformación de inferencia ───→ característica ─┘
```

La comparación solo tiene sentido si hablamos de la misma entidad, el mismo instante de decisión y una instantánea equivalente de la información disponible. Dos valores distintos pueden ser correctos si se calcularon en momentos diferentes; el objetivo es detectar diferencias inesperadas bajo el mismo contrato.

En la [entrega sobre versionado](/posts/ml-versionado-datasets-features-modelos) vimos por qué conviene conservar la definición de las características. Ahora comprobaremos qué puede ocurrir cuando dos implementaciones de esa definición no coinciden.

## Una suma de las últimas 24 horas

El contrato de nuestro ejemplo dice: para una decisión a las **10:00 del 2 de enero**, sumar en céntimos los importes de eventos ocurridos dentro de la ventana abierta `(decisión − 24 h, decisión)` y disponibles a más tardar en el instante de decisión. Todos los tiempos están en UTC.

| Evento | Ocurre | Disponible | Importe | ¿Entra? |
| --- | --- | --- | ---: | --- |
| A | 1 ene, 10:00 | 1 ene, 10:00 | 500 céntimos | No: está justo en el límite inferior |
| B | 2 ene, 08:00 | 2 ene, 08:00 | 1.500 céntimos | Sí |
| C | 2 ene, 09:00 | 2 ene, 11:00 | 700 céntimos | No: aún no está disponible |

Con esa regla, la característica vale **1.500 céntimos**. El evento C ya había ocurrido, pero llegó una hora después de la decisión. Usarlo en el cálculo histórico introduciría información que el servicio no tenía en ese momento.

## Un carácter cambia la entrada

Supongamos que entrenamiento respeta el contrato, pero inferencia incluye por error el límite inferior:

```python
# Entrenamiento: excluye el límite inferior.
decision - timedelta(hours=24) < event.occurred < decision

# Inferencia con el fallo: incluye el límite inferior.
decision - timedelta(hours=24) <= event.occurred < decision
```

Ambos caminos también deben comprobar que el evento ya estuviera disponible. Con el cambio de `<` a `<=`, el servicio suma A y B y obtiene **2.000 céntimos**. No salta ninguna excepción: ambos valores son números válidos, pero no representan la misma pregunta.

Para hacer visible la consecuencia, el laboratorio aplica una función fija a cada valor. Su salida está entre 0 y 1, pero es una **puntuación didáctica**, no una probabilidad calibrada ni un modelo entrenado:

```text
puntuación = 1 / (1 + exp(-(importe_en_céntimos − 2000) / 1000))
```

| Cálculo | Entrada que recibe la función | Puntuación aproximada |
| --- | ---: | ---: |
| Contrato de entrenamiento | 1.500 céntimos | 0,3775 |
| Inferencia con límite incorrecto | 2.000 céntimos | 0,5000 |
| Inferencia corregida para este ejemplo | 1.500 céntimos | 0,3775 |

No toda diferencia de característica cambiará una decisión y no toda función responderá igual. Aquí elegimos una función sencilla para aislar el efecto. Tampoco hemos medido la calidad de un modelo ni las consecuencias de una decisión real.

## El mismo número con otra unidad

Hay otro fallo independiente: convertir correctamente `1.500` céntimos a `15` euros y entregar `15` a una función que espera céntimos. En nuestro ejemplo, la puntuación baja de `0,3775` a aproximadamente `0,1208`. El servicio recibe un número, pero su unidad no coincide con la del entrenamiento.

Los nombres ayudan: `amount_cents` expresa más que `amount`. Aun así, el nombre no garantiza que el valor sea correcto. El contrato debería fijar unidad, tipo, valores ausentes, moneda, ventana, zona horaria y comportamiento en los límites. Las validaciones y las pruebas deben comprobar esas reglas en los puntos donde se producen y consumen las características.

## Cómo comprobar la paridad

Una prueba útil prepara una misma instantánea de eventos y un mismo instante de decisión, ejecuta las dos rutas y compara cada característica antes de comparar predicciones. Si solo miramos la puntuación final, una diferencia pequeña podría quedar oculta o ser difícil de localizar.

Conviene incluir casos que fuerzan las decisiones del contrato:

- Un evento exactamente en cada límite de la ventana y otro justo a cada lado.
- Un evento ocurrido antes de la decisión pero disponible después.
- Valores ausentes, importes cero si están permitidos y unidades explícitas.
- Empates de tiempo, correcciones y duplicados, con el comportamiento definido para el sistema real.

Nuestro laboratorio comprueba solo parte de esos casos. Su ruta corregida reutiliza la función de entrenamiento: eso evita la diferencia de código mostrada, pero **no demuestra paridad entre sistemas desplegados**. Una base de datos histórica y una caché online podrían contener instantáneas distintas, o un servicio podría ejecutar una versión anterior. Para comprobar un sistema real hay que contrastar también versiones, disponibilidad, serialización y los valores que llegan efectivamente al modelo.

Registrar una muestra de características usadas en inferencia puede ayudar a compararlas después con su reconstrucción histórica, siempre que se establezcan controles de privacidad, acceso y retención apropiados. La [guía de Google sobre sistemas de ML](https://developers.google.com/machine-learning/guides/rules-of-ml/) propone medir explícitamente estas diferencias; no convierte el registro en una garantía automática de corrección.

## Reproducir el ejemplo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/training-serving-skew) contiene los eventos sintéticos, la ruta con el error, la corregida y cuatro pruebas. No necesita instalar paquetes:

```bash
cd packages/training-serving-skew
python3 skew.py
python3 -m unittest -v test_skew.py
```

La implementación es deliberadamente local y en memoria. No entrena un modelo, no usa una feature store y no reproduce retrasos de red ni concurrencia. Para un sistema real también necesitamos medir la calidad con etiquetas disponibles más adelante, vigilar cambios en la distribución y revisar errores por segmentos relevantes. Paridad de características y rendimiento del modelo son preguntas relacionadas, pero una no demuestra la otra.

## Para seguir aprendiendo

- [Google: reglas de ML y training-serving skew](https://developers.google.com/machine-learning/guides/rules-of-ml/).
- [Feast: point-in-time joins](https://docs.feast.dev/getting-started/concepts/point-in-time-joins), sobre la reconstrucción histórica de características.
- [Código y pruebas del ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/training-serving-skew).
- [Versionar datos y modelos](/posts/ml-versionado-datasets-features-modelos), la entrega anterior.
