---
id: "P156-MULTIMODAL"
title: "Búsqueda audiovisual: encontrar una imagen y una frase en el mismo instante"
published: "2026-11-29T21:00:00Z"
locale: "es"
translationKey: "audiovisual-search-temporal-evidence-clip"
slug: "busqueda-audiovisual-evidencia-temporal-clip"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P111", "P113", "P139", "P150-ASR", "P154-VIDEO"]
description: "Combina una clasificación visual CLIP con una frase temporizada en un vídeo sintético y revisa la evidencia recuperada."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["multimodal", "video", "clip", "busqueda"]
---

Una búsqueda pide «cuando aparece una pelota roja y se dice pelota roja». Encontrar la expresión en una transcripción no basta si el objeto aparece en otra parte del vídeo. Del mismo modo, una imagen compatible no demuestra que la frase se haya pronunciado en ese momento.

Construiremos un vídeo sintético donde esas dos evidencias coinciden solo en una de cuatro escenas. Utilizaremos **CLIP** para comparar dos descripciones visuales y combinaremos su resultado con una frase y unos tiempos conocidos por construcción. Así podremos inspeccionar el intervalo recuperado sin confundir una transcripción simulada con un resultado de ASR.

## Representaciones compartidas de imagen y texto

Un **embedding** es una representación numérica que permite comparar elementos mediante una medida de similitud. Modelos como CLIP entrenan un codificador de imágenes y otro de texto para que parejas de imagen y descripción relacionadas tengan representaciones compatibles. Durante el entrenamiento contrastivo se favorecen las parejas correspondientes frente a otras del lote; los detalles concretos dependen del método y los datos.

En búsqueda, podemos comparar el embedding de una consulta con embeddings de fotogramas y ordenar candidatos. La similitud entre vectores no es una demostración de que un objeto exista ni una probabilidad calibrada. La forma de redactar las alternativas, la distribución de imágenes y el modelo afectan al resultado. El [artículo original de CLIP](https://proceedings.mlr.press/v139/radford21a.html) describe el entrenamiento con pares de imagen y texto.

## Cómo se construye el vídeo

La secuencia visual sintética dura `8 s` y tiene cuatro escenas de dos segundos. En el WebM generado, `ffprobe` informa una duración de contenedor de `8,008 s` y un inicio de pista de audio de `−0,007 s`; son detalles que conviene tener en cuenta al sincronizar. Cada una muestra un dibujo geométrico y reproduce una frase con una voz generada localmente por eSpeak NG:

| Escena | Tiempo | Imagen | Frase insertada |
| --- | --- | --- | --- |
| 0 | 0–2 s | Círculo rojo | «pelota roja» |
| 1 | 2–4 s | Cuadrado azul | «pelota roja» |
| 2 | 4–6 s | Círculo rojo | «cuadrado azul» |
| 3 | 6–8 s | Cuadrado azul | «cuadrado azul» |

El círculo es un dibujo que representa el objeto de nuestra consulta, no una fotografía de una pelota. Las frases y sus posiciones se conocen porque el propio generador coloca los clips de audio. **No hemos ejecutado ASR ni alineación forzada**: el intervalo de cada frase es el del clip insertado e incluye cualquier silencio que contenga.

## Buscar y revisar el resultado

La consulta fija exige que gane la etiqueta visual `a red circle` frente a `a blue square` y que la frase insertada sea exactamente «pelota roja». En el vídeo de ejemplo solo la escena `0` cumple ambas condiciones. La ficha permite ir al intervalo recuperado:

<iframe src="/assets/interactive/audiovisual-search/index.html" title="Búsqueda audiovisual en cuatro escenas sintéticas" loading="lazy" style="width:100%;height:690px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el vídeo y el resultado en una pestaña](/assets/interactive/audiovisual-search/index.html).

El botón usa un resultado calculado previamente: el navegador no ejecuta CLIP ni reconocimiento de voz. La reproducción intenta empezar en `0,40 s` y detenerse al llegar al final del intervalo del clip de voz, aproximadamente `1,17 s`. La precisión del salto y de la pausa depende del reproductor y sus eventos. Puedes reproducir el vídeo completo para comprobar que la frase también aparece en la escena `1`, mientras que el círculo reaparece en la escena `2`.

## Clasificación visual y fusión temporal

Tomamos un fotograma representativo por escena y ejecutamos **Xenova/clip-vit-base-patch32**, en formato ONNX cuantizado `q8`, con las alternativas en inglés `a red circle` y `a blue square`. El modelo seleccionó la alternativa correspondiente en los cuatro dibujos. Para los círculos, la puntuación relativa de `a red circle` fue aproximadamente `0,993`; para los cuadrados, la de `a blue square` fue aproximadamente `0,999`.

Esos valores proceden de un **softmax sobre esas dos alternativas concretas**. No significan que exista un 99,3 % de probabilidad de que el dibujo sea un círculo rojo en cualquier situación. Cambiar las etiquetas candidatas o añadir otras modifica la comparación. Tampoco hemos probado fotografías, objetos parcialmente ocultos ni un vocabulario abierto.

Después combinamos esa elección visual con la frase conocida y calculamos el solapamiento entre el intervalo de la escena y el del clip de voz:

```text
inicio de coincidencia = máximo(inicio de escena, inicio de voz)
fin de coincidencia    = mínimo(fin de escena, fin de voz)
```

Solo aceptamos el resultado si `fin > inicio`, la etiqueta visual ganadora coincide y el texto normalizado es igual a la frase consultada. Esa regla es una **fusión tardía** sencilla: cada fuente produce primero su evidencia y luego aplicamos las condiciones. Un sistema diferente podría combinar vectores o puntuaciones de otras maneras, pero necesitaría definir sus escalas y validar cómo afecta cada modalidad.

## Qué mide este resultado

La referencia construida tiene una escena relevante y el sistema devuelve esa escena. Para esta consulta y estas cuatro escenas, tanto la precision como el recall por escena son `1/1`. Es una comprobación funcional del flujo, **no una estimación general de calidad de búsqueda** ni una evaluación de ranking con una colección suficiente.

En una colección real convendría definir relevancia por vídeo o por intervalo y medir, según la tarea, **precision@k**, **recall@k** o métricas de ordenación. Una lista con el resultado correcto en el primer puesto y otra que lo esconde en el puesto cien pueden tener el mismo conjunto de aciertos, pero una experiencia distinta. También hay que evaluar ausencias: puede no existir ningún instante que cumpla ambas condiciones.

La ventana temporal cambia el significado de «coincidir». Una frase puede abarcar un cambio de plano o una detección puede durar menos que el intervalo de voz. El ejemplo usa una única imagen por escena y una coincidencia temporal positiva; en un vídeo real podría perder un objeto que aparece entre fotogramas muestreados o atribuirlo a toda una escena aunque solo aparezca un instante.

## Reproducir la búsqueda

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audiovisual-search) genera el vídeo, guarda sus frases y ejecuta CLIP localmente. La primera ejecución de CLIP necesita descargar la revisión fijada del modelo. El audio sintético ya está incluido y no se envía a un servicio externo.

```bash
pnpm install --filter @luisrc-examples/audiovisual-search --frozen-lockfile --ignore-scripts
python3 packages/audiovisual-search/make_fixture.py
node packages/audiovisual-search/capture.mjs
node packages/audiovisual-search/evaluate.mjs
node --test packages/audiovisual-search/test.mjs
```

El README describe las dependencias: FFmpeg, Pillow, NumPy y un runtime ONNX funcional. Omitir scripts de instalación de dependencias no instala por sí solo un runtime nativo que falte; hay que configurarlo según la política del entorno. Los tests comprueban que la regla exige ambas condiciones y solapamiento positivo. El informe guarda las puntuaciones de los fotogramas y el resultado de la consulta.

En un sistema de producción habría que obtener y revisar transcripciones y marcas temporales, definir la resolución de muestreo visual, conservar las bases de tiempo y evaluar el conjunto con consultas y vídeos representativos. Un resultado recuperado debería mostrar el fragmento y sus evidencias, para que quien lo use pueda comprobar si imagen, frase y tiempo corresponden realmente.

## Para seguir aprendiendo

- [CLIP: Learning Transferable Visual Models From Natural Language Supervision](https://proceedings.mlr.press/v139/radford21a.html).
- [FFmpeg: búsqueda y marcas temporales](https://ffmpeg.org/ffmpeg.html), para consultar las diferencias entre buscar y decodificar un instante.
- [Código, vídeo sintético y resultados](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/audiovisual-search).
