---
id: "P173-OPEN-SOURCE"
title: "Open Source y developer experience: diseñar una biblioteca que otros puedan usar"
published: "2026-12-11T13:00:00Z"
locale: "es"
translationKey: "open-source-developer-experience-library"
slug: "open-source-developer-experience-biblioteca"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P010", "P014", "P055"]
description: "Diseña, prueba y documenta un paquete pequeño pensando en sus consumidores y su mantenimiento."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["open-source", "developer-experience", "bibliotecas", "semver"]
---

Una función funciona en nuestro proyecto y decidimos compartirla como biblioteca. Otra persona la instala, pero no sabe qué versiones de Node admite, qué ocurre con una entrada inválida ni si una actualización puede romper su aplicación.

El código es solo una parte de la experiencia. Una API comprensible, un ejemplo ejecutable y expectativas claras de mantenimiento permiten que otras personas decidan si pueden depender de ella. Vamos a preparar un paquete pequeño y comprobarlo desde un consumidor aislado.

## Empieza por una necesidad concreta

Imaginemos que varios clientes necesitan calcular una espera creciente entre intentos. Queremos compartir el cálculo, no una infraestructura completa de reintentos. La biblioteca recibirá el número de intento y devolverá una demora limitada en milisegundos.

```text
consumidor → API pública → demora calculada
                   │
        contrato, errores y límites documentados
```

Este alcance deja al consumidor la decisión de cuándo reintentar, qué errores son recuperables y cómo esperar. Tampoco añade jitter ni convierte en idempotente una operación externa. Documentar esos límites evita que una API pequeña prometa más de lo que realmente hace.

## Una API que se pueda entender al leerla

El [paquete de ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/backoff-example) expone una función:

```js
import { backoffDelay } from '@luisrc-examples/backoff-example';

backoffDelay(1); // 100 ms
backoffDelay(3, { baseMs: 100, maxMs: 2_000 }); // 400 ms
```

El primer intento se numera como `1`. La demora se duplica en cada intento hasta `maxMs`; si el máximo es menor que la demora inicial, se aplica desde el principio. La función acepta valores enteros seguros no negativos para las opciones y lanza `RangeError` ante entradas inválidas.

Estas decisiones forman el **contrato público**. Si después cambiamos las unidades o hacemos que el primer intento sea `0`, podríamos romper a quienes consumen el paquete aunque el código siga compilando. También importan los errores, valores por defecto y tipos que publicamos.

## ESM, exports y tipos

El paquete declara `type: module`, expone una entrada mediante `exports` e incluye un archivo `.d.ts` para consumidores de TypeScript. Está preparado para Node.js 24.19 o posterior y no declara dependencias de ejecución. La [documentación de Node.js](https://nodejs.org/api/packages.html) explica cómo `type` y `exports` determinan el formato y los puntos de entrada.

Una API pública pequeña reduce la superficie que hay que mantener. También ayuda a evitar que el consumidor dependa de archivos internos que queríamos poder reorganizar. Si necesitamos compatibilidad con CommonJS, navegadores u otras versiones de Node, hay que diseñarla y probarla; este ejemplo no la promete.

## Pruebas del paquete y de quien lo consume

Las pruebas comprueban que la espera crece, respeta el máximo y rechaza valores inválidos. Después empaquetamos el proyecto con `pnpm pack --ignore-scripts` e importamos el resultado desde un directorio temporal independiente. La llamada `backoffDelay(3)` devolvió `400`.

Esta última comprobación detecta problemas que una importación directa desde el código fuente puede pasar por alto, como un archivo ausente del paquete o un `exports` incorrecto. No sustituye una matriz de versiones ni una revisión de seguridad.

### Comprobar también las declaraciones desde fuera

Una declaración `.d.ts` puede existir en el repositorio y, aun así, faltar en el archivo distribuido o no resolverse desde la entrada pública. El laboratorio incluye ahora una prueba de consumidor que empaqueta el proyecto sin scripts, extrae el tarball en el `node_modules` de un directorio temporal y ejecuta dos comprobaciones:

1. TypeScript resuelve la función y `BackoffOptions` con `module` y `moduleResolution` en `NodeNext`, modo estricto y sin emitir JavaScript. El ejemplo acepta opciones numéricas y usa `@ts-expect-error` para comprobar que se rechazan un intento en texto, un valor de opción en texto y una opción inexistente.
2. Node importa la entrada ESM, comprueba el cálculo y un error de ejecución, y verifica que una importación de un archivo interno no expuesto por `exports` se rechaza.

```bash
node --test packages/backoff-example/test/backoff.test.js \
  packages/backoff-example/test/consumer-artifact.test.mjs
```

La prueba requiere `pnpm`, `tar` y `tsc` disponibles; `TSC_BIN` permite indicar otro compilador. La ejecución comprobada usó Node `26.15.1`, pnpm `12.8.1` y TypeScript `7.1.2`. La extracción prepara manualmente el directorio del consumidor: no prueba una instalación desde un registro. La [referencia de TypeScript](https://www.typescriptlang.org/docs/handbook/modules/reference.html) detalla cómo intervienen las condiciones de `exports` en la resolución de tipos.

Esta prueba cubre una combinación concreta de herramientas y el artefacto local. No demuestra compatibilidad con todas las versiones declaradas, CommonJS o navegadores, y no sustituye una revisión independiente. Las comprobaciones de tipos tampoco prueban los límites numéricos en ejecución; por eso mantenemos ambas clases de prueba.

En este monorepo, una ejecución inicial de `pnpm test` activó scripts de preparación de otros laboratorios, que se detuvieron para proteger sus resultados. El ejemplo documenta por ello una ejecución aislada con `node --test` y un empaquetado sin scripts. Esta incidencia también es información útil para la experiencia de quien mantiene el repositorio.

## Versionado y compatibilidad

**Semantic Versioning** usa versiones `MAJOR.MINOR.PATCH` para comunicar la evolución de una API pública: cambios incompatibles, funcionalidad compatible y correcciones compatibles, respectivamente, una vez definida una versión estable. En `0.x`, SemVer señala que el desarrollo inicial puede cambiar y que la API no debe considerarse estable. Consulta la [especificación de SemVer](https://semver.org/).

El ejemplo está en `0.1.0` y es privado. Antes de una primera versión estable deberíamos definir la API soportada, los entornos compatibles y cómo se comunicarán las deprecaciones. Una nota de cambios debe explicar qué afecta al consumidor y cómo adaptarse, no limitarse a enumerar commits.

## Licencia, contribuciones y mantenimiento

Publicar código en un repositorio visible no equivale automáticamente a conceder todos los permisos de uso, modificación y redistribución. Una licencia expresa esas condiciones. El paquete de este laboratorio **no tiene licencia de distribución declarada**: antes de compartirlo como Open Source habría que decidirla con el titular de los derechos y comprobar las licencias de sus dependencias. La [guía de GitHub sobre licencias](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) explica por qué es una decisión importante.

Un proyecto abierto también necesita explicar cómo instalar, ejecutar pruebas y proponer cambios. Una guía de contribución puede indicar el alcance del proyecto, cómo reproducir errores, qué pruebas se esperan y cómo informar de vulnerabilidades sin publicar detalles sensibles. No hace falta prometer tiempos de respuesta que el equipo no puede mantener.

El **triage** de issues consiste en comprender el problema, pedir información reproducible cuando falte, valorar impacto y decidir el siguiente paso. Una petición puede ser útil y aun así quedar fuera del alcance de la biblioteca. Explicar esa decisión y ofrecer una alternativa cuando exista ayuda a mantener expectativas claras.

## Qué falta antes de publicarla

El paquete se ha probado y empaquetado localmente, pero sigue siendo privado: no se ha publicado en un registro ni ha recibido una revisión externa. Para convertirlo en una biblioteca distribuible harían falta, al menos, una decisión de licencia y nombre, pruebas de compatibilidad acordadas, un proceso de publicación y una revisión independiente de la API y la documentación.

Una revisión útil pediría a otra persona que intente usar el paquete con el README, señale dónde se atasca y compruebe casos como límites, errores y compatibilidad. Esa evidencia no puede sustituirse por afirmar que el autor ha revisado su propio código.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/backoff-example) contiene la implementación, los tipos y las pruebas. La pequeña función es el punto de partida; el trabajo de hacerla adoptable consiste en mantener coherentes el comportamiento, la documentación y las expectativas de quienes la usan.
