---
id: "PROMPT-TOOLS"
title: "Tool schemas: una propuesta del modelo todavía necesita autorización"
published: "2026-10-30T12:00:00Z"
locale: "es"
translationKey: "structured-extraction-tools"
slug: "tool-schemas-validacion-autorizacion-llm"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PROMPT-EVIDENCE"]
description: "Cómo separar el contrato de una herramienta, la validación de sus argumentos y el permiso para actuar, con un dispatcher local sin efectos externos."
author: "Luis Ramírez Calle"
series: "Prompt engineering y structured outputs: del texto a los datos comprobables"
tags: ["llm", "tool-calling", "json-schema", "authorization"]
---

Un modelo propone `submit_entities` con argumentos que cumplen el schema. ¿Puede la aplicación guardar esas entidades en cualquier documento? Todavía faltan dos decisiones: si la operación está permitida y a qué documento pertenece.

Un **tool schema** describe una operación y sus argumentos. No concede permisos. Cuando conectamos una salida generada con código que puede actuar, necesitamos conservar esa separación incluso si el modelo suele elegir bien.

La [entrega anterior](/posts/structured-outputs-evidencia-citas-anclaje-literal) comprobaba nombres y citas contra una fuente conocida. Aquí rodearemos ese validador con un pequeño dispatcher. El ejemplo termina creando un borrador local; no persiste datos ni llama a servicios externos.

## Tool calling conecta una propuesta con código de la aplicación

En un flujo de **tool calling**, el modelo puede devolver una propuesta con el nombre de una herramienta y sus argumentos. La aplicación interpreta esa propuesta, comprueba sus condiciones y decide qué función ejecutar. El modelo no adquiere por ello permiso para invocar cualquier función del proceso.

Las interfaces concretas varían. Algunas representan los argumentos como un objeto; otras los transportan como texto JSON. También cambian los formatos del catálogo y los subconjuntos de schema admitidos. La [documentación de herramientas de Hugging Face](https://huggingface.co/docs/transformers/chat_extras) muestra cómo encajan definiciones, templates y respuestas en su integración.

Nuestro catálogo contiene una sola operación, `submit_entities`. Sus `parameters` reutilizan el contrato de extracción: lista acotada de entidades, campos cerrados y tipos `PER` u `ORG`. `tool-definition.json` muestra ese contrato completo sin añadir campos de permisos.

Este laboratorio no mide si el modelo sabe proponer llamadas a herramientas. Las 24 inferencias medidas generan respuestas de extracción. Los tests del dispatcher usan propuestas construidas a mano y validadores controlados para comprobar decisiones de la aplicación. No son un benchmark de tool calling.

## El contexto autorizado procede de la aplicación

El dispatcher recibe una propuesta no confiable, un contexto controlado por la aplicación y una función de validación conectada por código confiable.

El contexto contiene `canSubmit`, `sourceId` y `source`. `canSubmit` representa el resultado de una decisión de autorización previa. No lo leemos del JSON generado. `sourceId` identifica el documento seleccionado por la aplicación y `source` contiene el texto exacto que se envió al extractor.

En una aplicación con usuarios y tenants, un booleano aislado no implementaría ese control. Habría que resolver identidad, acceso al recurso y política de la acción antes de construir el contexto. El laboratorio empieza después de esa decisión y comprueba que la propuesta no pueda reemplazarla.

Tampoco dejamos que los argumentos elijan un validador. Si un campo generado pudiera señalar qué módulo valida la entrada, el modelo estaría configurando el control que debe limitarlo.

<img src="/assets/visuals/structured-extraction/PROMPT-TOOLS.svg" alt="La propuesta no confiable se contrasta con autorización y nombre permitido. El validador usa la fuente conocida y el dispatcher devuelve un borrador local." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Un nombre permitido y argumentos comprobados

Esta es la implementación de `tool-gate.mjs`:

```javascript
export async function acceptToolProposal(proposal, context, validateArguments) {
  if (!context.canSubmit) throw Error('Action not authorized');
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
    throw Error('Invalid tool proposal');
  }
  const keys = Object.keys(proposal).toSorted();
  if (keys.join(',') !== 'arguments,name' || proposal.name !== 'submit_entities') {
    throw Error('Tool is not allowed');
  }
  if (typeof proposal.arguments !== 'string') throw Error('Raw arguments required');
  const checked = await validateArguments(proposal.arguments, context.source);
  if (!checked.accepted) throw Error('Arguments rejected: ' + checked.stage);
  // Return a draft; persistence or external actions require their own policy.
  return {sourceId: context.sourceId, entities: checked.data.entities};
}
```

La primera condición rechaza una acción no autorizada antes de validar los argumentos. Después comprobamos el sobre: debe ser un objeto con exactamente `name` y `arguments`, y el nombre tiene que ser `submit_entities`.

No usamos el string generado para acceder a una función cualquiera, cargar un módulo o ejecutar un comando. La herramienta pertenece a una **allowlist** explícita de una operación.

Exigimos argumentos como cadena para conservar su representación original hasta el parser estricto. Si un adaptador de proveedor entrega un objeto ya parseado, tendremos que documentar qué información se perdió. Volver a serializarlo no recupera claves duplicadas que el parser anterior haya descartado.

El callback `validateArguments` debe aplicar el contrato completo contra `context.source`. Los tests inyectan respuestas controladas de ese callback para verificar el flujo. El contrato Pydantic se prueba por separado. Este ejemplo no incluye un adaptador de producción que conecte un proveedor remoto con Python.

## Los argumentos no eligen la fuente ni amplían los permisos

Una propuesta podría intentar añadir `sourceId` al sobre. La comprobación de campos lo rechaza. Si lo coloca dentro de los argumentos, el contrato cerrado debe rechazarlo en la etapa estructural.

El resultado toma siempre `sourceId` del contexto confiable. Aunque el modelo escriba una cita que exista en otro archivo, la validación debe usar el documento actual. La asociación entre resultado y recurso no depende de una salida probabilística.

Un campo generado `approved:true` tampoco representa autorización. Sería otro dato producido por el modelo. Los permisos pertenecen a la aplicación y, cuando dependen de una persona, a una acción de esa persona registrada por el sistema.

## Un borrador aceptado puede seguir conteniendo un error

El dispatcher hereda los límites del validador. Si una respuesta invierte los tipos de `Alba` y `Tomás` usando una cita real, el anclaje puede aceptarla. El borrador resultante conserva ese error.

Por eso aceptar la propuesta significa que pasó los controles implementados. No certifica la verdad de las entidades. El retorno es un valor local que otra parte del sistema podrá revisar.

Si añadimos persistencia, habrá nuevas condiciones: permisos sobre la versión actual del recurso, transacciones cuando correspondan y una política de repetición. Una petición reintentada no debería provocar efectos duplicados cuando el producto espera una sola operación. Esas condiciones no se resuelven añadiendo descripciones al schema.

## Los tests comprueban que rechazar detiene el flujo

Los tests verifican que un nombre desconocido, un campo extra o una acción no autorizada se rechazan antes de llamar al callback. También comprueban que el callback recibe la fuente del contexto y que un resultado rechazado no produce un borrador.

El caso aceptado comprueba que `sourceId` procede del contexto y que las entidades proceden del resultado validado. Es una prueba de flujo y procedencia, no una afirmación de exactitud semántica.

Los tests de herramientas se ejecutaron primero con el módulo ausente y fallaron; después pasaron con esta implementación. Ese ciclo comprueba que ejercitan una decisión real. No sustituye las pruebas de integración que harían falta al añadir un proveedor, persistencia o permisos reales.

## Recorrido interactivo: revisa la captura conservada

El visor permite comparar los ocho documentos entre variantes, examinar los 18 controles manuales y recalcular las métricas al seleccionar documentos. Es un **replay** de resultados guardados: no ejecuta inferencia ni Pydantic en el navegador. Revisa E04 en few-shot para ver una respuesta aceptada con dos tipos equivocados.

<iframe src="/assets/interactive/structured-extraction/explorer.html" title="Extracción: respuestas, controles y evaluación" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/structured-extraction/explorer.html) si quieres comparar datos con más espacio.

## Garantías y límites

El dispatcher limita la operación a un nombre conocido, exige autorización en el contexto, delega argumentos al validador confiable y conserva la asociación con la fuente elegida por la aplicación. No produce efectos externos.

No implementa autenticación, permisos multiusuario ni idempotencia de un servicio. Tampoco demuestra que un modelo siga un tool schema o que la extracción aceptada sea correcta. Mantener esas fronteras permite ampliar el ejemplo sin atribuir a un schema responsabilidades que no cumple.

## Ejercicio: intenta cambiar el recurso desde la propuesta

En una copia local, añade una propuesta con `sourceId` extra en el sobre. Comprueba que el callback ni siquiera se invoca. Después coloca ese campo dentro del JSON de argumentos y pásalo al contrato real: debe fallar por estructura.

Finalmente usa un contexto con `canSubmit:false` y argumentos válidos. La operación debe rechazarse igualmente. La validez de los datos y el permiso para usarlos son decisiones independientes.

## Código completo y pruebas

Si aún no tienes el monorepo, clónalo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Sigue su README para instalar con pnpm y preparar la imagen Docker fijada.

El [dispatcher](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/tool-gate.mjs), la [definición de herramienta](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/tool-definition.json) y sus [tests](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/tests/tool-gate.test.mjs) están en el monorepo dedicado.

```sh
pnpm --filter @luisrc-examples/structured-extraction test
pnpm --filter @luisrc-examples/structured-extraction verify
```

Ejecuta los comandos desde la raíz y consulta el README para preparar el runtime. La siguiente entrega analiza [instrucciones insertadas y entradas adversariales](/posts/prompt-injection-documentos-limites-confianza).

## Referencias

- [Hugging Face: tool use](https://huggingface.co/docs/transformers/chat_extras).
- [Alcance de herramientas del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/protocol.json).
