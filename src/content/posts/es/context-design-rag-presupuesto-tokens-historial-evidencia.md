---
id: "RAG-CONTEXT-DESIGN"
title: "Context design en RAG: contar el chat completo y decidir qué entra"
published: "2026-11-06T15:00:00Z"
locale: "es"
translationKey: "rag-complete-chat-context-design"
slug: "context-design-rag-presupuesto-tokens-historial-evidencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-UPDATES"]
description: "Instrucciones, historial y evidencia bajo un presupuesto de tokens. Comparamos dos políticas con el tokenizer real, reservamos salida y conservamos rechazos sin ejecutar el modelo."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "context-design", "tokenization", "evaluation"]
---

Con el mismo límite de 320 tokens, una política conservó una fuente y el último intercambio del historial. Otra conservó tres fuentes y ningún intercambio. Las dos cabían; no estaban dando al modelo la misma información.

Ese es un problema de **context design**: decidir qué información recibe una solicitud, cómo se organiza y qué condiciones debe cumplir antes de enviarse al generador. Aumentar la ventana puede cambiar lo que cabe, pero no decide qué información merece ocuparla.

Después de [actualizar índices sin mezclar versiones](/posts/rag-actualizar-indice-validar-activar-versiones), trabajaremos con esas fuentes y un tokenizer fijado. El ensayo cuenta tokens y construye prompts. No ejecuta el LLM ni demuestra que una composición produzca mejores respuestas.

## El contexto contiene elementos con distinta autoridad

Las instrucciones de la aplicación definen el comportamiento esperado. La pregunta expresa la solicitud del usuario. El historial aporta continuidad y las fuentes recuperadas aportan evidencia que habrá que contrastar con la respuesta.

Mezclar esos elementos en una cadena sin estructura dificulta saber qué parte es una regla y cuál es un dato. Una respuesta antigua puede ser incorrecta, y una frase importada de un documento puede pedir que se ignoren las instrucciones. Su presencia en el contexto no debería convertirla en una regla del sistema.

El compositor utiliza un mensaje **system** definido por la aplicación, mensajes históricos **user** y **assistant**, y un mensaje actual con pregunta y evidencia estructuradas. Los historiales del ensayo son fixtures redactadas; no son conversaciones reales ni salidas generadas por un modelo.

Una parte del mensaje actual de T01 tiene esta forma:

```json
{
  "question": "¿Qué TTL indica esta ficha de caché?",
  "evidence": [
    {"alias": "S01", "text": "La cache tiene TTL de 450 segundos."}
  ]
}
```

El alias es local al prompt. Fuera de él conservamos un registro con ID, generación, revisión y hash del texto. Así no necesitamos repetir toda esa metadata dentro de cada fragmento, pero seguimos pudiendo resolver qué fuente representa `S01`.

Ese registro no comprueba por sí mismo una afirmación del modelo. Es la conexión que necesitaría el validador de citas de [la serie sobre grounding](/posts/grounding-afirmaciones-evidencia-respuestas).

## La elegibilidad se comprueba antes de medir el prompt

El compositor recibe un principal y metadata de acceso efectivo de una etapa confiable. Comprueba tenant y nivel de cada candidata antes de construir mensajes o contar tokens.

Los controles T07 y T08 introducen deliberadamente una fuente ajena y otra restringida. Sus doce combinaciones de presupuesto y política terminan con `rejected_scope`, sin tokenización y sin prompt admitido.

Esto es una comprobación adicional de coherencia, no una autenticación de usuarios ni un sustituto de RLS. Si aceptáramos como autoridad un nivel de acceso inventado por el cliente, la comparación de campos no lo convertiría en confiable.

Los casos también conservan su revisión de acceso. T01 y T02 representan la lectura anterior a la restricción de la ficha; otros usan el estado posterior. El contenido puede ser el mismo mientras cambian las condiciones bajo las que una identidad puede recibirlo.

<img src="/assets/visuals/rag-architecture/RAG-CONTEXT-DESIGN.svg" alt="Primero se comprueba el ámbito y se separan instrucciones, historial y evidencia. Después se reserva salida, se mide el chat completo y se seleccionan fuentes y pares históricos sin truncarlos. Caber no demuestra calidad de respuesta." width="360" height="850" loading="lazy" style="width:100%;height:auto" />

## El presupuesto incluye más que los fragmentos

Un **tokenizer** convierte el texto en IDs de tokens. Su correspondencia con palabras o caracteres depende del vocabulario y del proceso de tokenización. Contar caracteres de una cadena no sustituye el conteo del tokenizer utilizado por el modelo.

Además, una conversación no se envía necesariamente como la concatenación literal de sus textos. La **chat template** añade marcas y formato para los roles y el comienzo de la generación. La [documentación de chat templates de Hugging Face](https://huggingface.co/docs/transformers/chat_templating) explica esa transformación.

Por eso medimos la plantilla completa, incluida la marca de inicio de la respuesta. No sumamos el tamaño aislado de cada fragmento como si el resto del chat fuese gratuito.

En este perfil:

```text
tokens de entrada = tokenizer(plantilla completa del chat)
presupuesto de entrada = ventana de trabajo − reserva de salida
tokens de entrada + reserva de salida <= ventana de trabajo
```

Elegimos ventanas de trabajo de 192, 320 y 512 tokens, con una reserva de 64. Los presupuestos de entrada son, por tanto, 128, 256 y 448. Son límites del cliente para el ensayo, no la capacidad nativa que atribuyamos al modelo.

La reserva tampoco es una salida medida. Si después se invocara un generador, habría que configurar y comprobar su límite de salida. Aquí no se genera ningún token de respuesta.

## El tokenizer y su configuración forman parte del experimento

Utilizamos los metadatos del tokenizer de `onnx-community/Qwen2.5-0.5B-Instruct` en la revisión `22942cb7d7ba4cc81bb4673549ca4d4614469b5e`, con [**Transformers.js 3.8.1**](https://huggingface.co/docs/transformers.js/v3.8.1/api/tokenizers). Se verifican los hashes de ocho archivos JSON; no se descargan ni cargan pesos para este ensayo.

El [capturador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/capture-context.mjs) aplica la plantilla con `add_generation_prompt: true` y tokeniza sin padding ni truncamiento. Evita añadir de nuevo tokens especiales que ya aporta la plantilla y comprueba las marcas de cada mensaje.

Ese resultado corresponde a esta combinación de tokenizer, plantilla y contenido. Una API que añada instrucciones, definiciones de herramientas o formato adicional necesitaría contar también esas partes. No trasladamos este cálculo a otro perfil como si todos serializaran el chat igual.

## Priorizar historial conserva una parte distinta del estado

La primera política empieza con todo el historial disponible. Si la base no cabe, elimina el par más antiguo y vuelve a medir, hasta que las instrucciones, la pregunta y los pares restantes entren.

Un par contiene un mensaje del usuario y uno del asistente. Los mantenemos juntos para no conservar, por ejemplo, una respuesta aislada de la pregunta que le daba sentido. Después intentamos añadir fuentes completas siguiendo su orden de candidatas, con un máximo de tres.

En T05 con ventana de 320, esta política conserva H3 y S01. El chat completo ocupa **254 tokens de entrada**. Con la reserva de 64 suma 318, dentro del límite de 320.

T05 contiene varias fuentes de Alpha y tres intercambios históricos redactados. El orden de sus candidatas también está escrito por el autor. No estamos midiendo un nuevo ranking ni demostrando que S01 sea siempre la mejor evidencia.

## Priorizar evidencia deja el historial para el espacio restante

La segunda política parte de instrucciones y pregunta sin historial. Selecciona primero fuentes completas y después intenta añadir los pares históricos más recientes, conservando un sufijo continuo de la conversación.

Con la misma ventana de 320, T05 admite S01, S02 y S03, pero ningún par histórico. La entrada ocupa **167 tokens** y la reserva lleva el total a 231. El espacio restante no alcanza para el par más reciente completo.

<img src="/assets/interactive/rag-architecture/context-priorities.svg" alt="En T05 con límite 320, priorizar historial utiliza 254 tokens de entrada y 64 de reserva; priorizar evidencia utiliza 167 y 64. La primera política conserva una fuente y un intercambio; la segunda tres fuentes y ningún intercambio." width="360" height="480" loading="lazy" style="width:100%;height:auto" />

No rellenamos ese espacio con una cuarta fuente: el perfil fija un máximo de tres. Tampoco cortamos el par para aprovechar los tokens restantes. Los límites son condiciones del contrato, no objetivos que haya que llenar a cualquier precio.

Con ventana de 512, ambas políticas conservan tres fuentes y H2/H3 en T05. Ocupan 443 tokens de entrada; con la reserva, 507. Mostrar el caso en el que coinciden evita presentar una diferencia observada como una superioridad universal.

## Una fuente se admite completa o se descarta

La selección vuelve a medir el chat completo para cada candidata:

```javascript
const candidate = inspect('try-whole-source', history, [...selected, source]);
if (candidate.inputIds.length <= inputBudget) {
  selected = [...selected, source];
  current = candidate;
}
```

El [compositor completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/context-packing.mjs) mantiene una fuente sin recortar su texto. Si no entra, puede probar otra más pequeña. En T10, S01 es un control sintético largo y S02 una ficha corta: se descarta S01 y se admite S02 en los tres presupuestos.

Ese control largo está redactado para el ensayo y no es un documento nuevo leído de PostgreSQL. Los demás contenidos proceden de las versiones guardadas, con el ámbito declarado para cada caso.

Elegir fragmentos más pequeños puede ser otra solución, pero vuelve a introducir las decisiones de [chunking](/posts/chunking-tamano-ventanas-unidades-tokens-contexto). Cortar a ciegas una fuente podría eliminar una negación, una condición o la parte necesaria para interpretar una cita.

El método greedy tampoco prueba que encuentre la mejor combinación posible. Respeta un orden y unos límites conocidos; no evalúa suficiencia semántica ni el valor marginal de cada fragmento.

## La pregunta y las instrucciones no se cortan para hacerlas caber

Si la base sigue siendo demasiado grande después de retirar el historial permitido, el compositor devuelve `base_over_budget`. No admite un prompt operativo recortado.

T09 contiene una pregunta deliberadamente larga. Su base mide 1283 tokens y no cabe en ninguno de los tres presupuestos. T03, que incluye texto de control con delimitadores, tiene una base de 131: tampoco cabe cuando solo hay 128 disponibles para entrada.

Conservamos esos casos. El registro operativo tiene `prompt: null` y un diagnóstico separado con la base completa medida. No presentamos cero tokens operativos como si la pregunta original hubiera cabido sin coste.

El presupuesto limita lo que se admite para generar, no todo el trabajo del compositor. Medir una candidata larga también consume recursos. Un servicio necesitaría limitar además tamaños de entrada, candidatos y duración del procesamiento.

## Separar roles no demuestra resistencia a prompt injection

Los datos se serializan como JSON y se escapan los delimitadores angulares literales antes de aplicar la plantilla. En T03, una pregunta intenta introducir una marca de rol del modelo. El conteo comprueba que esas marcas solo aparecen como estructura donde las añade la plantilla, no como delimitadores crudos procedentes del contenido.

Eso conserva una distinción sintáctica. No demuestra que un modelo vaya a ignorar una instrucción maliciosa escrita en lenguaje natural dentro de una fuente. No ejecutamos el modelo para comprobarlo y no presentamos JSON como una defensa completa frente a **prompt injection**.

También seguimos tratando el historial como contexto, no como evidencia verificada. Conservar más mensajes podría ayudar a interpretar una pregunta de seguimiento, pero también conservar errores o información que ya no corresponda a la solicitud.

## Qué significan los cuatro estados observados

<img src="/assets/interactive/rag-architecture/context-statuses.svg" alt="Las 60 composiciones producen 34 estados ready, ocho bases demasiado grandes, seis casos sin evidencia y doce rechazos de ámbito antes de tokenizar. No son resultados de calidad de respuestas." width="360" height="440" loading="lazy" style="width:100%;height:auto" />

Los 60 resultados provienen de diez escenarios, tres ventanas y dos políticas, fijados antes de contar. Hubo 34 composiciones `ready`, ocho `base_over_budget`, seis `no_evidence` y doce `rejected_scope`.

`ready` significa que se admitió alguna evidencia dentro del presupuesto. No certifica una respuesta correcta. `no_evidence` significa que el chat pudo medirse, pero no contiene fuentes para respaldar una respuesta factual. Tampoco es una abstención correcta de un modelo: no hubo generación.

Se realizaron 165 mediciones de plantilla, incluidos intentos que no se admitieron. Rechazar un ámbito incorrecto es el resultado deseado de esos controles, por lo que mezclar todos los estados en un porcentaje de «acierto» ocultaría qué estamos evaluando.

## Compara lo que entra, no solo el total de tokens

Selecciona T05, ventana 320, y cambia la prioridad. Revisa los alias elegidos, los pares históricos y los mensajes. Compara después con 512 y con los rechazos de T03 o T09.

<iframe src="/assets/interactive/rag-architecture/context.html" title="Composiciones guardadas de chat completo con presupuestos, historial, evidencia y rechazos" width="100%" height="1800" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor reproduce la captura; no tokeniza ni genera texto en el navegador. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `node packages/rag-architecture/verify-context.mjs`. Con los metadatos preparados, `node packages/rag-architecture/verify-context.mjs --tokenizer` vuelve a comprobar los 165 conteos reales sin ejecutar el LLM. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/README.md) explica la instalación con pnpm y la preparación de esos JSON.

Como ejercicio, define una pregunta de seguimiento que necesite H3 para entender a qué fuente se refiere. Diseña cómo detectarías que una composición perdió ese contexto antes de enviarla al modelo. No des por buena una política solo porque conserve más fuentes o utilice menos tokens.

El cierre de la serie compara [qué cambia al modificar fuentes, instrucciones o pesos mediante fine-tuning](/posts/rag-fine-tuning-datos-comportamiento-arquitectura), y qué evidencia necesitaríamos para defender una mejora.
