---
id: "P145-SHIFT"
title: "¿Sigue funcionando tu modelo de visión cuando cambia la imagen?"
published: "2026-11-28T21:00:00Z"
locale: "es"
translationKey: "vision-robustness-blur-brightness"
slug: "robustez-vision-desenfoque-cambios-brillo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P138", "P139", "P140"]
description: "Evalúa un modelo de segmentación sintético ante desenfoque y cambios de brillo, y descubre qué esconden las métricas agregadas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["vision-artificial", "robustez", "evaluacion", "segmentacion"]
---

Un modelo de segmentación obtiene un Dice de `0,968` en un conjunto de prueba. A la semana siguiente, una cámara desenfocada o un cambio de iluminación hacen que aparezcan muchos errores. La cifra inicial podía ser correcta para sus imágenes y, al mismo tiempo, decir muy poco sobre las condiciones nuevas.

Vamos a repetir un experimento controlado con el [modelo sintético de segmentación](/posts/segmentacion-unet-laboratorio-defectos), alterar sus imágenes de prueba y medir qué cambia. El objetivo no es simular todas las cámaras ni demostrar que el modelo funcionará en producción. Queremos aprender a formular una pregunta de robustez y a leer sus límites.

## Una métrica necesita un contexto

En segmentación, **Intersection over Union** (**IoU**) compara la intersección de la máscara predicha y la referencia con su unión. **Dice** da más peso relativo a la intersección. Si contamos píxeles positivos correctos (**TP**), falsos positivos (**FP**) y falsos negativos (**FN**), sus fórmulas globales son:

```text
IoU  = TP / (TP + FP + FN)
Dice = 2 × TP / (2 × TP + FP + FN)
```

El artículo sobre [IoU y Dice para máscaras](/posts/segmentacion-metricas-iou-dice-mascaras) desarrolla las fórmulas y las máscaras vacías. Aquí sumamos los recuentos de todas las imágenes antes de dividir. Esto da más influencia a las imágenes con más píxeles positivos que un promedio por imagen. También contamos por separado cuántas imágenes sin defecto contienen alguna falsa alarma.

En detección, una IoU entre cajas tampoco resume por sí sola todo el comportamiento de un detector: hay que considerar clases, puntuaciones, emparejamientos y objetos omitidos. La serie ya trata [precision, recall y emparejamiento](/posts/deteccion-objetos-precision-recall-emparejamiento) y [average precision y mAP](/posts/deteccion-objetos-average-precision-map). El protocolo concreto importa tanto como el nombre de la cifra.

## Qué pregunta responde este experimento

Partimos de una red pequeña entrenada desde cero para localizar rectángulos brillantes sobre fondos sintéticos de `32 × 32` píxeles. El generador produce 128 imágenes de entrenamiento y 48 de test con semillas diferentes; 36 imágenes del test contienen un defecto y 12 están vacías. El código también comprueba que no haya imágenes exactamente iguales entre ambos grupos. Esa comprobación detecta duplicados exactos, pero no demuestra independencia en todos los sentidos ni sustituye una separación por paciente, cámara, pieza u otro grupo relevante en datos reales.

Volvemos a entrenar el modelo con la configuración anterior y comprobamos que sus recuentos globales en imágenes sin alterar coincidan con el informe guardado. Después conservamos el modelo y el umbral de probabilidad `0,5`, y aplicamos cada cambio a las **mismas 48 imágenes de test**. Las máscaras de referencia no se alteran.

```text
entrenamiento sintético → modelo fijo
                              │
test original ────────────────┼→ predicciones → métricas
       ├→ desenfoque ─────────┤
       └→ cambio de brillo ───┘
```

Esta comparación emparejada permite observar cómo responden las mismas imágenes a cada condición. Las condiciones no son muestras independientes y no debemos sumar sus 48 imágenes como si fueran nuevos casos reales. Tampoco utilizamos el test para elegir un nuevo umbral: aquí medimos la sensibilidad de una configuración ya fijada.

## Desenfoque: una degradación gradual

Aplicamos un **Gaussian blur** con un kernel fijo de `13 × 13`, padding reflejado y distintos valores de `sigma`, en píxeles. `sigma = 0` es la imagen original. En las condiciones positivas se aplica el filtro a la imagen, no a la máscara.

![Dos curvas con IoU y Dice globales para diferentes niveles de desenfoque y cambios de brillo en un conjunto sintético](/assets/visuals/visual-robustness/degradation.png)

| Desenfoque σ | Dice global | IoU global | TP / FP / FN |
| ---: | ---: | ---: | --- |
| 0 | 0,968 | 0,937 | 1108 / 70 / 4 |
| 0,5 | 0,959 | 0,922 | 1108 / 90 / 4 |
| 1 | 0,927 | 0,864 | 1109 / 171 / 3 |
| 1,5 | 0,899 | 0,816 | 1094 / 229 / 18 |
| 2 | 0,872 | 0,773 | 1037 / 230 / 75 |

En esta muestra el desenfoque aumenta los falsos positivos en los bordes y, en los niveles más altos, también los falsos negativos. Los recuentos permiten ver el tipo de error que una única cifra no explica. Con estas condiciones no hubo falsas alarmas en las 12 imágenes vacías, pero una muestra tan pequeña no demuestra que esa tasa sea cero en otras imágenes.

El valor de `sigma` describe aquí una transformación matemática sobre imágenes de 32 píxeles de lado. No equivale automáticamente a un nivel universal de desenfoque de una cámara real. El tamaño del kernel, el tratamiento de bordes y la resolución también importan.

## Cero falsas alarmas no significa incertidumbre cero

En la condición original observamos `0` imágenes vacías con falsos positivos de un total de `12`. La tasa observada es `0/12`, pero esa fracción no determina por sí sola cuál sería la tasa en imágenes futuras.

Para entender el tamaño de la muestra, supongamos **solo como modelo estadístico** que cada imagen vacía es un ensayo independiente con la misma probabilidad `p` de generar alguna falsa alarma y que el tamaño de la muestra y la condición se fijaron de antemano. La probabilidad de observar cero falsas alarmas en `n` imágenes sería `(1 − p)ⁿ`. Si buscamos el límite superior unilateral exacto al 95 %, igualamos esa probabilidad a `0,05`:

```text
(1 − p_superior)ⁿ = 0,05
p_superior = 1 − 0,05^(1/n)

n = 12 → p_superior ≈ 0,2209  (22,09 %)
```

Bajo esas hipótesis, el límite ilustra que doce observaciones sin eventos son compatibles con una incertidumbre considerable. No significa que la tasa verdadera tenga una probabilidad del 95 % de estar por debajo de `22,09 %`; la cobertura del procedimiento se refiere a lo que ocurriría al repetir el muestreo bajo el modelo. Si tuviésemos **300** observaciones independientes sin eventos, el mismo cálculo daría aproximadamente `0,99 %`; son datos hipotéticos, no una prueba realizada.

El script [zero_alarm_bound.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/visual-robustness/zero_alarm_bound.py) lee el recuento de la condición original y calcula este caso particular de cero eventos. Las pruebas verifican la ecuación y rechazan muestras vacías o niveles inválidos:

```bash
PYTHONPATH=packages/visual-robustness python3 packages/visual-robustness/zero_alarm_bound.py
PYTHONPATH=packages/visual-robustness python3 -m unittest discover -s packages/visual-robustness -p 'test_zero_alarm_bound.py' -v
```

El cálculo no demuestra que esas hipótesis se cumplan en el experimento ni estima la tasa de una fábrica: las imágenes son sintéticas y las perturbaciones reutilizan las mismas muestras. Tampoco es un intervalo simultáneo para todas las condiciones que hemos examinado. En una evaluación real habría que justificar el muestreo, la independencia o agrupación y el protocolo antes de interpretar el límite. El [manual estadístico del NIST](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm) explica los intervalos binomiales exactos y por qué las aproximaciones normales pueden ser inadecuadas con pocos eventos.

## El brillo puede producir errores en sentidos opuestos

En una segunda prueba sumamos una cantidad fija a todos los píxeles y limitamos el resultado al intervalo `[0, 1]`. Esta operación sencilla no reproduce todos los cambios de iluminación: una sombra localizada, un reflejo o una modificación de exposición pueden afectar de otra manera.

| Cambio de brillo | Dice global | TP / FP / FN | Imágenes vacías con algún FP |
| ---: | ---: | --- | ---: |
| −0,30 | 0,293 | 191 / 0 / 921 | 0 de 12 |
| −0,15 | 0,711 | 616 / 4 / 496 | 0 de 12 |
| 0 | 0,968 | 1108 / 70 / 4 | 0 de 12 |
| +0,15 | 0,314 | 1112 / 4849 / 0 | 12 de 12 |
| +0,30 | 0,048 | 1112 / 43785 / 0 | 12 de 12 |

Al oscurecer, el modelo deja de detectar muchos píxeles del defecto. Al aclarar, detecta todos los píxeles positivos de este test, pero también marca mucho fondo como defecto. Decir únicamente que el **recall** de píxeles es alto en el último caso ocultaría el número de falsas alarmas; una métrica aislada no describe el coste operativo completo.

Tampoco podemos atribuir el resultado a una sola causa interna de la red sin hacer más pruebas. Sí sabemos que los ejemplos de entrenamiento siguen un generador muy limitado y que estas modificaciones cambian su distribución de entrada.

## Reproducir la curva

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-robustness) guarda las semillas, los hashes de los conjuntos, las condiciones y los recuentos. El runtime de CPU está fijado por digest. Desde la raíz del repositorio de ejemplos:

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" -v "$PWD/packages:/work" \
  -w /work/visual-robustness --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  robustness.py > /tmp/visual-robustness.json
```

El contenedor necesita estar disponible previamente. El archivo resultante se escribe en `/tmp` para no sobrescribir el informe archivado sin revisarlo. Las pruebas del laboratorio cubren la identidad, el recorte de brillo y parámetros inválidos; el experimento comprueba además que la condición sin cambios reproduce los recuentos globales del modelo anterior.

## Cómo ampliar esta evaluación

Para una aplicación real, primero habría que reunir imágenes representativas de cámaras, entornos, defectos y ausencia de defectos, con anotaciones revisadas. La división debe impedir que capturas relacionadas de una misma pieza o sesión aparezcan en entrenamiento y test. Después conviene evaluar condiciones relevantes de forma separada, registrar tanto los fallos por píxel como las falsas alarmas por imagen y revisar ejemplos concretos.

Si usamos esos resultados para cambiar el modelo o ajustar el umbral, necesitamos otro conjunto reservado para estimar su comportamiento final. También pueden ser útiles intervalos de incertidumbre calculados respetando la unidad de agrupación: miles de píxeles de una misma imagen no equivalen a miles de imágenes independientes.

En la siguiente entrega abordaremos otras preguntas que estas curvas no responden: si las puntuaciones se pueden interpretar como probabilidades y qué puede revelar, o no, un mapa de explicabilidad.

## Para seguir aprendiendo

- [Benchmarking Neural Network Robustness to Common Corruptions and Perturbations](https://arxiv.org/abs/1903.12261), sobre evaluación bajo perturbaciones comunes.
- [Torchvision: Gaussian blur](https://docs.pytorch.org/vision/stable/generated/torchvision.transforms.functional.gaussian_blur.html), para revisar los parámetros de la operación utilizada.
- [Informe y código del experimento](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-robustness).
