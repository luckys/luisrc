---
id: "P142-CTC"
title: "CTC en OCR: reconocer una secuencia sin marcar cada carácter"
published: "2026-11-28T12:00:00Z"
locale: "es"
translationKey: "ocr-ctc-recognize-text-without-character-alignment"
slug: "ocr-ctc-reconocer-texto-sin-segmentar-caracteres"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["INGEST-OCR", "DL-CNN-ARCHITECTURES"]
description: "Sigue las alineaciones, el símbolo blank y la suma de probabilidades de CTC con un ejemplo pequeño y ejecutable."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["ocr", "ctc", "deep-learning", "computer-vision"]
---

Una línea escaneada contiene la palabra «casa», pero la anotación solo nos dice cuál es el texto. No indica en qué columnas empieza o termina cada letra. Pedir a una persona que marque cada carácter de miles de líneas sería costoso, especialmente cuando las letras se tocan o están deformadas.

**Connectionist Temporal Classification**, o **CTC**, ofrece una forma de entrenar modelos de secuencias sin proporcionar esa alineación detallada. El texto correcto sigue siendo necesario; lo que no necesitamos anotar es la correspondencia exacta entre cada parte de la entrada y cada carácter.

En el [artículo sobre OCR](/posts/ocr-documentos-escaneados-confidence-cer) ejecutamos un motor sobre un documento y medimos sus errores. Ahora nos centraremos en un mecanismo que pueden utilizar algunos reconocedores de texto. No todos los motores de OCR utilizan la misma arquitectura ni esta pérdida.

## De una imagen a una secuencia

Un reconocedor puede transformar la imagen de una línea en una secuencia de representaciones. Para cada posición temporal `t`, la red produce puntuaciones para los símbolos del alfabeto y un símbolo especial llamado **blank**. Aunque hablemos de «tiempo», en una imagen esas posiciones pueden corresponder a pasos derivados de sus características espaciales, no a segundos.

```text
imagen de línea → extractor de características → T posiciones
                                                    │
                                                    ↓
                         probabilidades por posición: letras + blank
                                                    │
                                  CTC durante entrenamiento / decodificación
                                                    ↓
                                             secuencia de texto
```

Una letra ancha puede ocupar varias posiciones y una zona sin letra puede asociarse a blank. CTC considera distintas formas de alinear la misma secuencia de salida con esas posiciones.

## Primero unir repeticiones, después quitar blanks

Usaremos `_` para representar blank. Una **ruta** es una elección de símbolo en cada posición. Para convertirla en texto aplicamos dos pasos en este orden:

1. Unir símbolos iguales consecutivos.
2. Eliminar los blanks restantes.

```text
ruta                 tras unir repeticiones     tras quitar blanks
_  c  c  a  _        _  c  a  _                ca
c  _  a  a  _        c  _  a  _                ca
a  a  _  a           a  _  a                   aa
a  a  a              a                         a
```

La última comparación explica por qué el orden importa. Si elimináramos blank antes de unir repeticiones, `a _ a` se convertiría en `a a` y perderíamos una de las letras. Blank permite separar dos apariciones consecutivas del mismo símbolo en el texto final.

Blank no es necesariamente un espacio ni un carácter imprimible; es un símbolo especial del modelo. El espacio, si forma parte del vocabulario del reconocedor, necesita su propia representación.

## Una palabra puede tener varias rutas

Supongamos tres posiciones y un alfabeto mínimo: `a` y `_`. En cada posición la red asigna probabilidad `0,5` a cada símbolo. Hay `2³ = 8` rutas, todas con probabilidad `0,125` bajo el modelo CTC:

| Ruta | Texto tras colapsar |
| --- | --- |
| `_ _ _` | vacío |
| `a _ _` | `a` |
| `_ a _` | `a` |
| `_ _ a` | `a` |
| `a a _` | `a` |
| `_ a a` | `a` |
| `a a a` | `a` |
| `a _ a` | `aa` |

Seis rutas producen `a`, así que su probabilidad total es `6 × 0,125 = 0,75`. Solo una ruta produce `aa` y otra produce la salida vacía, cada una con probabilidad `0,125`.

Durante el entrenamiento, CTC suma las probabilidades de las rutas que corresponden al texto objetivo y utiliza el logaritmo negativo de esa suma como pérdida. En este ejemplo, para el objetivo `a`, sería `−ln(0,75) ≈ 0,288`. Las probabilidades por posición proceden de la red; el producto de una ruta corresponde a la factorización usada por CTC, condicionada a la entrada.

Enumerar todas las rutas no es práctico para secuencias largas: su número crece exponencialmente. Las implementaciones utilizan programación dinámica y suelen trabajar con log-probabilidades para manejar el cálculo de forma más eficiente y estable. El [artículo original de CTC](https://www.cs.utoronto.ca/~graves/icml_2006.pdf) describe el método; la [documentación de `CTCLoss` de PyTorch](https://docs.pytorch.org/docs/stable/generated/torch.nn.CTCLoss.html) detalla sus entradas y longitudes.

## Laboratorio: enumerar un caso pequeño

El [laboratorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ocr-ctc) incluye una implementación que enumera rutas solo para casos pequeños. Primero colapsa una ruta:

```javascript
export function collapse(path, blank = '_') {
  if (!Array.isArray(path) || typeof blank !== 'string' || !blank
      || path.some(token => typeof token !== 'string' || !token)) throw new TypeError('invalid path');
  const result = [];
  let previous = null;
  for (const token of path) {
    if (token !== previous && token !== blank) result.push(token);
    previous = token;
  }
  return result;
}
```

Después podemos sumar las rutas del ejemplo. La función `targetProbability` valida que las distribuciones compartan alfabeto y sumen uno, y limita el número de rutas para evitar usar esta enumeración como si fuera un algoritmo de producción:

```javascript
const frames = Array.from({length: 3}, () => ({_: 0.5, a: 0.5}));
console.log(targetProbability(frames, ['a']));       // 0.75
console.log(targetProbability(frames, ['a', 'a']));  // 0.125
console.log(targetProbability(frames, []));          // 0.125
```

Las pruebas comprueban repeticiones, blank, la suma de rutas y entradas inválidas:

```bash
node --test packages/ocr-ctc/tests/*.test.mjs
```

El laboratorio no entrena una red ni reconoce imágenes. Su propósito es hacer visible el cálculo en un caso lo bastante pequeño como para comprobarlo a mano.

## Entrenar y decodificar son decisiones distintas

CTC define cómo evaluar la probabilidad del texto de referencia durante el entrenamiento. En inferencia no conocemos esa referencia y necesitamos una estrategia para obtener una hipótesis de texto.

Una opción sencilla, **greedy decoding**, elige el símbolo más probable en cada posición y después colapsa la ruta. Es rápida, pero la ruta individual más probable no tiene por qué producir el texto con mayor probabilidad total: varias rutas distintas pueden colapsar a la misma secuencia y su suma puede superar a otra. Un **beam search** mantiene varias hipótesis parciales y puede aproximar una búsqueda más amplia, con un coste mayor y decisiones adicionales.

Algunos sistemas combinan la salida visual con un vocabulario o un modelo de lenguaje. Eso puede corregir secuencias improbables, pero también puede sustituir un identificador raro que estaba escrito correctamente. Para campos como importes, códigos o nombres, conviene evaluar ese comportamiento y conservar evidencia de la imagen original.

## Qué no resuelve CTC por sí solo

CTC no localiza automáticamente una tabla, no determina el orden de lectura de varias columnas y no garantiza que un modelo reconozca una fuente o idioma desconocidos. También exige longitudes compatibles: dos letras iguales consecutivas necesitan posiciones suficientes para separarlas mediante blank.

Para valorar el sistema completo hay que medir el texto reconocido y su estructura. El [laboratorio de OCR de la serie](/posts/ocr-documentos-escaneados-confidence-cer) calcula CER sobre una referencia y conserva coordenadas; una evaluación por campo puede detectar errores relevantes que un promedio de caracteres oculte. En la siguiente entrega profundizaremos en CER, WER y errores que cambian el significado de un campo.
