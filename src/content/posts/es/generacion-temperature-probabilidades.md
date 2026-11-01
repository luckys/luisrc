---
id: "GEN-TEMPERATURE"
title: "Temperature: cambiar probabilidades sin añadir conocimiento"
published: "2026-10-29T09:00:00Z"
locale: "es"
translationKey: "text-generation-gen-temperature"
slug: "generacion-temperature-probabilidades"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P109"]
description: "Qué cambia al dividir logits y qué ocurrió con un BOS interno. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

En una generación apareció BOS dentro de la frase: `el equipo consulta los BOS .`. No era el token más probable. Temperature 1,5 había aumentado la masa de opciones poco probables y el sorteo cayó en una de ellas.

**Temperature** modifica el reparto de probabilidad entre tokens. No añade conocimiento al modelo ni define por sí sola una medida de creatividad, exactitud o calidad.

## Dividir logits cambia las distancias relativas

Calculamos **softmax(logits / T)** con T positiva. Si T es menor que uno, amplificamos las diferencias y concentramos más masa en los logits altos. Si es mayor que uno, las reducimos y aplanamos la distribución.

Con T igual a uno recuperamos softmax sin ese cambio. Para logits finitos y T positiva, el orden no cambia: el mayor sigue siendo mayor. Cambian las probabilidades y, por tanto, los intervalos que utiliza el sorteo.

Esta función del visor importa `softmax` desde el laboratorio anterior y se contrasta con las distribuciones Python archivadas:

```javascript
export function temperatureProbabilities(logits, temperature) {
  if (!Number.isFinite(temperature) || temperature <= 0) throw Error('Temperatura positiva y finita');
  return softmax(logits.map(value => value / temperature));
}
```

Rechazamos cero, negativos e infinitos. Algunas APIs interpretan T cero como una petición de greedy; no es una convención universal ni la operación matemática de dividir por cero. Nuestro protocolo expresa greedy mediante un modo separado.

<img src="/assets/visuals/text-generation/GEN-TEMPERATURE.svg" alt="Qué cambia al dividir logits y qué ocurrió con un BOS interno. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Aplanar no significa igualar todas las probabilidades

Con T 1,5 los tokens dominantes pueden seguir concentrando casi toda la masa. El efecto depende de las distancias entre logits, no únicamente del número elegido para temperature.

Si todos los logits fueran iguales, la distribución ya sería uniforme y ninguna T positiva cambiaría ese reparto. Si uno supera ampliamente al resto, una subida moderada puede dejarlo todavía como opción dominante.

Tampoco equivale a multiplicar cada probabilidad por T y normalizar después: esa operación devolvería las probabilidades originales. El cambio se aplica antes de softmax o, de forma equivalente para probabilidades positivas, mediante potencias y renormalización.

## El caso BOS muestra cómo crece una cola pequeña

En el contexto «BOS el equipo consulta los», el modelo asigna aproximadamente 0,966789 a «datos» y 0,032795 a «resultados». BOS recibe solo **0,00007407** con T uno.

Con T 1,5, «datos» baja a aproximadamente 0,894735 y BOS sube a **0,00161399**. BOS sigue siendo improbable, pero dispone de un intervalo de selección mayor.

El uniforme registrado es aproximadamente 0,00082256. Al recorrer la distribución en orden de ID, cae en el intervalo de BOS. No afirmamos que BOS se haya vuelto la opción preferida; fue una opción rara que el sorteo eligió.

<img src="/assets/interactive/text-generation/tail.svg" alt="Masa de cuatro tokens poco probables en el mismo contexto guardado con T uno y T 1,5. BOS aumenta su probabilidad aunque siga lejos de ser el candidato dominante." width="360" height="350" loading="lazy" style="width:100%;height:auto" />

No suprimimos tokens especiales durante estas generaciones. En una aplicación real, esa política podría ser diferente. Añadir una prohibición cambiaría la distribución y habría que registrarla como otro procesamiento, no atribuir el resultado solo a temperature.

## Cambiar probabilidades no obliga a cambiar la frase

Para «el equipo», T 0,5 y T uno generan los mismos tokens con nuestras tres sampling seeds. Con T 1,5, dos seeds también coinciden con sampling básico; la 47 produce el caso BOS.

Esto no implica que las distribuciones sean iguales. Un mismo uniforme puede seguir dentro del intervalo del mismo token aunque ese intervalo cambie de tamaño. Además, tres semillas no cubren todas las posibilidades de la distribución.

Guardar solo una frase distinta favorecería una interpretación exagerada de la temperatura. Conservamos las coincidencias y el fallo junto a los demás recorridos.

## Qué permite afirmar la observación y qué requiere otra evaluación

Podemos afirmar que T 1,5 aumentó la masa de BOS en esos logits y que se seleccionó en ese paso. No hemos medido creatividad, veracidad o satisfacción de usuarios.

Una temperatura más baja puede concentrar una distribución equivocada. Una más alta puede abrir alternativas útiles o introducir tokens inadecuados. Ninguna de esas operaciones corrige por sí misma el sesgo del corpus o verifica una afirmación contra evidencia externa.

Para elegir un valor en un producto necesitaríamos una tarea y criterios de evaluación concretos. El [bloque de modelos de lenguaje](/posts/lm-inspeccionar-predicciones-corpus-sintetico) explica por qué la distribución aprendida de este juguete no equivale a conocer toda su gramática.

## Combinar temperature con filtros introduce un orden

En nuestro pipeline, temperature se aplica antes de top-k o top-p. Top-k conserva el mismo orden para T positiva, pero top-p puede cambiar cuántos tokens necesita para alcanzar su masa objetivo.

Aunque aquí las variantes medidas usan un truncador como máximo, los tests también cubren composición. No debemos dar por supuesto que dos librerías con los mismos nombres de parámetros aplican las mismas convenciones y empates.

## Garantías y límites

Calculamos T sobre logits guardados y conservamos probabilidades completas. No seleccionamos una temperatura ganadora ni estimamos frecuencias poblacionales con tres seeds. El visor cambia distribuciones de una posición, sin ejecutar una nueva frase.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: observa un cambio sin sortear

Selecciona T 1,5, seed 47, «el equipo» y el paso que emitió BOS. En Filtros compara T 0,5, uno y 1,5 sobre los mismos logits. Comprueba que el orden se conserva y la masa de la cola cambia.

Continúa con [top-k](/posts/generacion-top-k-candidatos) para estudiar un cambio distinto: eliminar candidatos.

## Código completo y pruebas

El [laboratorio text-generation](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/text-generation) contiene el [protocolo previo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/protocol.json), la [generación Python](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/generation.py), los [helpers contrastados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/sampling.mjs) y las capturas de [36 recorridos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/results/observations.json) y [streaming real](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/results/streaming.json).

Con Node 24.19 o posterior, pnpm y Docker:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/text-generation runtime:fetch
pnpm --filter @luisrc-examples/text-generation test
pnpm --filter @luisrc-examples/text-generation test:container
pnpm --filter @luisrc-examples/text-generation verify
```

`verify` recalcula generaciones y audita las métricas temporales archivadas. No exige que otra medición de tiempo sea idéntica ni reemplaza las capturas.

## Referencias

- [Hugging Face: configuración de generación](https://huggingface.co/docs/transformers/main_classes/text_generation).
