---
id: "GEN-TOPK"
title: "Top-k: una frontera de candidatos puede cambiar toda la generación"
published: "2026-10-29T10:00:00Z"
locale: "es"
translationKey: "text-generation-gen-topk"
slug: "generacion-top-k-candidatos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["GEN-TEMPERATURE"]
description: "Cómo seleccionar exactamente K candidatos y renormalizar. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

«Publica» y «consulta» tienen probabilidades casi idénticas después de «el equipo». Con top-k dos, una se conserva y la otra desaparece. Una diferencia pequeña en las puntuaciones puede producir un cambio discreto en las opciones que el sampler permite elegir.

**Top-k** acota el número de candidatos. Es un filtro sobre la distribución de selección, no una modificación de los pesos ni una comprobación de que esos candidatos sean correctos.

## Conservar K candidatos requiere definir el orden y los empates

Ordenamos por probabilidad descendente y conservamos exactamente K IDs. En caso de empate, priorizamos el ID menor. Rechazamos K menor que uno o mayor que el vocabulario.

Esta convención importa. Otra implementación puede usar un umbral igual al K-ésimo score y conservar más de K tokens empatados. Los parámetros pueden llamarse igual y producir soportes diferentes.

La función del visor recibe una distribución válida. Devuelve los IDs retenidos, la masa original que sumaban y las probabilidades renormalizadas:

```javascript
export function topKDistribution(probabilities, k) {
  if (!Number.isInteger(k) || k < 1 || k > probabilities.length) throw Error('K fuera de rango');
  const ids = probabilities.map((p,id) => ({p,id}))
    .sort((a,b) => b.p-a.p || a.id-b.id).slice(0,k).map(row => row.id);
  const mass = ids.reduce((sum,id) => sum+probabilities[id],0);
  if (!(mass > 0)) throw Error('Masa vacía');
  return {kept:ids.toSorted((a,b)=>a-b), mass,
    probabilities:probabilities.map((p,id)=>ids.includes(id)?p/mass:0)};
}
```

No confundimos el orden de IDs devueltos con el ranking. Los ordenamos para comparar soportes y dibujar la tabla; el sorteo sigue el orden de vocabulario fijado en el protocolo.

<img src="/assets/visuals/text-generation/GEN-TOPK.svg" alt="Cómo seleccionar exactamente K candidatos y renormalizar. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Renormalizar cambia la probabilidad de selección

Si la distribución fuera `[0,4; 0,3; 0,2; 0,1]`, top-k dos conservaría los dos primeros, con masa 0,7. Sus probabilidades de selección pasarían a 4/7 y 3/7; los demás quedarían en cero.

El modelo seguiría asignando 0,4 al primer token. La política filtrada le asignaría aproximadamente 0,5714. Por eso el registro conserva ambas cifras en lugar de presentar la probabilidad posterior al filtro como si fuera la salida original.

Renormalizar no crea evidencia de corrección. Aumenta las probabilidades relativas dentro del subconjunto al que hemos restringido la selección.

## La captura real muestra una frontera estrecha

En el primer paso de «el equipo», los candidatos principales son «revisa» con 0,340615, «publica» con 0,329274 y «consulta» con 0,329224 aproximadamente.

Top-k dos retiene revisa y publica. Su masa conjunta es aproximadamente **0,669889**. Consulta queda excluida pese a estar muy cerca de publica. Sampling sin ese filtro sí puede elegirla y de hecho la elige con nuestras seeds.

Con el mismo uniforme inicial, el recorrido top-k puede elegir publica mientras el básico elige consulta. Desde entonces cambian sus prefijos y los logits siguientes. No debemos atribuir cada palabra final a un contraste aislado sobre la distribución inicial.

<img src="/assets/interactive/text-generation/support.svg" alt="Número de candidatos retenidos en el primer paso del mismo prefijo: greedy uno, sampling y temperaturas 21, top-k dos y top-p 0,8 tres. El recuento no mide calidad." width="360" height="390" loading="lazy" style="width:100%;height:auto" />

## Un K fijo no representa siempre la misma cantidad de incertidumbre

Una distribución puede concentrar casi toda la masa en un candidato. Otra puede repartirla entre muchos. Conservar dos tokens produce dos candidatos en ambos casos, pero la masa descartada puede ser muy diferente.

Por eso guardamos también la masa retenida. Un K que parece moderado puede descartar una parte importante de una distribución plana o conservar candidatos casi irrelevantes en otra muy concentrada.

Los candidatos retenidos tampoco tienen por qué ser semánticamente distintos. Dos tokens pueden ser variantes que conducen a resultados parecidos, mientras una alternativa útil queda fuera del ranking local.

## Top-k uno y greedy pueden coincidir sin ser el mismo contrato

Si el filtro retiene un único máximo, la distribución final queda concentrada en él. El token elegido coincide con greedy cuando los empates siguen la misma política.

Nuestro modo sampling continúa consumiendo un uniforme aunque ese token sea seguro bajo la política. Greedy no consume ninguno. Esa diferencia puede afectar al estado de RNG si después cambiamos la configuración o comparamos trazas que comparten un generador.

En las variantes medidas reiniciamos el RNG por recorrido y conservamos la configuración completa. No inferimos equivalencia de estados internos solo porque dos textos coincidan.

## Elegir K necesita una tarea y una política reproducible

Un K pequeño puede limitar alternativas y un K grande acercarse al soporte original. No hemos medido qué K optimiza una tarea real. El experimento fijó K dos antes de observar resultados y mantiene las tres seeds.

La documentación de [estrategias de generación](https://huggingface.co/docs/transformers/generation_strategies) sirve para situar estas políticas dentro de decoding. Nuestro contrato concreto, incluidas las reglas de empate, está en el código y los tests del laboratorio.

## Garantías y límites

Conservamos exactamente K candidatos según la convención declarada y renormalizamos. No garantizamos gramática, veracidad ni diversidad. El número de candidatos es una propiedad del filtro, no una métrica de calidad del texto.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: inspecciona el candidato justo fuera del corte

Selecciona el primer paso de «el equipo» y compara top-k dos con tres en Filtros. Observa qué pasa con consulta y con la masa retenida. Después vuelve al recorrido archivado para distinguir la comparación de distribuciones de una generación completa.

Continúa con [top-p](/posts/generacion-top-p-nucleus-orden-filtros), que fija una masa objetivo en lugar de un número fijo.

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
