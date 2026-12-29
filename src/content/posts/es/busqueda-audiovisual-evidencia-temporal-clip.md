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

## De un vídeo a segmentos consultables

Para buscar en una colección, no basta con guardar un vector por vídeo si queremos localizar un instante. Una posibilidad es dividir cada vídeo en **segmentos**, guardar la representación visual o textual de cada uno y conservar una referencia al archivo y a sus tiempos. La granularidad importa: segmentos largos mantienen más contexto, pero pueden atribuir una imagen o una frase a un intervalo demasiado amplio; segmentos cortos localizan mejor, aunque multiplican los registros y pueden partir una frase.

```text
vídeo ──→ segmentos ──→ fotogramas ──→ representación visual ─┐
  └────→ audio ──→ texto y tiempos ──→ representación textual ─┼→ buscar candidatos
                 │                                            │
                 └──────── identificador y tiempos ────────────┘
                                      ↓
                           comprobar coincidencia temporal
```

Por ejemplo, un registro podría guardar el identificador del vídeo, el intervalo `[2, 4)` y una referencia al fotograma analizado. Otro podría guardar la frase reconocida, su intervalo y la versión del modelo que la produjo. Los intervalos **incluyen el inicio y excluyen el final**: `[2, 4)` y `[4, 6)` se tocan, pero no se solapan. Esta convención evita contar dos veces un punto en el límite.

Para encontrar una coincidencia, primero podemos recuperar candidatos visuales y de texto; después comprobamos que pertenezcan al mismo vídeo y que sus intervalos se solapen. Si el producto permite que la frase y el objeto aparezcan con una separación de, por ejemplo, un segundo, hay que definir esa tolerancia de forma explícita: ya no estaríamos exigiendo coincidencia estricta.

El laboratorio de este artículo es más pequeño: conserva cuatro escenas en un archivo JSON, evalúa un fotograma por escena y recorre esos datos para aplicar la consulta fija. **No implementa un índice vectorial ni busca en una colección de vídeos**. El diseño anterior describe una posible ampliación, no una funcionalidad medida en el experimento.

## Tiempos locales y tiempos del vídeo

Imagina que un reconocedor procesa un fragmento que empieza en el segundo `2` del vídeo y devuelve una palabra entre `0,4` y `1,1 s` relativos al comienzo de ese fragmento. Si ambas medidas usan la misma escala temporal y no hay más desplazamientos, en el vídeo la palabra empieza en `2,4 s` y termina en `3,1 s`: sumamos `2` a cada extremo.

No se puede asumir siempre esa relación sin comprobarla. Una pista puede empezar con un desplazamiento, contener silencios añadidos o haberse procesado en fragmentos solapados. Si se remuestrea, se recorta o se convierte entre unidades, el sistema debe conservar la transformación necesaria para volver a la línea temporal del recurso que se va a reproducir. De lo contrario, una coincidencia correcta en los datos puede abrir el vídeo en el lugar equivocado.

En el ejemplo, las posiciones de los clips de voz y de las escenas se conocen por construcción. El inicio negativo de la pista de audio observado por `ffprobe` es una razón adicional para distinguir esos tiempos de los que ve el reproductor. No hemos medido precisión de alineación palabra por palabra.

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

Supongamos, solo para ilustrar estas métricas, que una consulta tiene dos intervalos relevantes conocidos en toda la colección y el buscador devuelve tres resultados en este orden: relevante, no relevante, relevante. En los dos primeros puestos hay un acierto: **precision@2 = 1/2** y **recall@2 = 1/2**. La primera cifra usa como denominador los dos resultados examinados; la segunda, los dos intervalos relevantes de referencia. Para calcular el recall necesitamos saber cuántos resultados relevantes existen según la anotación, incluidos los que el buscador no ha recuperado. Este ejemplo es independiente de las cuatro escenas del laboratorio y no representa una medición de CLIP.

La ventana temporal cambia el significado de «coincidir». Una frase puede abarcar un cambio de plano o una detección puede durar menos que el intervalo de voz. El ejemplo usa una única imagen por escena y una coincidencia temporal positiva; en un vídeo real podría perder un objeto que aparece entre fotogramas muestreados o atribuirlo a toda una escena aunque solo aparezca un instante.

### Acertar la escena no garantiza acertar el intervalo

Para examinar los límites podemos comparar el intervalo predicho con el de referencia mediante **IoU temporal**: duración de la intersección dividida entre duración de la unión. También podemos calcular qué proporción de la predicción cae dentro de la referencia y qué proporción de la referencia queda cubierta. Son medidas temporales, no las mismas precision y recall por escena de la sección anterior.

```text
referencia:       0,400 ├───────────────┤ 1,16525 s
desplazado:             0,800 ├───────────────┤ 1,56525 s
                              └───────┘
                            intersección
```

En el resultado archivado, el intervalo devuelto coincide exactamente con `[0,400; 1,16525)` segundos y su IoU temporal es `1`. Esto ocurre **por construcción**: la regla utiliza los tiempos conocidos del clip de voz también empleados como referencia. No es una medición independiente de ASR ni de precisión palabra a palabra.

Para explorar la sensibilidad, desplazamos artificialmente ambos extremos `0,4 s`: el intervalo pasa a `[0,800; 1,56525)` segundos. Sigue perteneciendo a la misma escena, de modo que la evaluación por escena aún contaría un acierto. Sin embargo, la intersección es `0,36525 s`, la unión `1,16525 s` y el IoU temporal resulta aproximadamente `0,313`. La cobertura y la precisión temporales son ambas aproximadamente `0,477` porque los dos intervalos tienen la misma duración. En un criterio hipotético que exigiera IoU de al menos `0,5`, este intervalo desplazado no se aceptaría.

```bash
node packages/audiovisual-search/audit-temporal.mjs
node --test packages/audiovisual-search/temporal-metrics.test.mjs
```

El ejercicio trabaja con microsegundos enteros y usa intervalos semiabiertos; dos intervalos que solo se tocan tienen intersección cero. Es una comparación de **un par de intervalos**, no una evaluación de ranking, mAP o de un detector real. En búsquedas con múltiples resultados se necesitan además reglas de correspondencia entre predicciones y referencias para no contar varias veces el mismo acierto. [ActivityNet](https://activity-net.org/challenges/2020/tasks/anet_localization.html), por ejemplo, usa umbrales de IoU temporal dentro de un protocolo más amplio de evaluación de localización.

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
