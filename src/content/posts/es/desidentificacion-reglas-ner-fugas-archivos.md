---
id: "P125-NER-LEAKS"
title: "Reglas y NER para ocultar datos: cómo medir las fugas que quedan"
published: "2026-11-25T19:00:00Z"
locale: "es"
translationKey: "clinical-redaction-ner-residual-leaks"
slug: "desidentificacion-reglas-ner-fugas-archivos"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P107", "P125-REDACTION"]
description: "Combina una regla y un NER didáctico, compara rangos exactos y comprueba marcadores ficticios en archivos transformados."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "privacy", "ner", "testing"]
---

Una regla detecta un correo electrónico, pero deja nombres sin ocultar. ¿Mejoraría el resultado si añadimos un modelo de reconocimiento de entidades? Puede detectar fragmentos adicionales, aunque también puede dividir un nombre, etiquetar texto inocente o dejar parte visible.

En la [entrega anterior](/posts/desidentificacion-seudonimizacion-anonimizacion-notas) una regla encontró uno de cuatro identificadores ficticios. Aquí añadiremos un **NER** didáctico, escribiremos las salidas en archivos temporales y mediremos por separado la coincidencia con las anotaciones y los marcadores que siguen visibles.

## El experimento y sus límites

Usaremos las mismas dos frases inventadas del ejercicio anterior. Las marcas de referencia son dos nombres y dos correos; uno de los correos está escrito con «arroba». El NER se entrenó con el corpus sintético de la serie de reconocimiento de entidades: es un clasificador lineal pequeño para `PER` y `ORG`, no un modelo clínico ni un Transformer. En este experimento utilizamos sus predicciones `PER` junto con una expresión regular para correos.

```text
Dos notas ficticias ──► regla de correo ──┐
                    └─► NER de personas ──┴─► unir rangos
                                                   │
                                                   ▼
                                           ocultar y guardar
                                                   │
                            ┌──────────────────────┴────────────────────┐
                            ▼                                           ▼
                 comparar con referencia                  buscar marcas en archivos
```

El corpus del modelo es pequeño y las dos frases de evaluación ya se conocían al preparar esta demostración. Las anotaciones proceden de un solo autor. Los resultados sirven para entender la medición, no para estimar el riesgo de un sistema clínico ni para decidir que un documento se puede compartir.

## Unir rangos antes de ocultarlos

Los dos detectores pueden señalar fragmentos solapados. Si se sustituyen sin combinar ni ordenar, las posiciones cambian y puede ocultarse una parte equivocada. Esta función une rangos solapados o contiguos. Los índices son puntos de código Unicode y el intervalo es `[start, end)`.

```javascript
export function merge(spans) {
  const result = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = result.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else result.push({start: span.start, end: span.end});
  }
  return result;
}

export function redact(text, spans) {
  const points = Array.from(text);
  for (const {start, end} of merge(spans).reverse()) points.splice(start, end - start, '[OCULTO]');
  return points.join('');
}
```

La función de este laboratorio presupone que los rangos proceden de los detectores del ejercicio y son válidos. Un sistema general debe validar límites, tipos y codificación antes de modificar el texto. Para convertir los índices UTF-16 de la expresión regular a puntos de código, el ejemplo cuenta los puntos anteriores a la coincidencia; una prueba incluye un emoji para comprobar esa conversión.

## Resultado: una coincidencia exacta y una marca completa visible

El modelo predijo `Ana` y `Ficticia` como dos entidades separadas. La referencia marca `Ana Ficticia` como una sola. En la segunda frase detectó `Inventado`, pero dejó `Luis` visible; la regla tampoco reconoció el correo escrito con «arroba».

| Medida | Resultado en dos archivos ficticios |
| --- | ---: |
| Verdaderos positivos exactos | 1 |
| Falsos positivos exactos | 3 |
| Falsos negativos exactos | 3 |
| Rangos de referencia no cubiertos por un único intervalo | 3 de 4 |
| Archivos con al menos una marca completa aún visible | 1 de 2 |

Las dos últimas filas miden cosas diferentes. La cobertura exige que **un intervalo continuo** cubra todo el rango anotado. Por eso cuenta `Ana Ficticia` como no cubierto aunque ambas palabras se sustituyan: el espacio entre ellas queda fuera de los dos intervalos. En cambio, buscar la cadena completa en el archivo no detecta una fuga parcial como `Luis` cuando el apellido fue ocultado.

No sumes esas dos cifras como si fueran fallos independientes. La búsqueda de cadenas completas es una comprobación útil para estos marcadores conocidos, no una prueba de ausencia de datos sensibles. Una evaluación real necesita definir qué se considera exposición parcial y revisar identificadores indirectos, metadatos y copias.

## Medir fragmentos visibles sin buscar la cadena completa

La cadena `Luis Inventado` ya no aparece completa si se oculta `Inventado`, pero `Luis` permanece. Para hacer visible esa diferencia, [partial-exposure.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/partial-exposure.mjs) compara cada rango de referencia con la unión de las máscaras previstas. Cuenta cuántos puntos de código que son letras o números quedan fuera de las máscaras y clasifica cada referencia como exposición `none`, `partial` o `all` según ese recuento.

Con las mismas predicciones del experimento, el resultado es:

| Referencia ficticia | Letras y números visibles / anotados | Clasificación del ejercicio |
| --- | ---: | --- |
| `Ana Ficticia` | 0 / 11 | `none` |
| `ana@example.invalid` | 0 / 17 | `none` |
| `Luis Inventado` | 4 / 13 | `partial` |
| `luis [arroba] example.invalid` | 24 / 24 | `all` |

```bash
node --test packages/clinical-records/tests/partial-exposure.test.mjs
node packages/clinical-records/partial-exposure.mjs
```

Aquí `none` significa únicamente que no quedan **letras ni números anotados** fuera de las máscaras; no significa que el archivo sea anónimo. Se excluyen espacios, signos y marcas combinantes Unicode: algunos pueden aportar información y un punto de código no siempre equivale a un carácter visual. La medida solo examina los rangos de referencia, de modo que no detecta identificadores que la anotación haya omitido; tampoco mide cuánto texto no sensible se ocultó ni el riesgo de reidentificación. Rangos de referencia solapados podrían contar el mismo punto más de una vez. Una evaluación aplicada debe definir su unidad, incluir otras superficies y estudiar el impacto de los fragmentos restantes. La [investigación sobre comparación de métodos de desidentificación](https://pmc.ncbi.nlm.nih.gov/articles/PMC3540471/) explica por qué una coincidencia parcial de un identificador no garantiza su ocultación completa.

## Ejecutar y comprobar los archivos

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) reentrena el modelo con `seed=7`, 800 épocas y tasa `0,05`, crea un directorio temporal, escribe dos archivos con las salidas y los vuelve a leer para buscar las marcas completas. Al terminar elimina ese directorio. Solo contiene datos inventados.

```bash
node --test packages/clinical-records/tests/redaction-ner.test.mjs
node packages/clinical-records/redaction-ner.mjs
```

Las pruebas verifican la conversión de offsets, la unión de rangos, la diferencia entre error exacto y cobertura, y el resultado de la ejecución con el modelo didáctico. El programa imprime los textos ficticios transformados y sus métricas. No explora carpetas reales ni protege contra errores de permisos o cambios concurrentes.

## Exactitud no equivale a protección

En evaluación estricta, una entidad solo coincide si inicio, final y tipo son iguales a la referencia. Esa regla hace reproducible el conteo, pero no indica por sí sola cuánto texto sensible quedó visible. Una predicción parcial puede contar como falso positivo y falso negativo a la vez; según qué parte se haya ocultado, la exposición residual puede ser distinta.

También puede ocurrir lo contrario: un detector que oculte grandes fragmentos reducirá parte de la exposición y eliminará información útil. Hay que medir ambos efectos, revisar errores por tipo y contexto, y evaluar el riesgo con profesionales y con la normativa aplicable. La [investigación sobre evaluación de sistemas de desidentificación](https://pmc.ncbi.nlm.nih.gov/articles/PMC11167315/) muestra por qué comparar herramientas y corpus requiere criterios comunes.

Como ejercicio, añade una tercera nota ficticia con un nombre compuesto y un identificador parcialmente oculto. Antes de ejecutar el código, marca su rango y decide si la fuga debe contarse por entidad completa, por caracteres visibles o por archivo. Documenta también qué parte de esa decisión necesita revisión humana.
