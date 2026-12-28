---
id: "P107"
title: "NER: decidir dónde empieza y termina una entidad"
published: "2026-10-28T08:00:00Z"
locale: "es"
translationKey: "entity-recognition-p107"
slug: "ner-anotar-entidades-spans-offsets-unicode"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P092", "P093", "P106", "P104"]
description: "Cómo definir menciones PER/ORG y conservar offsets sobre el texto original. Ejemplos con Unicode, límites y pruebas reproducibles."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

Una herramienta resalta «María del» y deja fuera «Mar». Ha reconocido parte del nombre, pero el resultado sigue siendo incorrecto: quien revise el documento verá una entidad incompleta. Si después usamos ese fragmento para enlazar registros o anonimizar información, el error se propagará.

**Named Entity Recognition**, o **NER**, consiste en localizar menciones y asignarles un tipo. Antes de entrenar un modelo necesitamos una decisión que ningún optimizador puede tomar por nosotros: qué fragmentos cuentan como entidades en este problema y dónde están sus límites.

## Una mención es un fragmento de texto, no una identidad resuelta

En «Ana Torres trabaja en Nube Clara» queremos dos menciones: **Ana Torres**, de tipo **PER**, y **Nube Clara**, de tipo **ORG**. PER representa personas; ORG, organizaciones. No etiquetamos toda la frase ni devolvemos solo una lista de nombres sin posiciones.

Dos apariciones de «Ana Torres» pueden referirse a la misma persona o a personas distintas. Localizarlas no resuelve esa duda. Relacionar una mención con una ficha concreta pertenece a **entity linking**; agrupar referencias como «Ana» y «ella» requiere decisiones de correferencia. Este laboratorio se limita a extraer menciones.

Tampoco basta con comprobar mayúsculas. «Python» aparece con mayúscula y aquí es un lenguaje, fuera de nuestro esquema. «Alba» puede ser el nombre de una empresa o de una persona. Por eso guardamos la frase completa y una política de anotación, no un catálogo universal de palabras que siempre sean entidades.

## El esquema de anotación fija qué aprenderá el detector

Nuestro corpus contiene 32 frases originales y ficticias en español. Anotamos solo nombres de personas y organizaciones, con entidades **planas**, **contiguas** y sin solapamientos. Si una futura aplicación necesita organizaciones dentro de otras entidades o menciones discontinuas, este esquema no podrá representarlas sin cambios.

Incluimos partículas internas: «María del Mar» es una sola persona y «Taller del Río» una sola organización. Excluimos títulos como «doctora» y palabras genéricas como «empresa» cuando no forman parte del nombre. En «La empresa Alba invitó a la doctora Eva Cano», las menciones son «Alba» y «Eva Cano».

La política es una elección para esta tarea. Otro corpus podría incluir títulos o tipos adicionales. Mezclar ambos criterios produciría ejemplos contradictorios: el entrenamiento recibiría instrucciones diferentes para casos equivalentes. Esa inconsistencia no se arregla aumentando las épocas.

<img src="/assets/visuals/entity-recognition/P107.svg" alt="Contrato de anotación: texto original, política PER y ORG, spans por puntos de código y validación antes de convertir a BIO. Los offsets pertenecen a una versión del texto." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Los spans necesitan texto y un sistema de coordenadas

Un **span** guarda un inicio, un final exclusivo y una etiqueta. En `Ana trabaja`, Ana ocupa el intervalo **[0, 3)**: incluye las posiciones cero, uno y dos. Excluir el extremo final permite calcular la longitud como `end - start` y concatenar fragmentos sin contar dos veces el mismo carácter.

Guardamos también el texto de la mención. Es redundante, pero permite comprobar que las posiciones siguen apuntando a lo que anotamos. Si editamos la frase sin actualizar sus spans, el validador debe avisar antes de entrenar.

```json
{"text":"😀 Ana","spans":[{"start":2,"end":5,"label":"PER","text":"Ana"}]}
```

Los offsets de este formato cuentan **Unicode code points**. El emoji ocupa un punto de código; el espacio, otro. Por tanto, Ana comienza en dos. Esta convención debe compartirse entre quien anota, quien entrena y quien muestra el resultado.

En **JavaScript**, `slice` utiliza unidades **UTF-16**. Sobre esa frase, `text.slice(2, 5)` devuelve `" An"`, mientras que `Array.from(text).slice(2, 5).join('')` devuelve `"Ana"`. El emoji ocupa dos unidades UTF-16. La documentación de [String en MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String) explica esa diferencia.

Un punto de código tampoco equivale siempre a un símbolo visible. Un emoji compuesto puede contener varios; una vocal con una marca combinante puede verse como una letra y ocupar dos. Por eso evitamos llamar «caracteres visibles» a nuestra unidad. Para seleccionar texto en una interfaz hay que convertir sus coordenadas explícitamente.

## Tokenizar sin perder las posiciones del original

En el laboratorio, `packages/entity-recognition/spans.mjs` crea tokens con texto e intervalos. Agrupa letras, marcas Unicode y números; trata cada símbolo restante que no sea whitespace como otro token. Es un tokenizer didáctico, sin reglas lingüísticas específicas para abreviaturas o guiones.

```javascript
export function tokensOf(text) {
  if (typeof text !== 'string' || !text.isWellFormed()) throw Error('Texto Unicode inválido');
  const points = Array.from(text);
  // Map UTF-16 regex indexes back to the canonical code-point coordinate system.
  const offsets = new Map();
  let units = 0;
  for (let i = 0; i < points.length; i++) { offsets.set(units, i); units += points[i].length; }
  offsets.set(units, points.length);
  return Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+|[^\s]/gu), m => ({
    text: m[0], start: offsets.get(m.index), end: offsets.get(m.index + m[0].length),
  }));
}
```

La expresión regular devuelve índices UTF-16. El mapa `offsets` los convierte a puntos de código. Conservar ese paso evita que el primer emoji desplace todas las entidades posteriores.

No convertimos a minúsculas ni quitamos tildes antes de guardar posiciones. En la [serie de búsqueda](/posts/normalizacion-texto-unicode-tildes-nfc-busqueda), normalizar nos permitía definir coincidencias; aquí modificar el texto puede alterar las coordenadas. Un modelo puede usar features normalizadas, pero la evidencia debe seguir apuntando al original.

### Normalizar después de anotar puede mover el final del span

Considera `😀 Jose\u0301 trabaja`: la última letra del nombre está representada por `e` seguida de una marca combinante. En puntos de código, el nombre ocupa `[2, 7)`. Si aplicamos NFC al texto completo, se convierte en `😀 José trabaja` y el nombre pasa a ocupar `[2, 6)`.

Reutilizar `[2, 7)` sobre la cadena normalizada selecciona `"José "`, incluido el espacio. Aunque ambas grafías del nombre sean canónicamente equivalentes, sus posiciones no son intercambiables. La [documentación de normalización de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize) describe estas representaciones.

El [ejemplo ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/normalization-offsets.mjs) valida el span original, muestra el corte obsoleto y valida el span corregido para este caso. Podemos conservar el texto original y normalizar únicamente las features, o anotar una versión normalizada estable; si necesitamos pasar anotaciones entre versiones, hace falta una correspondencia de offsets comprobada. Restar uno al final no es una conversión general: la transformación puede afectar a otras posiciones y a varias secuencias.

## Validar datos también implica rechazar anotaciones imposibles

`validateRecord` comprueba límites enteros dentro del texto, tipos PER/ORG, igualdad del fragmento y ausencia de solapamientos. Exige spans ordenados y que sus extremos coincidan con límites del tokenizer. «Mar» dentro de un token «María» falla, aunque ambos offsets sean números válidos.

Ese rechazo protege la conversión a etiquetas por token. Si el span cortara una palabra, no habría una etiqueta de palabra que expresara exactamente ese límite. O cambiamos el tokenizer, o revisamos la anotación; redondear silenciosamente modificaría la respuesta esperada. La API [Doc.char_span de spaCy](https://spacy.io/api/doc#char_span) distingue precisamente modos de alineación de spans con tokens.

La validación estructural no detecta todos los errores semánticos. Un span que marque «Alba» como ORG en una frase sobre una persona puede ser perfectamente válido como estructura y estar mal anotado. Hace falta revisar el criterio, no solo ejecutar tests.

## Separar datos no convierte un corpus sintético en una prueba ciega

Fijamos 16 documentos para **train**, ocho para **dev** y ocho para **test**. Cada partición contiene dos frases sin entidades. Train incluye 12 menciones PER y 12 ORG; dev, cuatro de cada tipo; test, cinco PER y cuatro ORG.

<img src="/assets/interactive/entity-recognition/counts.svg" alt="Recuentos del corpus: train contiene doce personas y doce organizaciones, dev cuatro y cuatro, test cinco y cuatro. Son anotaciones de referencia, no aciertos de un detector." width="360" height="280" loading="lazy" style="width:100%;height:auto" />

El autor ha escrito y anotado las 32 frases. No medimos acuerdo entre anotadores ni afirmamos representatividad. Repetimos deliberadamente «Alba» con sentidos distintos y algunas estructuras sintácticas se parecen entre particiones. Un buen resultado posterior no demostraría generalización a cualquier documento español.

Antes de ajustar parámetros fijamos en `protocol.json` las particiones, el esquema y el contraste previsto. El vocabulario del modelo se aprenderá solo con train. Mirar test para añadir un nombre al diccionario o corregir una regla convertiría ese test en parte del desarrollo.

## Garantías y límites

La auditoría actual prueba que las 32 frases respetan el contrato y permiten reconstruir sus entidades desde BIO. No prueba que una máquina sepa reconocerlas: el entrenamiento y sus errores se estudian aparte. Tampoco cubre entidades anidadas, documentos largos ni datos personales reales.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar spans, offsets Unicode y etiquetas BIO del corpus" width="100%" height="820" loading="lazy"></iframe>

## Ejercicio: comprueba qué cambia al editar el texto

Abre N30 en el visor y observa los offsets después del emoji compuesto. Después copia la frase en el laboratorio y añade una palabra antes del nombre sin mover los spans. La validación debe fallar: hemos cambiado el texto al que pertenecían las posiciones.

Continúa con [BIO tags y reconstrucción de entidades](/posts/ner-bio-tags-tokens-reconstruir-entidades). Allí veremos por qué dos personas consecutivas necesitan dos comienzos aunque compartan tipo.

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
