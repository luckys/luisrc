---
id: "P140-METRICS"
title: "IoU y Dice para segmentación: compara máscaras píxel a píxel"
published: "2026-11-28T08:00:00Z"
locale: "es"
translationKey: "segmentation-mask-iou-dice-metrics"
slug: "segmentacion-metricas-iou-dice-mascaras"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P140-TYPES", "P137-IOU", "P138-IMBALANCE"]
description: "Calcula IoU y Dice con una cuadrícula binaria y entiende el impacto de las máscaras vacías y la agregación."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "segmentation", "metrics", "dice"]
---

Una máscara predicha puede parecer correcta a simple vista y, sin embargo, dejar fuera una parte del defecto que queremos medir. También puede acertar casi todos los píxeles de fondo mientras no detecta ninguno del objeto pequeño.

**Intersection over Union** (IoU) y **Dice** comparan el solapamiento entre una máscara predicha y una referencia. Vamos a calcular ambas a mano, ver qué ocurre cuando no hay objeto y distinguir una puntuación por imagen de un promedio sobre todo un dataset.

En la [introducción a segmentación](/posts/segmentacion-semantica-instancias-panoptica) vimos que una máscara puede representar clases o instancias. Aquí trabajaremos con una sola clase y máscaras binarias de la misma imagen.

## Contar píxeles positivos y errores

En las cuadrículas siguientes, `1` indica un píxel del objeto y `0` indica fondo:

```text
Referencia       Predicción       Comparación
1 1 0            1 0 0            TP FN TN
1 0 0            1 1 0            TP FP TN
0 0 0            0 0 0            TN TN TN
```

La predicción acierta en dos píxeles del objeto (**TP**), añade uno que es fondo en la referencia (**FP**) y omite otro que pertenece al objeto (**FN**). Los otros cinco píxeles son fondo en ambas máscaras (**TN**).

IoU y Dice para el objeto utilizan TP, FP y FN. El fondo correcto no aparece en sus fórmulas. Esto ayuda a que miles de píxeles de fondo no oculten por sí solos que el objeto se ha perdido, aunque no convierte estas métricas en una evaluación completa de todos los errores posibles.

## IoU: intersección entre unión

La intersección contiene los píxeles positivos en ambas máscaras; la unión, los positivos en cualquiera de las dos:

```text
IoU = intersección / unión = TP / (TP + FP + FN)
    = 2 / (2 + 1 + 1) = 0,5
```

Es la misma idea que usamos para [comparar bounding boxes](/posts/datasets-visuales-intersection-over-union-iou), pero aquí contamos píxeles de las máscaras en vez de calcular el área de intersección de dos rectángulos. La caja y la máscara pueden dar resultados distintos: dos objetos con cajas parecidas pueden tener siluetas muy diferentes.

## Dice: dos veces la intersección

El coeficiente **Dice** compara el doble de la intersección con el total de positivos sumados en ambas máscaras:

```text
Dice = 2 × intersección / (positivos_referencia + positivos_predicción)
     = 2 × TP / (2 × TP + FP + FN)
     = 4 / 6 ≈ 0,667
```

La referencia tiene tres píxeles positivos y la predicción también. Para este mismo par de máscaras, Dice es mayor que IoU. Cuando la unión no es vacía, se relacionan así:

```text
Dice = 2 × IoU / (1 + IoU)
IoU  = Dice / (2 − Dice)
```

Por eso `Dice = 0,667` e `IoU = 0,5` no se contradicen. Son escalas distintas para el mismo solapamiento binario; no se deben comparar sus valores numéricos como si fueran idénticos. La [documentación de TorchMetrics](https://lightning.ai/docs/torchmetrics/stable/segmentation/dice) describe Dice y opciones de agregación.

<iframe src="/assets/visuals/mask-demo/mask-demo.html" title="Editar máscaras y comparar IoU y Dice" loading="lazy" width="100%" height="1500" style="border:0;border-radius:12px"></iframe>

[Abre el visor de máscaras](/assets/visuals/mask-demo/mask-demo.html) para cambiar cualquier píxel de la referencia o la predicción. Los recuentos, IoU y Dice se recalculan con la misma función del laboratorio. También puedes dejar ambas máscaras vacías para comprobar que las dos métricas aparecen como indefinidas bajo esta convención.

## Laboratorio: contar antes de dividir

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) incluye esta implementación para dos arrays rectangulares de ceros y unos:

```javascript
export function maskMetrics(truth, prediction) {
  if (!Array.isArray(truth) || !truth.length || !Array.isArray(truth[0]) || !truth[0].length
      || !Array.isArray(prediction) || prediction.length !== truth.length) throw new TypeError('invalid masks');
  const width = truth[0].length;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (let y = 0; y < truth.length; y++) {
    if (!Array.isArray(truth[y]) || !Array.isArray(prediction[y])
        || truth[y].length !== width || prediction[y].length !== width) throw new TypeError('mask shapes differ');
    for (let x = 0; x < width; x++) {
      const t = truth[y][x], p = prediction[y][x];
      if ((t !== 0 && t !== 1) || (p !== 0 && p !== 1)) throw new TypeError('expected binary masks');
      if (t && p) tp++; else if (p) fp++; else if (t) fn++; else tn++;
    }
  }
  const union = tp + fp + fn, totalPositive = 2 * tp + fp + fn;
  return {tp, fp, fn, tn, iou: union ? tp / union : null,
    dice: totalPositive ? 2 * tp / totalPositive : null};
}
```

Para reproducir la cuadrícula:

```javascript
const truth = [[1,1,0], [1,0,0], [0,0,0]];
const prediction = [[1,0,0], [1,1,0], [0,0,0]];
console.log(maskMetrics(truth, prediction));
// {tp: 2, fp: 1, fn: 1, tn: 5, iou: 0.5, dice: 0.6666...}
```

Las pruebas cubren coincidencia, ausencia de solapamiento, máscaras vacías y tamaños o valores inválidos:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

La función no acepta un valor para píxeles ignorados. En un dataset que tenga regiones *void*, hay que excluirlas de ambos recuentos con una regla explícita antes de calcular las métricas. Tampoco transforma puntuaciones continuas en máscaras: para ello primero hay que fijar el umbral de decisión.

## ¿Qué pasa si ambas máscaras están vacías?

Si referencia y predicción no tienen ningún píxel positivo, tanto la unión de IoU como el denominador de Dice son cero. Matemáticamente, las fórmulas anteriores no definen un resultado para ese par.

El laboratorio devuelve `null`. Otros protocolos pueden asignar `1` por coincidir en que no hay objeto, o excluir ese caso del promedio de solapamiento. Si solo la referencia está vacía y la predicción contiene píxeles positivos, IoU y Dice son `0`: hay una falsa alarma de superficie. Si la referencia contiene objeto y la predicción está vacía, también son `0`: se ha omitido todo el objeto.

Ninguna convención para dos máscaras vacías debe ocultarse. En un dataset con muchas imágenes sin defectos, asignar `1` a todas las parejas vacías puede elevar un promedio aunque el modelo falle en imágenes que sí tienen defectos. Excluirlas sin informar tampoco muestra cuántas falsas alarmas genera el modelo. Conviene publicar el número de casos vacíos y medir por separado la detección de presencia cuando importe.

## Promediar por imagen o acumular píxeles

Hay dos formas comunes de agregar resultados, y no responden exactamente a la misma pregunta:

- **Por imagen:** calcular Dice o IoU para cada imagen válida y después promediar. Cada imagen incluida tiene el mismo peso en esa media.
- **Global:** sumar TP, FP y FN sobre el conjunto y calcular la razón una vez. Las imágenes con más píxeles positivos y errores contribuyen más a los recuentos.

También hay que indicar si se calcula por clase, cómo se promedian las clases y si se incluye el fondo. La misma biblioteca puede ofrecer varias opciones; [TorchMetrics](https://lightning.ai/docs/torchmetrics/stable/segmentation/dice) distingue agregación por muestra y global.

### Un objeto grande puede dominar el resultado global

Construyamos dos imágenes ficticias del mismo tamaño. En la primera, la referencia tiene diez píxeles positivos y la predicción encuentra nueve. En la segunda, la referencia tiene un solo píxel positivo y el modelo lo omite. No hay falsos positivos:

| Imagen | TP | FP | FN | IoU | Dice |
| --- | ---: | ---: | ---: | ---: | ---: |
| Objeto grande | 9 | 0 | 1 | `9/10 = 0,9` | `18/19 ≈ 0,947` |
| Objeto pequeño | 0 | 0 | 1 | `0` | `0` |

La media por imagen de IoU es `(0,9 + 0) / 2 = 0,45`. Si primero acumulamos los píxeles de ambas imágenes, tenemos `TP = 9`, `FP = 0`, `FN = 2`, así que el IoU global es `9/11 ≈ 0,818`. Con Dice sucede lo mismo: la media por imagen es aproximadamente `0,474`, mientras que el Dice global es `18/20 = 0,9`.

```text
Por imagen:   cada resultado pesa lo mismo ──► IoU medio 0,450
Global:       sumar primero TP, FP y FN  ─────► IoU global 0,818
```

Ninguna de las dos cifras es una errata: responden a agregaciones distintas. La global da más peso a la superficie y a los errores que aportan más píxeles; la media por imagen da el mismo peso a cada imagen incluida. En este ejemplo conviene informar también que se ha perdido **todo** el objeto pequeño.

El ejercicio [mask-aggregation.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/visual-datasets/mask-aggregation.mjs) utiliza `maskMetrics` para calcular ambos resultados. Las pruebas incluyen además una pareja de máscaras vacías: se cuenta como excluida del promedio por imagen, siguiendo la convención `null` de este laboratorio. Si todas las parejas están vacías, las métricas globales y las medias quedan indefinidas.

```bash
node packages/visual-datasets/mask-aggregation.mjs
node --test packages/visual-datasets/tests/mask-aggregation.test.mjs
```

La relación `Dice = 2 × IoU / (1 + IoU)` vale para cada par de máscaras y también para los recuentos globales, pero **no** permite convertir directamente la media de IoU por imagen en la media de Dice: la transformación es no lineal. Aquí transformar `0,45` daría aproximadamente `0,621`, no la media Dice observada de `0,474`. El ejemplo es binario y sintético; no mide una red ni contempla regiones ignoradas o múltiples clases.

Para objetos pequeños, un error de pocos píxeles puede representar una gran parte del objeto. Si una referencia tiene cuatro píxeles y se omite uno, el resultado cambia mucho más proporcionalmente que al omitir uno de mil. Además de los promedios, revisa resultados por tamaño, casos difíciles y ejemplos visuales de bordes u objetos omitidos.

IoU y Dice describen solapamiento, pero no dicen por sí solos cuánto se desplaza un borde ni cuál es el coste de una zona omitida. En la siguiente entrega estudiaremos cómo un modelo encoder-decoder como **U-Net** produce una máscara y por qué conservar información espacial importa para los detalles finos.
