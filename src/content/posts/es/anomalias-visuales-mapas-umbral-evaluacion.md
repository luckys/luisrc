---
id: "P141-INTRO"
title: "Anomalías visuales: de una puntuación a un mapa y un umbral"
published: "2026-11-28T10:00:00Z"
locale: "es"
translationKey: "visual-anomaly-maps-threshold-evaluation"
slug: "anomalias-visuales-mapas-umbral-evaluacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P138-IMBALANCE", "P140-METRICS"]
description: "Construye un mapa de diferencias y entiende cómo los umbrales, las falsas alarmas y los defectos desconocidos afectan a la evaluación."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "anomaly-detection", "evaluation", "image-processing"]
---

Una fábrica puede reunir miles de fotografías de piezas correctas y muy pocas de cada tipo de defecto. Entrenar un clasificador con ejemplos de todas las averías posibles resulta difícil cuando algunas todavía no se han observado.

La **detección de anomalías visuales** intenta señalar imágenes o regiones que se apartan de lo aprendido como normal. Es una herramienta para investigar casos inesperados, no una garantía de descubrir cualquier defecto: una variación de iluminación también puede parecer extraña y un defecto desconocido puede parecer normal al modelo.

## Detectar una imagen y localizar una región son tareas distintas

Un sistema puede producir una **puntuación por imagen** para decidir si necesita revisión. También puede producir un **mapa de anomalía**, con un valor para cada posición o región, para indicar dónde buscar.

```text
imagen → modelo o comparación → mapa de anomalía ── umbral por píxel → región señalada
                                      │
                                      └── agregación → puntuación de imagen → decisión
```

La agregación puede ser el máximo, la media o una regla más elaborada. El máximo responde a la zona con mayor puntuación y puede ser sensible a un píxel ruidoso; una media puede diluir un defecto pequeño. La elección debe comprobarse con datos representativos y no convierte el valor automáticamente en una probabilidad calibrada.

## Reconstrucción: comparar entrada y salida

Un **autoencoder** tiene un encoder que transforma la entrada en una representación y un decoder que intenta reconstruirla. En una estrategia de anomalías, se puede entrenar con imágenes normales y usar el error de reconstrucción como señal: una diferencia grande en una zona podría indicar que la entrada no se parece a lo que el modelo reconstruye bien.

La hipótesis tiene límites. Un autoencoder puede reconstruir también una anomalía y generar un error pequeño; a la inversa, puede reconstruir mal una textura normal o un reflejo y generar una falsa alarma. El error depende de la arquitectura, los datos, la resolución y la forma de medirlo. El trabajo sobre [autoencoders por patches](https://arxiv.org/abs/2308.00429) estudia, entre otros problemas, la reconstrucción de imágenes anómalas por modelos entrenados con datos normales.

## Un mapa de diferencias calculado a mano

Para separar la idea del entrenamiento, supongamos que ya tenemos una imagen gris y una reconstrucción, con valores entre `0` y `1`:

```text
Entrada                Reconstrucción        Diferencia absoluta
0,1  0,5               0,1  0,2              0,0  0,3
0,2  0,8               0,1  0,8              0,1  0,0
```

Cada valor del mapa es `|entrada − reconstrucción|` en la misma posición. Si elegimos el máximo como puntuación de imagen, el resultado es aproximadamente `0,3`. Con un umbral de píxel de `0,1` y la regla «estrictamente mayor», la máscara resultante señala solo la posición con diferencia `0,3`.

Este cálculo no prueba que el píxel sea un defecto ni que la reconstrucción provenga de un autoencoder. Es un ejemplo de cómo se transforma una señal de diferencias en una salida que se puede revisar.

<iframe src="/assets/visuals/anomaly-demo/anomaly-demo.html" title="Explorar un mapa de diferencias y su umbral" loading="lazy" width="100%" height="1150" style="border:0;border-radius:12px"></iframe>

[Abre el visor del mapa](/assets/visuals/anomaly-demo/anomaly-demo.html) para variar el umbral por píxel. La máscara cambia, pero la puntuación de imagen —el máximo del mapa— permanece igual. La tabla muestra los cuatro valores sin depender del color; los datos son sintéticos y no proceden de una red entrenada.

## Laboratorio: mapa, puntuación y máscara

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) implementa la diferencia absoluta para dos cuadrículas del mismo tamaño:

```javascript
function validateGrid(grid) {
  return Array.isArray(grid) && grid.length > 0 && Array.isArray(grid[0]) && grid[0].length > 0
    && grid.every(row => Array.isArray(row) && row.length === grid[0].length
      && row.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
}

export function residualMap(input, reconstruction) {
  if (!validateGrid(input) || !validateGrid(reconstruction) || input.length !== reconstruction.length
      || input[0].length !== reconstruction[0].length) throw new TypeError('invalid image shapes or values');
  let score = 0;
  const map = input.map((row,y) => row.map((pixel,x) => {
    const residual = Math.abs(pixel - reconstruction[y][x]);
    score = Math.max(score, residual);
    return residual;
  }));
  return {map, score};
}

export function thresholdMap(map, threshold) {
  if (!validateGrid(map) || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new TypeError('invalid map or threshold');
  }
  return map.map(row => row.map(value => value > threshold ? 1 : 0));
}
```

Podemos reproducir el ejemplo:

```javascript
const input = [[0.1, 0.5], [0.2, 0.8]];
const reconstructed = [[0.1, 0.2], [0.1, 0.8]];
const {map, score} = residualMap(input, reconstructed);
console.log(score);                   // aproximadamente 0.3
console.log(thresholdMap(map, 0.1));   // [[0,1],[0,0]]
```

Las pruebas cubren la comparación estricta con el umbral, tamaños incompatibles y valores inválidos:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

Este código no entrena una red, no selecciona un umbral y no implementa una evaluación de anomalías sobre un dataset. Solo calcula una señal cuando ya se le proporcionan entrada y reconstrucción.

## Comparar características en vez de píxeles

Otra familia de métodos extrae **features** con una red preentrenada y compara las representaciones de regiones nuevas con las de ejemplos normales. Una región alejada de las características normales almacenadas puede recibir una puntuación alta.

La distancia depende del modelo de features, de qué capas se usan, del preprocesado y de cómo se construye la referencia. Puede captar diferencias que un error de píxeles no refleja bien, pero también puede ignorar defectos relevantes o reaccionar ante cambios normales. [PatchCore](https://arxiv.org/abs/2106.08265) es un ejemplo de método basado en características para detección de anomalías; no es equivalente al mapa de residuales de este laboratorio.

Comparar reconstrucción y features exige usar la misma partición de test, documentar sus datos de entrenamiento y medir tanto calidad como coste de inferencia. No podemos declarar un método ganador a partir de la explicación de su mecanismo.

## Elegir un umbral sin usar el test como mando

Una puntuación continua necesita una regla para decidir cuándo avisar. Si disponemos de validación representativa, podemos estudiar cuántas falsas alarmas por imagen o por turno admite el proceso y qué defectos conocidos se detectan. Cuando solo hay ejemplos normales para ajustar el umbral, podemos estimar su comportamiento en esos datos, pero no medir el recall de defectos desconocidos sin ejemplos de evaluación.

El umbral por imagen y el umbral por píxel no tienen por qué ser iguales: operan sobre cantidades distintas. Una vez elegidos en validation, se fijan antes de evaluar en test. Si cambiamos el umbral tras examinar repetidamente el test, ese conjunto deja de cumplir la misma función de comprobación independiente.

Para evaluar el orden de las puntuaciones pueden utilizarse curvas como **AUROC** o precision-recall, indicando si se calculan por imagen o por píxel. Para una máscara a un umbral fijo, IoU o Dice pueden complementar el análisis; la [entrega sobre métricas de máscaras](/posts/segmentacion-metricas-iou-dice-mascaras) explica sus límites, especialmente con regiones vacías.

## Qué puede aportar MVTec AD

[MVTec AD](https://www.mvtec.com/research-teaching/datasets/mvtec-ad) es un benchmark de inspección que ofrece imágenes de entrenamiento sin defectos, imágenes de test normales y anómalas, y anotaciones de anomalías. Sirve para comparar métodos con un protocolo documentado, pero su puntuación no demuestra por sí sola que un sistema funcionará en otra fábrica, cámara o producto.

Según su página oficial, el dataset se distribuye bajo **CC BY-NC-SA 4.0**, con atribución, uso no comercial y condiciones de compartir igual. La página solicita completar un formulario de descarga. Antes de usarlo o redistribuir resultados y materiales, revisa la licencia y las condiciones vigentes para tu caso.

Este artículo no ha ejecutado una comparación sobre MVTec AD. El siguiente laboratorio de la serie deberá fijar categorías, versiones, separación, preprocesado y métricas antes de comparar un método de reconstrucción con otro basado en features, y conservar por separado cualquier evaluación final.
