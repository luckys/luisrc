---
id: "GEN-CONTEXT"
title: "Límites de generación: EOS, tokens nuevos y truncation de contexto"
published: "2026-10-29T12:00:00Z"
locale: "es"
translationKey: "text-generation-gen-context"
slug: "generacion-limites-contexto-truncation"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["GEN-TOPP"]
description: "Cómo distinguir parada natural, presupuesto y pérdida de entrada. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

Una respuesta puede terminar porque el modelo emitió EOS, porque agotamos el número de tokens nuevos o porque el siguiente forward ya no cabe en el contexto. Si guardamos todos esos casos como «respuesta terminada», perderemos información sobre qué recibió realmente el usuario.

Los límites de generación son parte del contrato. Deben indicar qué unidad cuentan, en qué momento se comprueban y si eliminan información de la entrada.

## El límite de tokens nuevos no cuenta el prompt

`maxNewTokens` limita cuántos IDs puede añadir el bucle. Nuestros recorridos usan diez como máximo, además de los IDs que ya llevaba cada prompt.

Esto no equivale a diez palabras ni diez caracteres. El tokenizer puede separar puntuación o dividir palabras de otras maneras. EOS también cuenta como token emitido en nuestro registro.

Los dos prompts principales ocupan tres y cinco IDs incluyendo BOS. Sus respuestas medidas añaden cinco y tres, respectivamente, antes de EOS. Terminan mucho antes del presupuesto diez; eso no convierte ese presupuesto en su longitud efectiva.

## EOS es una decisión del modelo; el presupuesto es una decisión externa

Cuando emitimos EOS, registramos el ID y paramos. No lo confundimos con un punto: en el vocabulario son tokens distintos. La puntuación puede aparecer antes del final sin ser la condición de parada.

Si alcanzamos el máximo sin EOS, guardamos `max_new_tokens`. Una frase cortada no se convierte en completa porque el proceso haya terminado correctamente desde el punto de vista del programa.

Con un límite de un token y el primer prompt, el control produce solo `revisa` y termina por presupuesto. Los 36 recorridos principales sí acaban por EOS. Conservamos el control para no deducir que todas las salidas futuras terminarán de forma natural.

<img src="/assets/visuals/text-generation/GEN-CONTEXT.svg" alt="Cómo distinguir parada natural, presupuesto y pérdida de entrada. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## La ventana limita el próximo forward

El modelo admite como máximo 16 IDs por entrada, incluyendo BOS. La política inicial rechaza prompts que ya exceden ese tamaño. No elimina texto silenciosamente para hacerlos caber.

Durante el bucle, si el contexto acumulado supera 16 antes del siguiente forward, paramos con `context_limit`. Un forward que recibe exactamente 16 IDs todavía puede emitir un token más; el problema aparece si necesitamos volver a consultar el modelo con los 17.

Ese detalle evita confundir capacidad de entrada y tamaño de la secuencia completa registrada. Algunas APIs usan otros presupuestos o reservan espacio para la salida de antemano. Hay que documentar la convención concreta.

## La política de truncation debe ser explícita

Para estudiar otra opción incluimos un control `left_preserve_bos`. Conserva BOS y los últimos 15 IDs y reinicia las posiciones para ese forward. El número de IDs omitidos queda registrado.

Este fragmento pertenece al bucle de `generate` en `generation.py`:

```python
        if len(ids) > 16:
            if context_policy == 'reject': reason = 'context_limit'; break
            removed = len(ids) - 16; window = [1] + ids[-15:]
```

En el control de 21 IDs, se eliminan cinco para preparar una ventana de 16. El ejemplo usa BOS seguido de veinte apariciones de «el»: sirve para observar el comportamiento del límite, no para medir calidad lingüística.

No recomendamos ese recorte como una transformación inocua. La parte eliminada puede contener una instrucción, un nombre o una negación necesaria para interpretar lo restante. Conservar los tokens más recientes no garantiza conservar la información más importante.

## Reiniciar posiciones también cambia las condiciones del modelo

Nuestro Transformer utiliza posiciones aprendidas. Al construir otra ventana, los tokens retenidos pasan a recibir posiciones desde el inicio de esa entrada. No implementamos una KV cache que preserve otro estado posicional.

Además, el train solo utilizó siete posiciones de entrada, aunque la arquitectura permita 16. Poder indexar una posición no demuestra que el modelo haya aprendido a usarla bien.

Por eso el control de truncation no se interpreta como evidencia de generación correcta con contexto largo. Muestra una política y su trazabilidad, junto a límites que siguen abiertos.

## Truncar candidatos y truncar contexto son operaciones distintas

Top-k y top-p eliminan opciones del próximo token. Truncar la entrada elimina información que recibe el modelo antes de calcular sus logits.

Podemos aplicar un filtro muy conservador sobre una distribución obtenida con un contexto incompleto. Eso no recupera los datos que faltaban. La salida podría parecer segura por su probabilidad de selección y seguir condicionada por una entrada equivocada.

Separar ambos eventos en los logs permite investigar el origen de una respuesta: qué texto llegó al forward, qué candidatos se permitieron y por qué terminó el proceso.

## Las pruebas fuerzan fronteras sin depender de una respuesta casual

Para comprobar EOS, max_new_tokens y context_limit utilizamos también forwards fijos en tests. Uno siempre propone un token ordinario; otro propone EOS. Así podemos forzar cada camino del bucle.

Esto no es un resultado del modelo entrenado y no se presenta como tal. Es una prueba del contrato de control. Las generaciones reales se conservan por separado y muestran lo que ese modelo hizo con los prompts fijados.

También comprobamos el rechazo de un prompt largo y la longitud de la ventana explícitamente recortada. Evitamos que una refactorización cambie la política sin que las pruebas lo detecten.

## Garantías y límites

Registramos razón de parada, IDs realmente usados y tokens omitidos cuando aplica. No hay contexto ilimitado, recuperación de documentos ni garantía de que truncar preserve significado. La ventana de 16 pertenece a este modelo, no a todos los LLM.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: distingue resultado parcial y resultado completo

Compara el control de un token con el recorrido greedy completo. Ambos ejecutan el mismo modelo, pero uno termina por presupuesto y otro por EOS. Después inspecciona en Filtros el control de 21 IDs y qué 16 llegaron al forward.

Continúa con [streaming y latencia](/posts/generacion-streaming-ttft-latencia) para ver cuándo esos tokens se producen y cuándo llegan al consumidor.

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

- [Hugging Face: parámetros y límites de generación](https://huggingface.co/docs/transformers/main_classes/text_generation).
