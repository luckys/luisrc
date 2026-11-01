---
id: "NER-RULES"
title: "NER con reglas: qué resuelve un diccionario y qué se le escapa"
published: "2026-10-28T10:00:00Z"
locale: "es"
translationKey: "entity-recognition-ner-rules"
slug: "ner-reglas-gazetteer-diccionario-limites"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["NER-BIO"]
description: "Cómo construir un baseline sin confundir cobertura y memorización. Código probado, diagramas y predicciones guardadas."
author: "Luis Ramírez Calle"
series: "Reconocimiento de entidades: del texto anotado a la evaluación"
tags: ["nlp", "ner", "machine-learning", "text-processing"]
---

Un diccionario reconoce todas las entidades de entrenamiento y ninguna correctamente en test. No hay un fallo en el cálculo: copiamos las menciones conocidas y las buscamos de nuevo. El problema aparece cuando cambian los nombres o una palabra como «Alba» cambia de sentido.

Un **rule-based baseline** ayuda a descubrir qué parte del trabajo puede resolverse con reglas explícitas. Necesitamos observar tanto sus coincidencias como las entidades que nunca llegará a proponer.

## Un gazetteer guarda nombres, no una comprensión del contexto

Un **gazetteer** es un catálogo de menciones asociado a tipos. Lo construimos solo con las entidades anotadas en **train**: «Ana Torres» se guarda como PER y «Nube Clara» como ORG. Cada entrada contiene la secuencia de tokens y el tipo.

Usar nombres de dev o test para completarlo incorporaría las respuestas de evaluación al sistema. Por eso `rulesFrom` filtra train y las pruebas comprueban que cambiar las otras particiones no cambia las reglas.

Nuestro catálogo no permite dos tipos para la misma secuencia: si apareciera un conflicto en train, la construcción fallaría. Un producto podría guardar candidatos y desambiguarlos con contexto. Aquí rechazamos el conflicto para hacer visible la limitación, en vez de escoger por el orden de las filas.

## Comparar tokens evita coincidencias dentro de otra palabra

Buscamos nombres completos sobre los tokens del [contrato de anotación](/posts/ner-anotar-entidades-spans-offsets-unicode). «Alba» coincide con un token Alba, pero no con la parte inicial de «Albarrán».

La comparación es **case-sensitive**: «Ana Torres» y «ana torres» no son equivalentes. Comparar versiones lowercase ampliaría las coincidencias y podría mezclar usos distintos. Tendríamos que fijar ese cambio antes de medirlo y mantener los offsets del original.

El número de espacios entre palabras no forma parte de la regla. Dos tokens separados por un espacio o por dos pueden coincidir. El span devuelto conserva el intervalo original, incluidos esos espacios internos. No es una comparación byte a byte de la frase almacenada.

## Longest-first resuelve candidatos que empiezan en el mismo sitio

Si guardáramos «Nube» y «Nube Clara», ambas entradas podrían coincidir desde el mismo token. Ordenamos las reglas por número de tokens descendente y elegimos la primera coincidencia. Después avanzamos hasta el token posterior, para no devolver spans solapados.

Es una política **greedy**: toma una decisión local y no vuelve atrás para comparar todas las combinaciones posibles. Produce una salida reproducible, pero no demuestra que la mención más larga sea siempre correcta. Si necesitamos entidades anidadas, pierde información por diseño.

<img src="/assets/visuals/entity-recognition/NER-RULES.svg" alt="Cómo construir un baseline sin confundir cobertura y memorización. El diagrama sigue las entradas, las decisiones y la salida del mecanismo explicado en el artículo." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

La función ejecutada vive en `model.mjs`, que importa `tokensOf` desde `spans.mjs`, y recibe las reglas ya ordenadas por `rulesFrom`. Alterar ese orden también alteraría la prioridad.

```javascript
export function matchRules(rules,text){
 const tokens=tokensOf(text),spans=[];
 for(let i=0;i<tokens.length;){const rule=rules.find(r=>r.words.every((w,j)=>tokens[i+j]?.text===w));
  if(rule){spans.push({start:tokens[i].start,end:tokens[i+rule.words.length-1].end,label:rule.label});i+=rule.words.length;}else i++;
 }return spans;
}
```

`every` comprueba todos los tokens de una entrada. Los offsets inicial y final salen de los tokens coincidentes. No buscamos la cadena por segunda vez, lo que evita confundir dos apariciones idénticas dentro del documento.

La implementación recorre las reglas en cada posición. Para un catálogo grande convendría estudiar un trie u otra estructura de matching. Esa optimización tendría que preservar prioridades, límites y política de solapamientos; no medimos su rendimiento aquí.

## Una calidad perfecta puede ser una comprobación de memoria

El catálogo obtiene **24 TP, 0 FP y 0 FN** en train: doce personas y doce organizaciones. Es un control útil para comprobar que recuperamos las menciones guardadas, pero no estima qué ocurrirá con nombres nuevos.

En dev no propone entidades: las ocho menciones de referencia quedan como FN. En test propone una, «Alba», con tipo ORG. La referencia de esa frase es PER: obtenemos **0 TP, 1 FP y 9 FN**, con F1 exacto cero.

El error de tipo cuenta dos veces en los recuentos de errores. La organización propuesta no existe en la referencia, así que es un FP; la persona que debía recuperarse no aparece correctamente, así que es un FN. Compartir texto y límites no le da medio acierto.

Esto no demuestra que todas las reglas de NER fracasen ante nombres nuevos. Este baseline contiene solo un diccionario. No incorpora patrones contextuales, morfología ni reglas sobre títulos o verbos.

## Los patrones amplían cobertura y abren errores distintos

Una regla que busque un título seguido de palabras con mayúscula podría proponer nombres ausentes del catálogo. Tendría que decidir cuántas palabras consumir, cómo tratar partículas como «del» y qué hacer con organizaciones que también aparecen en ese contexto.

La documentación de [PhraseMatcher y Matcher de spaCy](https://spacy.io/usage/rule-based-matching) distingue frases conocidas y patrones sobre atributos de tokens. El primero encaja con un catálogo; los segundos permiten expresar estructuras. Nuestro laboratorio implementa la búsqueda por catálogo, sin reproducir todas esas herramientas.

Un sistema híbrido puede combinar reglas y modelo. Hace falta decidir qué prevalece ante conflictos: una regla aplicada después puede reemplazar una predicción correcta. La prioridad debe quedar versionada y probarse con ejemplos donde las dos partes discrepan.

## Cuándo merece la pena conservar este baseline

Un catálogo puede servir para localizar nombres oficiales de una colección acotada, cuando conocemos sus variantes. También permite contrastar un modelo: si este añade coste y no resuelve los casos donde esperamos generalización, necesitamos revisar la decisión.

Para nombres nuevos y menciones ambiguas, la ausencia de contexto es central. En «Alba trabaja hoy desde casa», el diccionario solo tiene la asociación ORG guardada en train. No analiza «trabaja» para decidir el tipo.

Si usamos las reglas para preanotar datos, sus errores pueden terminar convertidos en etiquetas de entrenamiento. Revisar las sugerencias y conservar su procedencia evita tratar una coincidencia automática como una referencia humana independiente.

## Garantías y límites

El baseline devuelve spans contiguos, alineados y sin solapamientos. No genera nombres fuera del catálogo. Tampoco resuelve aliases, mayúsculas alternativas, nombres desconocidos ni ambigüedad. Las frases son sintéticas y conocidas por el autor; no constituyen una evaluación comercial.

<iframe src="/assets/interactive/entity-recognition/explorer.html" title="Inspeccionar anotaciones, predicciones guardadas, métricas, errores y alineación de subwords" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: separa cobertura y exactitud

Selecciona el diccionario y compara train con test. Prueba en los tests «Alba trabaja» y «Albarrán trabaja»: la primera produce una organización y la segunda ninguna. Ambas respetan el algoritmo, aunque reconocer una cadena no garantice reconocer su tipo en contexto.

Continúa con [el entrenamiento del token classifier](/posts/ner-entrenar-token-classifier-loss-generalizacion) para comprobar qué ocurre al aprender señales compartidas entre menciones.

## Código completo y pruebas

El [laboratorio compartido](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/entity-recognition) contiene el [corpus](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/corpus.json), el [modelo y las métricas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/model.mjs), los [diagnósticos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/diagnostics.mjs) y las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/tests/diagnostics.test.mjs).

La [primera captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/training.json) conserva el fracaso inicial. El [contraste de convergencia](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/entity-recognition/results/convergence.json) guarda pesos, losses, predicciones y confusiones de las otras seis ejecuciones.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/entity-recognition test
pnpm --filter @luisrc-examples/entity-recognition verify
```

El verificador comprueba hashes y reentrena las nueve ejecuciones. No reemplaza las capturas para obtener resultados más favorables.

## Referencias

- [spaCy: rule-based matching y combinación con modelos](https://spacy.io/usage/rule-based-matching).
