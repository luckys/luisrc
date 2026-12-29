---
id: "P150-ASR"
title: "Reconocimiento de voz: cómo evaluar transcripciones con ruido y sin él"
published: "2026-11-29T15:00:00Z"
locale: "es"
translationKey: "asr-speech-recognition-wer-noise"
slug: "asr-reconocimiento-voz-wer-ruido"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P103", "P147-MFCC", "P149-ESC50"]
description: "Compara dos modelos de reconocimiento de voz en un ejemplo sintético y aprende a interpretar WER, CER y marcas temporales."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "asr", "whisper", "wer", "evaluacion"]
---

Un reconocedor automático devuelve una frase que no se parece a la que se le pidió leer a un sintetizador. Añadimos ruido y vuelve a producir otra frase. ¿Ha sido el ruido el único problema? Con un ejemplo no podemos saberlo, pero sí podemos medir los errores observados y examinar qué información nos falta.

En este laboratorio transcribiremos una frase en español generada localmente con **eSpeak NG**. Compararemos dos versiones de Whisper Tiny y Base en formato ONNX, primero con el audio limpio y después con ruido sintético. El resultado es deliberadamente pequeño: una sola voz artificial y una frase no representan el comportamiento de un sistema de reconocimiento en general.

## Del audio a una transcripción

El **automatic speech recognition** o **ASR** transforma una señal de voz en una secuencia de texto. Un sistema puede comenzar con características acústicas, como espectrogramas o bandas Mel, procesarlas con un modelo y generar tokens que se convierten en palabras. Algunas arquitecturas aprenden partes de esa representación a partir de la señal; los pasos concretos dependen del modelo.

```text
voz → muestras → representación acústica → modelo → tokens → texto
                                                   └→ tiempos estimados
```

El texto puede incluir errores aunque la señal sea clara. Acento, idioma, pronunciación, calidad del micrófono, voces superpuestas y ruido son algunas de las condiciones que cambian la dificultad. Una transcripción plausible tampoco es una garantía de que coincida con lo que se dijo.

## CTC y modelos encoder-decoder

**Connectionist Temporal Classification** (**CTC**) permite entrenar modelos cuando conocemos la transcripción, pero no el instante exacto de cada carácter. Introduce un símbolo *blank* y suma probabilidades de caminos que se reducen al mismo resultado. Por ejemplo, un camino `l, blank, l` puede representar dos letras `l`; la repetición y el blank se tratan en un orden definido al colapsar el camino. La [entrega sobre CTC en OCR](/posts/ocr-ctc-reconocer-texto-sin-segmentar-caracteres) desarrolla el mecanismo con más detalle.

Otra familia utiliza un **encoder** para procesar la entrada acústica y un **decoder** que genera tokens condicionados por esa representación y por el texto anterior. La atención permite relacionar información de la entrada y de la salida durante el cálculo. **Whisper** pertenece a esta familia encoder-decoder; sus decisiones sobre idioma, tarea, decodificación y segmentos afectan al resultado. No todos los sistemas encoder-decoder ni todos los modelos con atención se comportan igual.

CTC y encoder-decoder resuelven el alineamiento y la generación de formas distintas. Elegir entre ellos requiere evaluar latencia, datos, idiomas, recursos y calidad para la tarea concreta, no solo comparar nombres de arquitectura.

## Una frase, dos condiciones

La frase entregada al sintetizador local fue «El perro duerme junto a la puerta». La usamos como **referencia prevista de síntesis**. No hemos realizado una anotación humana ni un alineamiento fonético independiente, por lo que el ejemplo también incluye la limitación de la voz sintética utilizada.

Generamos una copia con ruido gaussiano de semilla fijada. Su relación señal-ruido nominal es `0 dB`, calculada sobre el clip completo antes de cuantizar a PCM; voz y ruido tienen la misma potencia media bajo esa definición. Aplicamos la misma ganancia a las dos versiones y guardamos audio mono a `16 kHz`.

**Voz sintética limpia:**

<audio controls controlsList="nodownload" preload="metadata" aria-label="Frase sintética limpia"><source src="/assets/visuals/audio-asr/reference-clean.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

**La misma voz con ruido sintético:**

<audio controls controlsList="nodownload" preload="metadata" aria-label="La misma frase sintética con ruido gaussiano"><source src="/assets/visuals/audio-asr/white-noise-0db.wav" type="audio/wav" />Tu navegador no admite la reproducción de audio.</audio>

![Forma de onda de la frase sintética limpia y de la misma frase mezclada con ruido](/assets/visuals/audio-asr/audio-comparison.png)

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-asr) procesa ambas señales localmente con **Xenova/whisper-tiny** y **Xenova/whisper-base**, cuantizados a `q8` en CPU. Indicamos español y la tarea de transcripción. El primer uso descarga los modelos públicos; no envía el audio a un servicio de transcripción.

## Lo que devolvieron los modelos

| Modelo | Audio limpio | Audio con ruido |
| --- | --- | --- |
| Whisper Tiny | `[Música]` | `[MÚSICA]` |
| Whisper Base | `y el peor de huele es un trabalo.` | `y de manera mejor que tú, de manera` |

Ninguna salida coincide con la frase de referencia. Tiny clasificó ambas entradas con una etiqueta de música; Base produjo dos frases distintas. La voz generada es artificial y las versiones de modelo son pequeñas: no hemos comprobado aquí cómo se comportarían con una voz humana o con otros ajustes.

El resultado no permite atribuir todos los errores al ruido. La versión limpia ya falla y solo hay un ejemplo. Para comparar condiciones haría falta un conjunto mayor, referencias revisadas y varias voces, frases y niveles de ruido, manteniendo las mismas grabaciones cuando se quiera una comparación emparejada.

## WER y CER

La **word error rate** (**WER**) compara palabras de referencia e hipótesis mediante la distancia de edición:

```text
WER = (sustituciones + eliminaciones + inserciones) / palabras de referencia
```

La **character error rate** (**CER**) aplica la misma idea a caracteres. Ambas dependen de cómo se normaliza el texto. En este laboratorio convertimos a minúsculas, quitamos puntuación y símbolos, y normalizamos espacios; conservamos las tildes. La CER cuenta también los espacios interiores. La referencia normalizada tiene `7` palabras y `33` caracteres.

| Modelo y condición | WER | CER |
| --- | ---: | ---: |
| Tiny, limpio | 7/7 = 100 % | 31/33 ≈ 93,9 % |
| Tiny, ruido | 7/7 = 100 % | 31/33 ≈ 93,9 % |
| Base, limpio | 7/7 = 100 % | 23/33 ≈ 69,7 % |
| Base, ruido | 8/7 ≈ 114,3 % | 25/33 ≈ 75,8 % |

La WER puede superar el 100 % cuando hay suficientes inserciones. Tampoco indica por sí sola la gravedad de cada error: confundir una negación o una dosis puede ser más importante que equivocarse en una palabra de relleno. La [entrega sobre WER y CER en OCR](/posts/ocr-cer-wer-exactitud-campos) explica la distancia de edición y los denominadores con otro tipo de entrada.

## Segmentos y marcas de tiempo

Para grabaciones largas es habitual dividir el audio en fragmentos o **chunks**. Esa decisión introduce un compromiso: fragmentos más cortos pueden reducir el contexto disponible; fragmentos solapados pueden repetir palabras si la unión no se gestiona bien. También hay que conservar el desplazamiento de cada fragmento para convertir sus tiempos locales en tiempos de la grabación completa.

Las marcas temporales generadas son estimaciones. En esta ejecución el audio dura aproximadamente `1,79 s`, pero algunas salidas contienen límites de `2`, `2,8` o `3 s`, superiores a la duración real. Eso puede estar relacionado con el tratamiento del padding o la decodificación; no hemos aislado su causa. Antes de utilizar esos tiempos para cortar, subtitular o alinear palabras, hay que validarlos contra la duración y comprobar su precisión con referencias apropiadas.

## Comprobar límites sin fingir que hemos alineado el texto

Los dos WAV sintéticos archivados contienen `28.583` muestras a `16.000 Hz`: su duración, calculada a partir del archivo, es `1,7864375 s`. La captura contiene un segmento por combinación de modelo y condición:

| Modelo | Condición | Intervalo devuelto | ¿El final supera el WAV? |
| --- | --- | --- | --- |
| Tiny | Limpio | `0–3 s` | Sí |
| Tiny | Ruido | `0–2 s` | Sí |
| Base | Limpio | `0–2 s` | Sí |
| Base | Ruido | `0–2,8 s` | Sí |

El ejercicio [timestamp_audit.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/audio-asr/timestamp_audit.py) lee la duración de cada WAV y clasifica cada intervalo según una regla concreta: `0 ≤ inicio < fin ≤ duración`. Los tiempos ausentes, no finitos o invertidos se marcan como inválidos; los que sobrepasan el audio, como fuera de límites. En estas cuatro salidas, el resultado es `out_of_bounds`.

```bash
PYTHONPATH=packages/audio-asr python3 packages/audio-asr/timestamp_audit.py
PYTHONPATH=packages/audio-asr python3 -m unittest discover -s packages/audio-asr -p 'test_timestamp_audit.py' -v
```

El programa no modifica la captura, no recorta el intervalo y no vuelve a ejecutar Whisper. Una aplicación podría elegir limitar un final para evitar acceder fuera del archivo, pero ese recorte **no demuestra** dónde se pronunciaron las palabras ni corrige una transcripción equivocada. Del mismo modo, un intervalo dentro de los límites puede seguir estando mal alineado. El control tampoco evalúa solapamientos, orden entre segmentos o referencias a nivel de palabra. La [documentación de Transformers.js](https://huggingface.co/docs/transformers.js/v3.8.1/en/api/pipelines) describe los timestamps como inicio y fin del fragmento; su precisión requiere una evaluación adicional.

## Reproducir y evaluar mejor

El [código de ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-asr) guarda los audios sintéticos, sus hashes, las salidas completas y las métricas. Después de preparar las dependencias con `pnpm` según su README:

```bash
node packages/audio-asr/capture.mjs tiny
node packages/audio-asr/capture.mjs base
node packages/audio-asr/evaluate.mjs
node --test packages/audio-asr/test.mjs
```

Las pruebas recalculan WER y CER a partir de las salidas archivadas y comprueban los hashes de los audios. Verificar un informe no vuelve a ejecutar el modelo; para eso están los comandos `capture`. El runtime ONNX nativo y las revisiones de los modelos deben estar disponibles, y otra versión o hardware puede alterar el resultado.

Una evaluación útil debería incluir referencias humanas revisadas, múltiples voces y entornos, condiciones limpias y ruidosas emparejadas, y métricas desglosadas por condición. También debe incluir audios sin voz para estudiar inserciones o texto inventado. Los datos usados para elegir modelo y ajustes deben mantenerse separados del test final.

## Para seguir aprendiendo

- [OpenAI Whisper: modelos y limitaciones de uso](https://github.com/openai/whisper).
- [Hugging Face: procesamiento de audio en Node.js](https://huggingface.co/docs/transformers.js/en/guides/node-audio-processing).
- [Código, audios sintéticos y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-asr).
