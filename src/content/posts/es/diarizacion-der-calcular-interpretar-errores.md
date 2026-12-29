---
id: "P151-DER"
title: "Cómo se mide la diarización: voz omitida, falsas alarmas y confusión de hablante"
published: "2026-11-29T16:30:00Z"
locale: "es"
translationKey: "diarization-error-rate-example"
slug: "diarizacion-der-calcular-interpretar-errores"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P151-DIARIZATION"]
description: "Calcula una tasa de error de diarización paso a paso y descubre cómo influyen el solapamiento y el protocolo de evaluación."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "diarizacion", "evaluacion", "metricas"]
---

Un sistema transcribe una reunión y añade etiquetas para indicar quién habló. A simple vista, los turnos parecen razonables. Pero ¿qué ocurre si se ha saltado una intervención breve o ha atribuido a otra persona parte de una frase? Para comparar la salida con una referencia necesitamos contar también esos errores.

En la [entrega anterior](/posts/diarizacion-hablantes-solapamiento-alineacion) vimos cómo una voz puede quedar oculta cuando dos personas hablan a la vez. Ahora calcularemos la **diarization error rate**, o **DER**, con una conversación inventada de seis segundos. El ejemplo es pequeño a propósito: permite seguir cada decisión sin confundir el resultado con una evaluación de un sistema real.

## Qué compara la métrica

La referencia indica qué hablantes están activos en cada intervalo. La hipótesis es la salida del sistema. Tras establecer una correspondencia entre sus etiquetas, la DER suma tres clases de error y las divide entre el tiempo de hablante de la referencia:

```text
DER = (voz omitida + falsa alarma + confusión de hablante)
      / tiempo de hablante en la referencia
```

- **Voz omitida:** la referencia contiene más hablantes activos de los que detecta el sistema.
- **Falsa alarma:** el sistema indica más hablantes activos de los que recoge la referencia.
- **Confusión de hablante:** hay actividad detectada, pero se atribuye al hablante equivocado después de establecer la correspondencia de etiquetas.

Estos componentes se expresan en duración. Cuando varias personas hablan a la vez, se cuentan sus tiempos por separado: un segundo con dos hablantes aporta **dos segundos de hablante**, aunque en el reloj solo haya pasado un segundo. En una región sin voz de referencia, una voz inventada añade falsa alarma, pero no aumenta el denominador.

## Una conversación de seis intervalos

Cada fila representa un segundo completo. Para simplificar, las letras de la hipótesis ya están asociadas con las de la referencia; más adelante veremos por qué normalmente hay que calcular esa correspondencia.

| Intervalo | Referencia | Hipótesis | Error |
| --- | --- | --- | --- |
| 0–1 s | A | A | Ninguno |
| 1–2 s | A | Nadie | 1 s de voz omitida |
| 2–3 s | B | A | 1 s de confusión |
| 3–4 s | B | B | Ninguno |
| 4–5 s | A y B | A | 1 s de voz omitida: falta B |
| 5–6 s | Nadie | B | 1 s de falsa alarma |

El intervalo 4–5 es especialmente fácil de contar mal. El sistema acierta al detectar a A, pero no representa a B. Como la referencia contiene dos voces y la hipótesis una, falta un segundo de hablante. No contamos también ese mismo segundo como confusión.

```text
Tiempo de reloj:      0     1     2     3     4     5     6 s
Referencia A:        [  A  ][  A  ]            [  A  ]
Referencia B:                    [  B  ][  B  ][  B  ]
Hipótesis:           [  A  ][     ][  A  ][  B  ][  A  ][  B  ]
```

La referencia suma `1 + 1 + 1 + 1 + 2 = 6` segundos de hablante. El numerador contiene dos segundos omitidos, uno de falsa alarma y uno de confusión:

```text
DER = (2 + 1 + 1) / 6 = 4/6 ≈ 66,7 %
```

La cifra describe esta anotación y esta hipótesis concretas. No significa que dos tercios de las palabras estén mal transcritas: la DER mide actividad y atribución temporal de hablantes, no la exactitud de las palabras.

## Las etiquetas son arbitrarias

Un sistema podría llamar `0` a la voz que la referencia llama `B` y `1` a la voz que la referencia llama `A`. El nombre, por sí solo, no es un error. Antes de medir la confusión, un evaluador establece una correspondencia entre las etiquetas de referencia y las del sistema según el protocolo elegido.

Esa correspondencia se calcula sobre la grabación o región de evaluación, no se cambia a conveniencia en cada segundo para borrar errores. Puede haber distinto número de etiquetas en cada lado; un evaluador general debe contemplarlo. En el primer ejemplo las letras ya están alineadas; a continuación veremos una correspondencia calculada para un caso pequeño.

### Un ejemplo con etiquetas todavía sin asociar

Supongamos ahora que la referencia mantiene las seis filas anteriores, pero la hipótesis devuelve `x`, `x`, `y`, `z`, `x+y` y `z`. A partir de esas filas construimos una matriz que cuenta cuántos segundos coinciden cada etiqueta de hipótesis y cada hablante de referencia. El solapamiento contribuye a cada pareja activa:

| Hipótesis | Referencia A | Referencia B |
| --- | ---: | ---: |
| x | 3 | 1 |
| y | 1 | 2 |
| z | 0 | 1 |

La mejor asignación **uno a uno** para toda la región es `x → A` e `y → B`: suma cinco segundos de coincidencia. `z` queda sin pareja, aunque aparece durante un turno de B. El sistema ha repartido esa voz entre dos etiquetas y no puede recibir crédito por ambas como si fueran una sola. En los seis intervalos hay un segundo de confusión, uno de falsa alarma y seis segundos de hablante de referencia: `DER = 2/6 = 33,3 %`.

La elección tiene que ser global. Si una matriz alternativa contiene `x-A = 3`, `x-B = 2`, `y-A = 2` e `y-B = 0`, elegir primero la pareja individual más grande (`x-A`) solo consigue tres coincidencias en total. En cambio, `x-B` junto con `y-A` suma cuatro. Por eso una estrategia voraz no garantiza la mejor correspondencia. La [documentación de pyannote.metrics](https://pyannote.github.io/pyannote-metrics/reference.html) describe una asignación óptima uno a uno mediante el algoritmo húngaro.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/diarization-error-example) incluye `mapping_demo.py`, que enumera asignaciones posibles en ejemplos diminutos y selecciona la que maximiza la coincidencia. Para reproducirlo:

```bash
cd packages/diarization-error-example
python3 mapping_demo.py
python3 -m unittest -v test_mapping_demo.py
```

Al excluir el solapamiento, el ejemplo vuelve a calcular la correspondencia sobre las filas restantes y obtiene `2/4 = 50 %`. En este caso concreto la asignación elegida no cambia, pero podría cambiar con otros datos. El código limita la búsqueda a seis etiquetas por lado porque enumerar permutaciones crece factorialmente; solo maneja intervalos uniformes de un segundo, sin collar ni límites arbitrarios. Los empates se resuelven por orden de etiqueta. Es una demostración didáctica, no un evaluador validado ni una forma de identificar personas: utiliza la referencia para calcular la correspondencia.

## Qué cambia al excluir el solapamiento

Algunos protocolos excluyen de la evaluación los intervalos en los que la referencia anota varias voces. Si quitamos el intervalo 4–5, desaparece un segundo omitido, pero también desaparecen **dos segundos de hablante del denominador**:

```text
DER sin solapamiento = (1 + 1 + 1) / 4 = 75 %
```

El porcentaje sube de `66,7 %` a `75 %` aunque haya menos errores contados. No es una contradicción: hemos cambiado también la cantidad de referencia evaluada. Esto no significa que excluir el solapamiento aumente siempre la DER; depende de los errores presentes en la región retirada.

Puedes cambiar las voces que devuelve el sistema en cada intervalo y observar el resultado. La correspondencia entre las etiquetas A y B permanece fija para que sea fácil comparar las hipótesis: un evaluador general tendría que establecerla según su protocolo.

<iframe src="/assets/interactive/diarization-error/explorer.html" title="Explorador de errores de diarización" loading="lazy" style="width:100%;height:1000px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el explorador en una pestaña](/assets/interactive/diarization-error/explorer.html).

Otro ajuste frecuente es el **collar**, un margen alrededor de los cambios anotados que se excluye para no penalizar ciertas diferencias pequeñas en los límites. Su anchura y definición forman parte del protocolo; en nuestro cálculo no aplicamos ninguno. También hay que indicar qué regiones del audio se evalúan, cómo se tratan los silencios, la correspondencia de etiquetas y la versión de la herramienta. Dos DER calculadas con reglas diferentes pueden no ser comparables.

## Reproducir el cálculo

El [ejemplo completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/diarization-error-example) representa cada segundo como un conjunto de hablantes activos. La parte central cuenta los errores para una correspondencia ya fijada:

```python
missed += max(0, len(ref) - len(hyp))
false_alarm += max(0, len(hyp) - len(ref))
confusion += min(len(ref), len(hyp)) - len(ref & hyp)
total += len(ref)
```

`ref` y `hyp` son conjuntos de etiquetas activas durante un segundo, ya asociadas entre sí. Por eso `len(ref & hyp)` cuenta las voces compartidas. El código puede excluir las filas con solapamiento en la referencia; no calcula correspondencias, márgenes ni límites temporales arbitrarios. Es una herramienta didáctica, no un sustituto de un evaluador de diarización.

Para ejecutarlo desde el repositorio de ejemplos, sin dependencias externas:

```bash
cd packages/diarization-error-example
python3 der.py
python3 -m unittest -v test_der.py
```

Las pruebas comprueban los dos resultados y rechazan tanto secuencias de distinta duración como una referencia sin tiempo de voz. En este último caso la división no está definida; devolver cero ocultaría el problema, incluso si hay falsas alarmas.

## Cómo usar el resultado

Conserva los tres componentes además de la cifra agregada. Dos sistemas con la misma DER pueden fallar de formas diferentes: uno puede perder intervenciones y otro atribuirlas a la persona equivocada. La importancia de cada fallo depende de la aplicación.

Para una evaluación útil hacen falta grabaciones representativas y referencias revisadas, con criterios claros para el solapamiento y los límites de turno. También conviene analizar grabaciones y condiciones por separado: una media puede ocultar un mal resultado en llamadas ruidosas o conversaciones con muchos participantes. La DER no identifica personas por su nombre ni sustituye una evaluación de la transcripción.

## Para seguir aprendiendo

- [Artículo de pyannote.metrics sobre métricas de diarización](https://github.com/pyannote/pyannote-metrics-paper/blob/master/paper.tex), con las definiciones de los componentes.
- [Implementación de métricas de pyannote.audio](https://github.com/pyannote/pyannote-audio/blob/main/src/pyannote/audio/utils/metric.py), para estudiar una implementación y sus límites.
- [Código y pruebas del ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/diarization-error-example).
- [Diarización de voz y solapamiento](/posts/diarizacion-hablantes-solapamiento-alineacion), la entrega anterior.
