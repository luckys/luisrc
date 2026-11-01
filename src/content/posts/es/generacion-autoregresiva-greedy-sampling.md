---
id: "P109"
title: "Generación autorregresiva: de una distribución al siguiente token"
published: "2026-10-29T08:00:00Z"
locale: "es"
translationKey: "text-generation-p109"
slug: "generacion-autoregresiva-greedy-sampling"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P084", "P108"]
description: "Cómo separar inferencia, selección y parada sin cambiar los pesos. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

Con el mismo modelo y el mismo prefijo, una ejecución continúa «el equipo revisa la propuesta» y otra «el equipo consulta el informe». No hemos cambiado los pesos. Hemos cambiado cómo elegimos cada token a partir de la distribución que devuelve el modelo.

La **generación autorregresiva** une dos mecanismos: inferir probabilidades y aplicar una política de selección. Separarlos permite entender qué hacen greedy, sampling y los filtros que estudiaremos después.

## El modelo propone una distribución; el decoder toma una decisión

En [el bloque de modelos de lenguaje](/posts/lm-predecir-siguiente-token-probabilidades) entrenamos un Transformer causal pequeño. Cada posición produce 21 logits, uno por token. Softmax los convierte en una distribución sobre el vocabulario.

Generar requiere elegir un token, añadir su ID al prefijo y repetir el forward. Los pesos permanecen fijos. La distribución siguiente puede cambiar porque ha cambiado la entrada, no porque el modelo siga entrenándose durante la respuesta.

Si necesitas repasar logits y normalización, puedes volver a [entropía, cross-entropy y logits](/posts/entropia-cross-entropy-kl-logits). Aquí partimos de esas puntuaciones para producir una secuencia completa.

<img src="/assets/visuals/text-generation/P109.svg" alt="Cómo separar inferencia, selección y parada sin cambiar los pesos. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Greedy elige el máximo de cada paso

**Greedy decoding** escoge el logit mayor. En nuestro contrato, un empate se resuelve por ID menor. No utiliza un sorteo ni consume números del generador pseudoaleatorio.

Después de «el equipo», la seed de modelo 7 asigna aproximadamente 0,3406 a «revisa», 0,3293 a «publica» y 0,3292 a «consulta». Greedy elige revisa. La política lo selecciona con probabilidad uno, pero el modelo no le había asignado probabilidad uno.

Al continuar ese recorrido obtenemos `revisa la propuesta . EOS`. Es una decisión local repetida. No hemos calculado qué frase completa tiene la probabilidad conjunta más alta ni comparado todas las posibles continuaciones como haría una búsqueda más amplia.

Que una opción sea la más probable en cada paso tampoco certifica corrección factual, gramática o utilidad. Nuestro corpus es una gramática sintética pequeña; esos conceptos no se evalúan aquí como calidad general de un LLM.

## Sampling conserva la posibilidad de escoger otras continuaciones

Con **sampling**, sorteamos según una distribución de selección. En el caso básico coincide con softmax del modelo. Con filtros puede ser otra distribución: algunos candidatos desaparecen y los restantes se renormalizan.

Una forma de sortear es la **inverse CDF**. Recorremos probabilidades, acumulamos masa y elegimos el intervalo donde cae un uniforme entre cero incluido y uno excluido.

El helper del visor se verifica contra todos los tokens elegidos por el laboratorio Python:

```javascript
export function inverseCdf(probabilities,uniform) {
  if(!(uniform>=0&&uniform<1))throw Error('Sorteo fuera de [0,1)');
  let cumulative=0,last=-1;
  for(let id=0;id<probabilities.length;id++) {
    if(probabilities[id]>0)last=id;
    cumulative+=probabilities[id];
    if(uniform<cumulative)return id;
  }
  return last;
}
```

Las probabilidades de entrada deben ser una distribución válida y normalizada. Para `[0,2; 0,3; 0,5]`, los intervalos son [0; 0,2), [0,2; 0,5) y [0,5; 1). Nuestro límite de comparación hace que un uniforme exactamente 0,2 elija el segundo candidato.

El recorrido se hace por ID de vocabulario, no por el ranking que aparece en pantalla. Ambos órdenes pueden representar el mismo reparto de probabilidades, pero un mismo uniforme no apunta al mismo intervalo si cambiamos el orden sin documentarlo.

## Añadir el token elegido cambia el siguiente problema

Si sampleamos «consulta», el siguiente forward usa «BOS el equipo consulta». Si greedy eligió «revisa», usa otro contexto. Desde ese punto, comparar solo la palabra final ya no aísla el efecto de la política sobre unos mismos logits.

Por eso guardamos cada paso: IDs de entrada, logits, probabilidades del modelo, distribución de selección, uniforme y token elegido. Así podemos comparar políticas sobre el mismo primer paso o seguir cómo divergen después sus contextos.

En el laboratorio, sampling con seeds 11 y 23 produce `consulta el informe . EOS`; con 47, `consulta los datos . EOS`. Son ejemplos observados, no una estimación suficiente de diversidad o calidad.

## El bucle necesita una condición de parada explícita

Terminamos al emitir **EOS**, al agotar el límite de tokens nuevos o al no poder ejecutar otro forward dentro del contexto permitido. Son razones distintas y se guardan por separado.

EOS forma parte de los tokens registrados, aunque no sea una palabra visible. En el primer prompt, greedy emite cinco tokens contándolo; en el segundo, tres. No confundimos ese conteo con palabras o caracteres de la respuesta mostrada.

Las 36 generaciones principales terminaron en EOS. Eso no demuestra que siempre ocurrirá. Para comprobar las otras razones usamos un límite de un token y modelos fijos que permiten forzar condiciones de contexto sin depender de esta salida concreta.

## El experimento mantiene fijos los pesos y muestra todos los recorridos

Reutilizamos model seed 7 de P108, dos prompts, seis estrategias y sampling seeds 11, 23 y 47: 36 recorridos. El protocolo se fijó antes de observarlos. Las repeticiones de greedy se conservan, aunque no cambien con la seed de sampling.

El modelo tiene 3205 parámetros y conoce un corpus sintético acotado. Sirve para inspeccionar los mecanismos reales de inferencia; no representa el comportamiento de un modelo conversacional grande.

## Garantías y límites

Registramos 144 tokens y verificamos todos los sorteos y probabilidades. No hay beam search, entrenamiento durante la respuesta, herramientas externas ni garantía de corrección. El visor inspecciona capturas, no ejecuta generación libre.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: distingue probabilidad del modelo y de selección

Selecciona greedy con «el equipo» y observa el primer token. Su probabilidad de selección es uno, mientras su probabilidad bajo el modelo ronda 0,3406. Cambia a sampling y compara ambas columnas antes de avanzar un paso.

Continúa con [temperature](/posts/generacion-temperature-probabilidades) para ver cómo modificamos la distribución sin cambiar pesos.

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

- [Hugging Face: estrategias de generación](https://huggingface.co/docs/transformers/generation_strategies).
