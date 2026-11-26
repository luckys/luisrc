---
id: "P140-TYPES"
title: "Segmentación semántica, por instancia y panóptica: qué identifica cada máscara"
published: "2026-11-28T07:00:00Z"
locale: "es"
translationKey: "semantic-instance-panoptic-segmentation"
slug: "segmentacion-semantica-instancias-panoptica"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P135-PIXELS", "P137-ANNOTATIONS", "P139-LAB"]
description: "Compara tres formas de asignar etiquetas a píxeles y observa qué información se pierde al unir instancias de una misma clase."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["computer-vision", "segmentation", "masks", "deep-learning"]
---

Una cámara ve dos piezas juntas sobre una mesa. Un sistema puede colorear todos los píxeles de las piezas y acertar en la categoría, pero seguir sin decirnos si hay una pieza o dos. La diferencia depende de qué representa la máscara.

La **segmentación** asigna información a regiones de una imagen, normalmente a nivel de píxel. Las variantes semántica, por instancia y panóptica responden a preguntas relacionadas, pero producen información distinta. Vamos a compararlas con una cuadrícula pequeña antes de entrenar ningún modelo.

## La misma escena, preguntas diferentes

Supongamos que queremos analizar dos piezas del mismo tipo sobre una superficie:

| Tarea | Pregunta principal | Resultado habitual |
| --- | --- | --- |
| **Semántica** | ¿Qué clase corresponde a cada píxel? | Un mapa de categorías, por ejemplo pieza o superficie. |
| **Por instancia** | ¿Qué píxeles pertenecen a cada objeto individual? | Una máscara y una clase por objeto detectado. |
| **Panóptica** | ¿Qué categoría ocupa cada región y qué objetos individuales hay? | Segmentos que combinan clases de objetos y regiones de fondo en una representación coherente. |

Una **bounding box** rodea una región rectangular; una máscara puede seguir su contorno. La máscara suele exigir anotaciones más detalladas, pero puede ser necesaria si queremos medir superficie, separar objetos irregulares o revisar defectos de forma.

## La segmentación semántica identifica clases

Imagina esta cuadrícula de `4 × 3`. Los números representan píxeles, no puntuaciones:

```text
Mapa semántico
1 1 1 1
1 1 1 1
2 2 2 0

1 = pieza       2 = superficie       0 = sin etiqueta válida
```

El mapa indica dónde hay píxeles de la clase `pieza`, pero no identifica cada pieza. Si dos objetos se tocan, ambos pueden formar una única región continua de la misma clase. Incluso si están separados, contar componentes conectadas puede fallar cuando una pieza aparece fragmentada por una oclusión o cuando dos piezas se unen visualmente.

El valor especial `0` es una convención de este ejemplo para píxeles sin etiqueta válida (*void*). No debe confundirse automáticamente con una clase de fondo: un píxel ignorado y un píxel etiquetado como superficie tienen significados distintos. Cada dataset define sus propios identificadores y reglas.

## Las instancias distinguen objetos de una misma clase

Ahora damos un identificador distinto a cada pieza:

```text
Mapa de segmentos
1 1 2 2
1 1 2 2
3 3 3 0

segmento 1 → pieza A      segmento 2 → pieza B
segmento 3 → superficie   0 → sin etiqueta válida
```

Los segmentos `1` y `2` comparten la clase `pieza`, pero identifican objetos diferentes. Una representación de segmentación por instancia suele mantener una máscara por objeto y su categoría. Si solo guardamos el mapa semántico anterior, esa identidad ya no está presente en los valores: no podemos reconstruir de forma inequívoca qué píxeles pertenecían a cada instancia.

Las representaciones concretas varían. Un sistema de instancias puede producir máscaras candidatas que se solapen; después puede ser necesario decidir cuáles conservar y cómo resolver conflictos. No debemos suponer que todos los modelos devuelven directamente un único mapa sin solapamientos.

## Panoptic combina objetos y regiones

La **segmentación panóptica** reúne clases de objetos contables, llamadas a menudo *things*, con clases de regiones o materiales, llamadas *stuff*. En una salida panóptica coherente, cada píxel válido pertenece a un segmento; los segmentos de objetos de una misma clase conservan su identidad individual.

En nuestra cuadrícula, las dos piezas son *things* y la superficie es *stuff*. El mapa de segmentos más sus metadatos contiene tanto la categoría como la identidad necesaria para distinguir las piezas. El [artículo original sobre panoptic segmentation](https://arxiv.org/abs/1801.00868) desarrolla esta formulación y propone métricas para evaluarla.

Esta representación es una forma didáctica de mostrar la idea, no el formato de archivo completo de COCO. Los datasets pueden codificar IDs y metadatos de otras maneras, y definir reglas específicas para regiones ignoradas, grupos u objetos muy pequeños.

## Laboratorio: convertir segmentos a clases

El [laboratorio de datasets visuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/visual-datasets) convierte un mapa de segmentos como el anterior a un mapa semántico. Cada segmento tiene un ID, una clase y una marca que indica si es un objeto contable:

```javascript
const grid = [
  [1, 1, 2, 2],
  [1, 1, 2, 2],
  [3, 3, 3, 0],
];
const segments = [
  {id: 1, classId: 1, isThing: true},
  {id: 2, classId: 1, isThing: true},
  {id: 3, classId: 2, isThing: false},
];
console.log(semanticFromSegments(grid, segments));
// [[1,1,1,1], [1,1,1,1], [2,2,2,0]]
```

La función comprueba que los segmentos tengan IDs únicos, que los valores de la cuadrícula sean conocidos y que el mapa sea rectangular:

```javascript
export function semanticFromSegments(grid, segments) {
  if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0
      || grid.some(row => !Array.isArray(row) || row.length !== grid[0].length)
      || !Array.isArray(segments)) throw new TypeError('invalid grid or segments');
  const categories = new Map();
  for (const segment of segments) {
    if (!segment || !Number.isSafeInteger(segment.id) || segment.id <= 0 || categories.has(segment.id)
        || !Number.isSafeInteger(segment.classId) || segment.classId <= 0
        || typeof segment.isThing !== 'boolean') throw new TypeError('invalid segment');
    categories.set(segment.id, segment.classId);
  }
  return grid.map(row => row.map(id => {
    if (!Number.isSafeInteger(id) || id < 0 || (id !== 0 && !categories.has(id))) throw new TypeError('unknown segment ID');
    return id === 0 ? 0 : categories.get(id);
  }));
}
```

La conversión conserva los píxeles ignorados y no modifica el mapa original. `isThing` se valida como metadato, pero no cambia la conversión: en la salida semántica solo queda la clase. El código no entrena un modelo ni comprueba que un segmento coincida con un objeto real.

Las pruebas incluyen IDs desconocidos, duplicados y filas de distinta longitud:

```bash
node --test packages/visual-datasets/tests/*.test.mjs
```

## Qué representación necesitamos

Si solo queremos medir qué superficie de una imagen corresponde a una categoría, la segmentación semántica puede ser suficiente. Si necesitamos contar piezas o asociar una máscara a cada objeto, hace falta conservar instancias. Si además necesitamos representar de forma conjunta objetos individuales y regiones como la superficie, una salida panóptica puede resultar adecuada.

La elección afecta al coste de anotación, al modelo y a la evaluación. Una máscara puede acertar gran parte de la superficie y aun así fallar en bordes finos o unir dos objetos. Por eso no basta con ver una imagen coloreada: necesitamos métricas y ejemplos de error alineados con la tarea.

En la siguiente entrega calcularemos **IoU y Dice** para comparar máscaras binarias y veremos qué ocurre cuando el objeto ocupa muy pocos píxeles o cuando una máscara está vacía.
