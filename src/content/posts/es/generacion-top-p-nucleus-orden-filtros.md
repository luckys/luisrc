---
id: "GEN-TOPP"
title: "Top-p: construir un nucleus y respetar el orden de los filtros"
published: "2026-10-29T11:00:00Z"
locale: "es"
translationKey: "text-generation-gen-topp"
slug: "generacion-top-p-nucleus-orden-filtros"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["GEN-TOPK"]
description: "Cómo alcanzar una masa objetivo sin recuperar candidatos eliminados. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

Dos candidatos pueden sumar casi toda la probabilidad en una posición y apenas una parte en otra. Elegir siempre el mismo K conserva el mismo número de opciones, pero no la misma masa. **Top-p**, o **nucleus sampling**, fija una masa objetivo y deja variar el tamaño del conjunto.

La decisión parece pequeña, pero obliga a precisar qué ocurre con el token que cruza el umbral, cuándo renormalizamos y en qué orden combinamos filtros.

## El nucleus es el prefijo mínimo que alcanza la masa objetivo

Ordenamos candidatos por probabilidad descendente. Sumamos sus probabilidades hasta alcanzar o superar p y conservamos el token que cruza el umbral. No buscamos que la suma quede siempre por debajo de p.

Con `[0,4; 0,3; 0,2; 0,1]` y p 0,8, los dos primeros solo suman 0,7. Necesitamos el tercero y conservamos una masa 0,9. Después la renormalizamos sobre esos tres candidatos.

Si el primer token ya supera p, basta con él. Por tanto, p 0,8 no significa conservar el 80 % del vocabulario ni asignar al máximo una probabilidad 0,8. Tampoco significa que cada candidato retenido tenga esa probabilidad individual.

## El código conserva el token que cruza el umbral

Nuestro helper recibe una distribución válida, p y, opcionalmente, los IDs todavía permitidos por una etapa anterior. Ordena con desempate por ID y devuelve soporte, masa y distribución renormalizada.

```javascript
export function topPDistribution(probabilities, p, candidateIds = probabilities.map((_,id)=>id)) {
  if (!Number.isFinite(p) || p <= 0 || p > 1) throw Error('P fuera de rango');
  const ranked = candidateIds.map(id=>({value:probabilities[id],id}))
    .sort((a,b)=>b.value-a.value || a.id-b.id);
  const ids=[];
  let mass=0;
  for (const row of ranked) {
    ids.push(row.id); mass+=row.value;
    if (mass>=p) break;
  }
  if (!(mass>0)) throw Error('Masa vacía');
  return {kept:ids.toSorted((a,b)=>a-b), mass,
    probabilities:probabilities.map((value,id)=>ids.includes(id)?value/mass:0)};
}
```

El argumento `candidateIds` evita reintroducir IDs eliminados por top-k cuando componemos ambos filtros. Una probabilidad cero en una posición no basta por sí sola para describir qué política la eliminó o qué candidatos siguen admitidos.

<img src="/assets/visuals/text-generation/GEN-TOPP.svg" alt="Cómo alcanzar una masa objetivo sin recuperar candidatos eliminados. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

En el laboratorio p debe ser mayor que cero y como máximo uno. Otras APIs pueden tener convenciones adicionales. Para comparar implementaciones necesitamos revisar sus reglas, no solo copiar el valor de configuración.

## El primer paso real necesita tres verbos

Después de «el equipo», revisa y publica suman aproximadamente 0,669889. No alcanzan p 0,8. Al añadir consulta, la masa llega a aproximadamente **0,999113** y el nucleus contiene tres tokens.

Top-k dos había descartado consulta. Top-p 0,8 la mantiene. Por eso las estrategias no tienen por qué dar el mismo resultado aunque ambas se describan informalmente como «quedarse con las opciones más probables».

En nuestras tres seeds, top-p genera las mismas secuencias que sampling básico para ese prompt. Eso no implica que conservara los 21 tokens ni que sus probabilidades fueran idénticas. Los sorteos terminaron escogiendo las mismas opciones dentro del soporte retenido.

El tamaño del nucleus puede cambiar en la siguiente posición, porque cambian los logits y el contexto. La letra p permanece fija, pero la cantidad de tokens que necesitamos para alcanzarla no.

## Temperature puede cambiar el tamaño del nucleus

Temperature positiva conserva el orden de logits, pero modifica la masa acumulada. Una distribución más concentrada puede alcanzar el umbral con menos tokens; otra más plana puede necesitar más.

Esta es una diferencia respecto a top-k: si los scores no empatan, su conjunto de K máximos permanece igual al cambiar una T positiva. En top-p, la frontera depende también de las probabilidades transformadas.

En nuestro pipeline aplicamos temperature primero. Si una librería filtrara top-p antes de modificar T, podría retener otro conjunto. Los mismos números en una configuración no bastan para asegurar el mismo procedimiento.

### Un ejemplo donde invertir el orden cambia los candidatos

Partimos de probabilidades `[0,5; 0,3; 0,2]`, usamos **T = 0,5** y **p = 0,6**. Para aplicar temperature a esta distribución podemos usar como logits los logaritmos de esas probabilidades.

Si aplicamos temperature primero, elevamos las probabilidades al cuadrado y renormalizamos: obtenemos aproximadamente `[0,657895; 0,236842; 0,105263]`. El primer candidato ya supera 0,6, así que top-p conserva solo ese token y su probabilidad de selección pasa a 1.

Si aplicamos top-p primero sobre la distribución original, el primer candidato solo suma 0,5 y necesitamos también el segundo: retenemos masa 0,8. Después de aplicar T a esos dos logits y renormalizar, sus probabilidades son aproximadamente `[0,735294; 0,264706]`. El tercero permanece excluido.

El [ejemplo ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/filter-order.mjs) calcula ambas rutas con los mismos valores. Es una distribución de control, no una nueva frase generada ni una comparación de calidad entre bibliotecas.

## Combinar K y p exige conservar el estado de cada etapa

El orden declarado es temperature, top-k, renormalización, top-p y otra renormalización. Top-p trabaja sobre la distribución ya restringida por K, no sobre la masa original del modelo.

Si top-k deja dos candidatos, top-p puede reducirlos o conservarlos, pero nunca debería recuperar un tercero eliminado antes. Con p igual a uno debe mantener todo el conjunto que recibió de top-k. Los tests comprueban ese caso para no añadir por accidente IDs excluidos con masa cero.

Las variantes de generación medidas usan solo uno de los truncadores a la vez. El visor sí permite componerlos sobre logits guardados para estudiar el mecanismo. Esa exploración no se presenta como otra frase generada ni como un nuevo experimento del modelo.

## Nucleus sampling no valida el contenido

El [trabajo que estudia nucleus sampling](https://arxiv.org/abs/1904.09751) analiza cómo las estrategias de decoding afectan al texto generado y propone truncar dinámicamente la cola. Nuestros datos son otro contexto: un modelo de 3205 parámetros y frases sintéticas.

No hemos demostrado una mejora de veracidad o calidad conversacional al usar p 0,8. Tampoco elegimos ese valor después de probar muchos. Estaba fijado antes de la captura y conservamos todos los recorridos.

Un filtro puede excluir una continuación útil que el modelo puntúa mal. Si el problema está en lo aprendido, recortar el soporte no incorpora evidencia ni corrige automáticamente ese aprendizaje.

## Garantías y límites

Retenemos el prefijo mínimo que cruza p bajo la política de empate documentada y renormalizamos. Las probabilidades mostradas se redondean para lectura; los valores originales siguen en la captura. Las tres seeds son ejemplos, no una evaluación poblacional de diversidad.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: compara número y masa

Selecciona el primer paso de «el equipo», sin top-k, y compara p 0,5 con 0,8. Mira cuántos verbos hacen falta y cuánta masa conservan. Después combina K dos con p uno: no debe reaparecer consulta.

Continúa con [límites de salida y contexto](/posts/generacion-limites-contexto-truncation) para separar truncar candidatos de truncar la entrada.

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

- [The Curious Case of Neural Text Degeneration](https://arxiv.org/abs/1904.09751).
