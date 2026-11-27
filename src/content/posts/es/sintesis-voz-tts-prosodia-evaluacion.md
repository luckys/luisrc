---
id: "P152-TTS"
title: "Síntesis de voz: del texto a la prosodia y cómo evaluar el resultado"
published: "2026-11-29T17:00:00Z"
locale: "es"
translationKey: "speech-synthesis-tts-prosody-evaluation"
slug: "sintesis-voz-tts-prosodia-evaluacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P146-PCM", "P150-ASR"]
description: "Escucha dos versiones de una frase, explora las etapas de TTS y aprende a diseñar una evaluación perceptual."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["tts", "sintesis-de-voz", "prosodia", "evaluacion"]
---

Una voz sintética puede pronunciar todas las palabras correctamente y, aun así, sonar apresurada o hacer una pausa donde no corresponde. La calidad de una síntesis no depende solo del texto reconocido: también importa cómo se articulan los sonidos y cómo se organizan en el tiempo.

Vamos a recorrer un sistema de **text-to-speech** (**TTS**) y a escuchar dos versiones de una frase generadas con distinta velocidad. La comparación es una actividad perceptual sencilla; no presentaremos como resultado de un estudio opiniones que nadie haya registrado.

## Del texto al sonido

Un flujo de síntesis puede incluir estas etapas, aunque no todos los modelos las separan explícitamente:

```text
texto → normalización → pronunciación / fonemas → representación acústica → onda
                                      ↑                         ↑
                             pausas y duración          generación de audio
```

La **normalización del texto** decide cómo leer números, abreviaturas y símbolos. Por ejemplo, `15/04` podría representar una fecha o una operación: el contexto y el idioma importan. Después, un componente de pronunciación puede convertir palabras en **fonemas**, unidades de sonido de un sistema lingüístico. No siempre existe una correspondencia directa entre cada letra y cada sonido.

La **prosodia** abarca aspectos como ritmo, pausas, duración, entonación y énfasis. Dos frases con los mismos fonemas pueden transmitir intenciones distintas si cambia la entonación. Una puntuación mal interpretada, un nombre propio desconocido o una unidad ambigua pueden producir errores antes incluso de generar la onda.

En algunas arquitecturas se predicen características acústicas intermedias, como una representación espectral, y un **vocoder** las convierte en una señal de audio. Un vocoder neuronal aprende esa conversión; otros sistemas generan audio mediante diseños o modelos diferentes. Los modelos generativos modernos pueden integrar o reemplazar algunas etapas de este esquema. Conviene distinguir la representación didáctica del diseño específico de cada sistema.

## Escucha dos velocidades

El ejercicio usa la misma frase y la misma voz española de **eSpeak NG**, un sintetizador local que no intenta imitar a ninguna persona. A la muestra A se le solicitaron `130` palabras por minuto y a B, `220`. Esos valores son parámetros solicitados al motor, no una medición de palabras efectivamente pronunciadas por minuto. Los archivos duran aproximadamente `3,47 s` y `2,11 s`, incluidas las pausas generadas.

Puedes escuchar ambas muestras y valorar naturalidad e inteligibilidad con la ficha siguiente. Empieza con el volumen bajo. Las etiquetas A y B mantienen siempre el mismo orden; la ficha permite revelar sus parámetros después de escuchar.

<iframe src="/assets/interactive/audio-tts-prosody/index.html" title="Escuchar y valorar dos muestras de síntesis de voz" loading="lazy" style="width:100%;height:1100px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la ficha de escucha en una pestaña](/assets/interactive/audio-tts-prosody/index.html).

Las selecciones permanecen en la página mientras está abierta; no se envían ni se guardan. No hemos recogido valoraciones humanas, así que no hay un resultado de preferencia ni un MOS que comunicar. Los dos ejemplos usan un mismo motor no neuronal y una sola frase: permiten explorar el efecto de una opción, no comparar toda la calidad de los sistemas TTS.

## Cómo diseñar una evaluación perceptual

Una rúbrica ayuda a separar preguntas que suelen mezclarse:

- **Inteligibilidad:** ¿se entienden las palabras sin consultar el texto?
- **Pronunciación:** ¿se leen correctamente nombres, números y símbolos?
- **Naturalidad:** ¿cómo se perciben el ritmo, las pausas y la entonación?
- **Adecuación:** ¿el estilo y la velocidad encajan con la tarea y la audiencia?
- **Artefactos:** ¿hay clics, cortes o sonidos extraños?

El **mean opinion score** o **MOS** es una media de puntuaciones de opinión obtenidas bajo una escala y un protocolo concretos. Una media sin describir participantes, materiales, escala, dispositivos y condiciones de escucha es difícil de interpretar. La [recomendación ITU-T P.800.1](https://www.itu.int/rec/T-REC-P.800.1) distingue terminología para diferentes tipos de puntuación y contexto.

Para una comparación más sólida prepararíamos varias frases representativas, varios oyentes y un orden de escucha equilibrado o aleatorizado. Conviene ocultar las condiciones durante la valoración cuando sea posible, controlar los niveles y registrar las respuestas sin vincularlas innecesariamente a la identidad de los participantes. También necesitamos describir cómo se agregan las puntuaciones y su incertidumbre. Nuestra ficha individual de orden fijo no sustituye ese protocolo.

## Duración no es latencia

Una muestra de `2,11 s` tarda ese tiempo en reproducirse a velocidad normal, pero esa cifra no dice cuánto tardó el sistema en generarla. Para una aplicación interactiva conviene medir por separado:

- **Tiempo hasta el primer audio:** desde que se solicita la síntesis hasta que llega un primer fragmento reproducible.
- **Tiempo de generación completo:** hasta recibir o producir toda la respuesta.
- **Duración del audio:** el tiempo que tarda en escucharse el resultado.
- **Real-time factor:** tiempo de procesamiento dividido entre duración del audio, indicando qué partes del sistema se incluyen.

Un sistema puede empezar a reproducir mientras continúa generando, pero el streaming introduce problemas de fragmentación, pausas, cancelación y sincronización. Este laboratorio genera archivos completos y no mide latencia ni real-time factor.

## Reproducir las muestras

El [laboratorio de ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-tts-prosody) conserva los WAV, el texto, los parámetros solicitados y la versión del motor utilizada. La función local pasa el texto al sintetizador, recoge sus muestras y escribe PCM mono. Las pruebas comprueban que ambas muestras usan el mismo texto y voz, y que la duración y el formato coinciden con sus metadatos.

```bash
python3 -m unittest discover -s packages/audio-tts-prosody -p test_samples.py -v
```

Para regenerarlas se necesita `libespeak-ng` y los datos de voz españoles instalados. El README incluye los comandos; otra versión del motor puede producir audio diferente. La ficha interactiva es un recurso de escucha, no una herramienta de recogida de datos.

## Para seguir aprendiendo

- [Microsoft: control de voz y prosodia con SSML](https://learn.microsoft.com/en-us/azure/cognitive-services/speech-service/speech-synthesis-markup-voice), con ejemplos de pausas, velocidad y tono. Las opciones admitidas dependen del motor y la voz.
- [ITU-T P.800.1: terminología MOS](https://www.itu.int/rec/T-REC-P.800.1), sobre cómo describir puntuaciones de opinión.
- [Código y muestras del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audio-tts-prosody).
