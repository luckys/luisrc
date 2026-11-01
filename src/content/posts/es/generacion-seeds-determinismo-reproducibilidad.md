---
id: "GEN-DETERMINISM"
title: "Seeds y determinismo: qué puede repetirse al generar texto"
published: "2026-10-29T14:00:00Z"
locale: "es"
translationKey: "text-generation-gen-determinism"
slug: "generacion-seeds-determinismo-reproducibilidad"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["GEN-STREAMING"]
description: "Cómo conservar modelo, RNG y contexto sin prometer tiempos idénticos. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

Repetir una generación con la misma seed puede devolver los mismos tokens y, aun así, tardar un tiempo diferente. También podemos obtener el mismo texto con seeds distintas. «Reproducible» necesita indicar qué resultado queremos repetir y bajo qué condiciones.

En este laboratorio distinguimos pesos del modelo, política de decoding, estado pseudoaleatorio, operaciones numéricas y medición del sistema. Fijar una sola seed no sustituye ese registro.

## Model seed y sampling seed controlan cosas diferentes

La **model seed** de P108 determinó una inicialización antes del entrenamiento. Aquí reutilizamos sus pesos finales de la seed 7. No volvemos a inicializarlos ni elegimos la que obtuvo menor NLL de test.

Las **sampling seeds** 11, 23 y 47 controlan los uniformes que utiliza la selección de tokens. Cambiarlas no cambia el modelo, el tokenizer o el vocabulario. Puede cambiar el primer token elegido y, desde ahí, los contextos siguientes.

Si ambos parámetros se guardaran simplemente como `seed`, sería fácil comparar ejecuciones creyendo que solo cambió el muestreo cuando también habían cambiado los pesos. La captura conserva ambos papeles explícitamente.

<img src="/assets/visuals/text-generation/GEN-DETERMINISM.svg" alt="Cómo conservar modelo, RNG y contexto sin prometer tiempos idénticos. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Un generador pseudoaleatorio produce una secuencia de sorteos

Para poder contrastar Python y JavaScript utilizamos un **LCG32** didáctico. Su estado avanza con una regla entera de 32 bits y cada salida se convierte en un uniforme en [0,1).

Esta es la implementación equivalente del visor:

```javascript
export class LCG {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  next() {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
    return this.state / 2 ** 32;
  }
}
```

No lo presentamos como un generador criptográfico ni como recomendación universal para sampling. Nos permite inspeccionar y verificar el contrato de este experimento. Otros generadores pueden producir secuencias diferentes con el mismo número de seed.

Cada token sampleado consume un uniforme. Greedy no consume ninguno. Si añadimos un sorteo, cambiamos su orden o compartimos el generador con otra operación, los valores posteriores pueden dejar de corresponder a los mismos pasos.

## El mismo sorteo actúa sobre la distribución de ese momento

Aunque dos estrategias reciban el mismo uniforme inicial, sus intervalos pueden ser distintos por temperature o filtros. Si eligen tokens diferentes, el contexto del siguiente paso también cambia.

Por eso registramos el uniforme junto a logits, probabilidades transformadas y token. Comparar solo la seed no explica por qué se tomó una decisión.

El orden de recorrido de inverse CDF es el ID de vocabulario. Cambiarlo mantendría la distribución marginal al hacer muchos sorteos, pero podría cambiar la salida de un sorteo concreto. Una refactorización aparentemente de presentación no debería modificar ese orden silenciosamente.

## Tres seeds no garantizan tres textos ni estiman diversidad

Con el segundo prompt, todas nuestras sampling seeds producen `datos . EOS` para las estrategias sampleadas observadas. Greedy produce `resultados . EOS`. No deducimos de ello que sampling siempre elija datos o que greedy sea mejor.

En el primer prompt hay más variación y también coincidencias entre temperaturas. Conservamos las 36 generaciones, incluidas repeticiones y el BOS interno de T 1,5 con seed 47.

Tres seeds son ejemplos de trayectorias, no una evaluación amplia de diversidad o calidad. Para comparar políticas en un producto necesitaríamos tareas, criterios, una colección más representativa y suficiente repetición para la pregunta que queremos responder.

## Fijar RNG no fija todas las operaciones numéricas

El modelo usa CPU, float64, un thread numérico y un runtime identificado por digest y versiones. Activamos algoritmos deterministas de PyTorch y conservamos pesos y fuentes con hashes.

La documentación de [algoritmos deterministas de PyTorch](https://docs.pytorch.org/docs/stable/generated/torch.use_deterministic_algorithms.html) sitúa esa garantía en unas condiciones de hardware y software; el ajuste por sí solo no resuelve toda reproducibilidad de una aplicación.

No prometemos identidad entre versiones, arquitecturas de CPU o backends diferentes. Pequeñas variaciones numéricas pueden importar cerca de una frontera de ranking, un umbral de top-p o un intervalo de sampling.

Las reglas de empate también forman parte del contrato. Top-k usa exactamente K IDs y desempata por ID menor. Cambiar a una regla que conserve todos los empatados cambiaría la política aunque los logits fueran idénticos.

## Verificamos tokens y auditamos tiempos con criterios distintos

El verificador vuelve a ejecutar los 36 recorridos y los controles con los mismos pesos. Compara logits, distribuciones, uniformes y decisiones con tolerancias numéricas declaradas. Los tokens y motivos de parada deben coincidir.

Para streaming no exigimos que cada milisegundo vuelva a salir igual. Auditamos los hashes de sus fuentes, el orden de eventos, los tokens y las fórmulas aplicadas a la captura real. Las medianas se recalculan desde esas observaciones.

Reejecutar la medida puede producir otra captura temporal válida. No debemos reemplazar la anterior solo porque una nueva cifra resulte más atractiva. Cambiar scheduling, carga del sistema o agrupación de chunks no requiere que cambie la seed.

## Un registro útil permite localizar qué cambió

Guardamos versión de protocolo, referencias de pesos y tokenizer, parámetros de decoding, estado de RNG, entrada efectiva por paso, salida y condiciones de parada. Para latencia añadimos el punto de inicio, warmups y relojes utilizados.

Esto no es una lista decorativa: cada elemento responde a un fallo que puede alterar la comparación. Un tokenizer distinto cambia IDs; un recorte distinto cambia contexto; un orden de filtros distinto cambia soporte.

## Garantías y límites

Reproducimos este experimento bajo su runtime y tolerancias. No equiparamos repetibilidad con calidad ni presentamos tres seeds como una estimación estadística suficiente. La evidencia temporal es una observación, no una constante del modelo.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: identifica qué tendría que conservar una regresión

Escoge una generación y anota qué campos necesitarías para reconstruir su primer sorteo. Después elige una petición de streaming y separa los campos que deberían repetirse de las duraciones que podrían variar.

Para la siguiente iteración, fija la comparación antes de ejecutar: conservar resultados desfavorables forma parte de entender qué cambió.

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

- [PyTorch: algoritmos deterministas](https://docs.pytorch.org/docs/stable/generated/torch.use_deterministic_algorithms.html).
