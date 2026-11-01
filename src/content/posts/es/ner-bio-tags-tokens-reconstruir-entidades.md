---
id: "NER-BIO"
title: "BIO tags: convertir palabras etiquetadas en entidades completas"
published: "2026-10-28T09:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-bio"
slug: "ner-bio-tags-tokens-reconstruir-entidades"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P107"]
description: "Cómo representar límites con B/I/O y rechazar secuencias incoherentes. Ejemplos con Unicode, límites y pruebas reproducibles."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

Etiquetar «Ana Eva» como `B-PER I-PER` produce una sola persona llamada «Ana Eva». Etiquetarlo como `B-PER B-PER` produce dos menciones. Las palabras son las mismas; el límite lo determina la secuencia de etiquetas.

**BIO tags** permiten expresar esos límites al asignar una etiqueta a cada token. Vamos a convertir los [spans anotados en el artículo anterior](/posts/ner-anotar-entidades-spans-offsets-unicode) y después a reconstruirlos, comprobando qué ocurre cuando la secuencia no tiene sentido.

## B, I y O expresan el papel del token dentro de la mención

**B**, de *Begin*, inicia una entidad. **I**, de *Inside*, continúa la que ya estaba abierta. **O**, de *Outside*, indica que el token queda fuera de las entidades de nuestro esquema. El tipo se añade a B e I: usamos `B-PER`, `I-PER`, `B-ORG` e `I-ORG`, además de `O`.

En «Ana Torres trabaja en Nube Clara.», la secuencia es:

<div role="region" aria-label="Tokens y etiquetas BIO" tabindex="0" style="max-width:100%;overflow-x:auto">

| Token | Etiqueta | Interpretación |
| --- | --- | --- |
| Ana | B-PER | Empieza una persona |
| Torres | I-PER | Continúa esa persona |
| trabaja | O | Fuera de una entidad |
| en | O | Fuera de una entidad |
| Nube | B-ORG | Empieza una organización |
| Clara | I-ORG | Continúa esa organización |
| . | O | Puntuación exterior |

</div>

Usamos la variante en la que **cada entidad comienza con B**, conocida como **IOB2**. No asumimos que cualquier corpus llamado IOB o BIO siga exactamente las mismas convenciones. Antes de importar datos conviene leer su formato y convertirlo explícitamente.

La etiqueta O no significa «palabra sin significado» ni «información segura». Solo indica que ese token no pertenece a una mención PER/ORG anotada. Un número de cuenta podría quedar como O y seguir siendo sensible. Un detector de dos tipos de entidades no constituye por sí mismo un sistema de anonimización.

## El tokenizer determina cuántas etiquetas necesitamos

El corpus conserva offsets sobre el texto original. Para entrenar un **token classifier** necesitamos proyectarlos sobre la tokenización elegida. Cada posición de entrada tendrá una de las cinco clases.

En nuestro tokenizer, «Taller del Río» ocupa tres tokens: `B-ORG I-ORG I-ORG`. La partícula «del» queda dentro porque pertenece al nombre anotado. No la eliminamos por parecer una palabra poco informativa.

Si cambiamos el tokenizer, también puede cambiar la secuencia. Separar una abreviatura o un apellido con guion produce posiciones nuevas. Por eso los datos de entrenamiento no son solo una lista de etiquetas: incluyen la versión del texto y la convención que permite alinearlas.

<img src="/assets/visuals/entity-recognition/NER-BIO.svg" alt="Conversión de spans a BIO: cada token toma O, B del tipo o I del tipo. Un decodificador estricto reconstruye los intervalos y rechaza una I sin entidad compatible abierta." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Convertir spans válidos a BIO evita inventar límites

Esta función vive en `packages/entity-recognition/spans.mjs`. Recibe un documento con spans ya anotados, valida el contrato y devuelve una etiqueta por token.

```javascript
export function toBio(record) {
  const tokens = validateRecord(record);
  return tokens.map(token => {
    const span = record.spans.find(s => token.start >= s.start && token.end <= s.end);
    if (!span) return 'O';
    return (token.start === span.start ? 'B-' : 'I-') + span.label;
  });
}
```

La comparación incluye el token completo: su inicio no puede quedar antes del span y su final no puede salir de él. Si no hay span que lo contenga, devuelve O. Si el token empieza justo donde empieza la mención, devuelve B; el resto recibe I del mismo tipo.

`validateRecord` garantiza que los extremos del span coinciden con límites de token. Esa condición permite representar todos los spans admitidos. También prohíbe solapamientos: de lo contrario, `find` elegiría una entidad arbitrariamente y perdería la otra.

Para 32 frases priorizamos una implementación fácil de inspeccionar. Buscar un span para cada token tiene coste O(T × E), con T tokens y E entidades. Si procesáramos documentos grandes, podríamos recorrer ambas listas ordenadas con dos cursores. La optimización tendría que conservar las mismas comprobaciones y resultados.

## Reconstruir entidades requiere recordar qué está abierto

El decodificador `fromBio` recorre tokens y etiquetas de izquierda a derecha. Una B crea un span nuevo. Una I prolonga el span activo hasta el final del token. Una O cierra la entidad, sin incluir esa palabra ni los espacios que vienen después.

El inicio viene del primer token y el final del último. Así recuperamos también los espacios internos al recortar el texto original. No concatenamos los tokens con espacios inventados: esa estrategia alteraría dobles espacios o la puntuación de un nombre.

Con `B-PER B-PER` abrimos dos entidades distintas. No hace falta una O entre ellas. Con `B-PER I-PER` mantenemos una sola. La diferencia importa en listas, firmas y textos donde aparecen menciones contiguas.

## Una I sin comienzo necesita una política explícita

La secuencia `O I-PER` no es válida bajo nuestro contrato estricto: no hay una persona abierta que continuar. `B-PER I-ORG` tampoco lo es, porque cambia de tipo sin comenzar una entidad nueva.

Algunas herramientas reparan estas secuencias tratando una I ilegal como B. Puede ser una decisión práctica, pero modifica la salida. Si la aplicamos sin registrarla, será difícil saber si el modelo aprendió límites correctos o si el postprocesado los está reparando.

Aquí rechazamos la secuencia y mostramos un error. Cuando entrenemos el clasificador necesitaremos declarar cómo obtenemos una secuencia válida: las predicciones independientes por token pueden contener transiciones ilegales. Un decodificador con restricciones puede elegir etiquetas compatibles; eso no convierte automáticamente sus menciones en correctas.

## Las subwords añaden otra capa de alineación

Una palabra de nuestro corpus puede dividirse en varias **subwords** al usar el tokenizer de un Transformer. No podemos copiar la lista de labels de palabra y asumir que sigue alineada con la entrada del modelo.

Una estrategia consiste en supervisar solo la primera subword de cada palabra e ignorar las demás y los tokens especiales en la loss. La guía de [token classification de Hugging Face](https://huggingface.co/docs/transformers/tasks/token_classification) muestra ese procedimiento con `word_ids()` y el valor de ignorado `-100`.

Otra política podría supervisar también continuaciones, adaptando B a I donde corresponda. Esa elección cambia cuántas posiciones contribuyen a la loss: una palabra dividida en muchas piezas podría pesar más. Hay que documentar entrenamiento e inferencia juntos, sin mezclar ambos criterios.

Este laboratorio todavía no usa un tokenizer de Transformer ni ejecuta ese entrenamiento. Trabajamos con palabras y símbolos para observar los límites sin añadir otra capa de alineación. Puedes continuar con [la alineación de subwords](/posts/ner-transformers-subwords-alinear-etiquetas) cuando llegues a ese paso de la serie.

## Un round trip prueba la conversión, no la calidad NER

Las pruebas convierten cada documento del corpus a BIO y lo reconstruyen. Exigen igualdad de inicio, final y tipo con los spans originales. También prueban dos personas adyacentes, documentos negativos, Unicode y transiciones ilegales.

Que ese **round trip** pase significa que la representación conserva la anotación. No demuestra que las etiquetas sean correctas en términos lingüísticos ni que un modelo pueda predecirlas. Una anotación equivocada también puede reconstruirse sin pérdidas.

Tampoco utilizaremos solo el porcentaje de tokens acertados para evaluar el detector. Si casi todo el texto es O, un programa que siempre devuelva O puede tener una accuracy aparentemente buena y no extraer ninguna entidad. La evaluación posterior comparará menciones completas y conservará los errores de límites.

## Garantías y límites

Representamos entidades planas, contiguas, sin solapamientos y alineadas con nuestro tokenizer. BIO no contiene el texto original ni sus espacios: necesitamos guardar los tokens con offsets y el documento del que proceden. No cubrimos entidades anidadas con una única etiqueta por posición.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Probar secuencias BIO válidas e inválidas y reconstruir spans" width="100%" height="820" loading="lazy"></iframe>

## Ejercicio: introduce una transición ilegal

Selecciona N01 y cambia la primera O por I-PER. El visor debe rechazarla porque no hay una persona abierta. Después restaura las etiquetas y sustituye I-PER dentro del nombre por B-PER: la secuencia será válida, pero habrá dividido una persona en dos.

Esa segunda modificación es el caso importante: una salida puede cumplir el formato y seguir equivocada. Guarda ambos resultados para distinguir validación estructural y evaluación de entidades completas. Después continúa con [el baseline de reglas](/posts/ner-reglas-gazetteer-diccionario-limites).

## Código completo y pruebas

El [laboratorio entity-recognition](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/entity-recognition) contiene el [corpus anotado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/corpus.json), el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/protocol.json), la [implementación](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/spans.mjs) y las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/tests/spans.test.mjs).

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/entity-recognition test
pnpm --filter @luisrc-examples/entity-recognition verify
```

La auditoría registra hashes del texto, el contrato y la implementación. Verifica anotaciones; no contiene métricas de un modelo entrenado.

## Referencias

- [spaCy: Doc y alineación de char_span](https://spacy.io/api/doc#char_span).
- [MDN: String, UTF-16 y puntos de código](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String).
- [Hugging Face: token classification y alineación de subwords](https://huggingface.co/docs/transformers/tasks/token_classification).
