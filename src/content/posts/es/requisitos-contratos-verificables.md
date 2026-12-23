---
id: VDE-03
title: "Cómo convertir un requisito ambiguo en un contrato verificable"
published: 2026-12-23T12:03:00Z
locale: es
translationKey: vde-03
slug: requisitos-contratos-verificables
draft: true
status: draft
description: "Una respuesta antigua sobrescribe datos recientes. Probamos la misma regla con JavaScript, TypeScript, Python y Rust y estudiamos dónde deja de protegernos."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, javascript, typescript, python, rust]
---

Abres el panel de una tienda y ves que está desactivado el envío urgente. Un compañero acaba de habilitarlo y te pide que actualices la página. Durante un instante el interruptor aparece encendido. Sin tocar nada, vuelve a apagarse.

¿Ha fallado el guardado? Puede que el servidor conserve el valor correcto y que el problema esté en el orden en que tu navegador ha recibido dos respuestas.

En esta tercera entrega del experimento **Verification-Driven Engineering (VDE)** vamos a partir de un requisito que podría aparecer en cualquier aplicación. «El usuario debe ver siempre la información más reciente». Intentaremos descubrir qué datos necesita el programa para poder cumplirlo y qué parte de la decisión podemos comprobar en JavaScript, TypeScript, Python y Rust.

## Hay al menos tres órdenes distintos

Supongamos que el panel consulta la configuración al entrar y vuelve a consultarla cuando recuperas el foco de la pestaña. A los 100 milisegundos de iniciar la primera lectura sale la segunda. La primera tarda 700 milisegundos en completarse. La segunda tarda 80.

La respuesta de la segunda petición llega en el instante 180. La primera termina en el 700. Si cada manejador guarda en el estado lo que acaba de recibir, la última escritura corresponde a la primera solicitud.

<a href="/assets/visuals/vde/requisitos-contratos-verificables.svg"><img src="/assets/visuals/vde/requisitos-contratos-verificables.svg" width="880" height="510" loading="lazy" alt="La lectura A devuelve la revisión 11 a los 700 ms. La lectura B devuelve antes la revisión 12, a los 180 ms. Aplicar ambas por orden de llegada devuelve el panel a la 11." style="max-width:100%;height:auto" /></a>

Sabemos cuándo iniciamos una petición y cuándo recibimos su respuesta. Nos falta saber **qué versión leyó cada una**. Imagina que la primera se queda esperando una conexión y llega al servidor después de la segunda. También podría consultar una réplica que lleva retraso. El orden de inicio, el de lectura y el de llegada pueden ser diferentes.

<iframe src="/assets/interactive/vde/index.html?lab=3" title="Cambia el orden de llegada" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Hay un caso en el que basta con recordar qué solicitud se inició la última. Si estás escribiendo en un buscador y cambias «casa» por «casas», probablemente quieras descartar los resultados de la consulta anterior aunque se hayan calculado hace menos tiempo. Ahí estás ordenando las intenciones del usuario. En la configuración compartida nos interesa ordenar las modificaciones del recurso.

## De «lo más reciente» a una decisión que puede tomar la aplicación

Vamos a pedir al servidor una instantánea completa del interruptor y una revisión que crece con cada cambio. Las revisiones sólo se comparan dentro del mismo recurso. Para el laboratorio usaremos enteros de 0 a 65 535, sin reinicios ni vueltas al llegar al límite. Los valores válidos serán `on` y `off`.

La primera versión recibida inicializa la caché. A partir de ahí el problema se reduce a decidir qué hacer con un par de instantáneas válidas. Hay una promesa más modesta que sí podemos comprobar localmente. **Una vez observada una revisión, una respuesta antigua nunca debe sustituirla**.

Esto permite quedarnos con la revisión 12 aunque ya exista una 13 que todavía desconocemos. Si el producto exige enterarse de la 13 en menos de cinco segundos, haría falta estudiar la frecuencia de actualización, las interrupciones y el mecanismo de entrega. Una función que compara dos números no puede descubrir un dato que nunca recibe.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Dos lecturas de un mismo recurso" tabindex="0">

| Estado actual | Respuesta | Decisión | Estado conservado |
|---|---|---|---|
| 2, apagado | 1, encendido | Antigua | 2, apagado |
| 2, encendido | 2, encendido | Duplicada | 2, encendido |
| 2, encendido | 2, apagado | Conflicto | 2, encendido |
| 2, apagado | 3, encendido | Aplicada | 3, encendido |

</div>

En la tercera fila tenemos que tomar una decisión de diseño. Si dos valores distintos llegan identificados como la misma revisión, alguien ha roto el acuerdo. Conservar el anterior y señalar el conflicto permite al llamador consultar una fuente autorizada. Sobrescribirlo o esconder el conflicto bajo la etiqueta de duplicado nos quitaría información útil para investigar.

## Por qué devolvemos la decisión además del dato

En `revisions/revision.mts` he separado la comparación de las peticiones HTTP, la caché y el componente visual.

```typescript
type Snapshot = Readonly<{ revision: number; value: 'on' | 'off' }>
type Decision = {
  status: 'applied' | 'stale' | 'duplicate' | 'conflict'
  state: Snapshot
}

export function reconcile(current: Snapshot, incoming: Snapshot): Decision {
  if (incoming.revision > current.revision) {
    return { status: 'applied', state: incoming }
  }
  if (incoming.revision < current.revision) {
    return { status: 'stale', state: current }
  }
  const status = incoming.value === current.value ? 'duplicate' : 'conflict'
  return { status, state: current }
}
```

Cuando las revisiones son iguales y el contenido también, aceptar otra vez la actualización dejaría el interruptor en la misma posición. ¿Para qué distinguirlo? Imagina que el llamador muestra una notificación o reconstruye un índice cada vez que recibe `applied`. Una prueba que mire exclusivamente el interruptor sería incapaz de avisarnos de ese trabajo repetido.

Hay otro caso menos evidente. Puede llegar una revisión superior que conserve el mismo valor. Quizá activaron y desactivaron el envío mientras estabas desconectado. Si descartas la respuesta porque el booleano no cambia, conservas una revisión antigua. Una respuesta intermedia podría pasar después el filtro y modificar la pantalla.

Prueba con esta secuencia. Partimos de `2, off`, recibimos `4, off` y finalmente `3, on`. La vista debe seguir apagada y recordar la revisión cuatro. Es un buen ejemplo para revisar una optimización que evita renderizados innecesarios.

## Qué puede garantizar cada lenguaje

En la [serie sobre aprender otros lenguajes](/posts/elegir-lenguaje-python-go-rust-conclusion) seguíamos el mismo informe de ventas para entender distintas decisiones. Aquí vamos a compartir incluso los datos esperados. Cambiar de lenguaje nos permite ver en qué momento puede detectarse un error.

### JavaScript y la entrada que rompe una deducción aparentemente obvia

La comparación funciona porque suponemos que las dos revisiones son enteros del dominio. Si una contiene `NaN`, tanto `>` como `<` devuelven falso y el programa llega a la rama que habíamos reservado para la igualdad. Dos cadenas también pueden compararse por orden lexicográfico, de modo que `'10' < '2'` devuelve verdadero.

Para aceptar números del exterior comprobaría `Number.isInteger(revision)` y los dos límites antes de llamar a la función. Validaría además el identificador y el valor. El lector de `cases.csv` del laboratorio confía en un fichero controlado. Esa confianza es una decisión distinta de la que tomaría en una API pública.

### TypeScript y lo que ocurre al ejecutar el programa

El tipo `Snapshot` permite que el compilador detecte una llamada que pasa directamente `'disabled'`. El campo `number` sigue admitiendo fracciones y valores fuera de rango. Además, una aserción de tipo sobre el JSON recibido puede esconder una entrada incorrecta.

En este ejemplo Node puede [eliminar la sintaxis de tipos](https://nodejs.org/api/typescript.html) antes de ejecutar el módulo. Para descubrir errores estáticos ejecutamos también `tsc`. Puedes comprobar la diferencia escribiendo temporalmente `'applid'` en el retorno. El compilador lo detecta aunque nunca se ejecute esa rama.

### Python y la diferencia entre aceptar un número y aceptar un entero del dominio

En `revisions/revision.py` la instantánea es una tupla con campos nombrados. Las anotaciones documentan el acuerdo. En una frontera JSON hay un detalle fácil de pasar por alto. En Python [`bool` es una subclase de `int`](https://docs.python.org/3/library/stdtypes.html#boolean-type-bool). Una validación basada únicamente en `isinstance(value, int)` acepta `True`.

Si el formato sólo admite enteros nativos, `type(value) is int` junto con el rango expresa esa restricción. En una biblioteca que acepte otros tipos numéricos quizá prefieras normalizarlos explícitamente. Lo importante es decidir qué entradas deben llegar a la comparación.

### Rust y una garantía que termina en la representación

En `revisions/revision.rs` usamos [`u16`](https://doc.rust-lang.org/std/primitive.u16.html) y un booleano. Una vez convertidos los datos correctamente, el tipo excluye fracciones y enteros negativos. La comparación produce un `Ordering` y el compilador exige cubrir sus variantes.

```rust
match incoming.revision.cmp(&current.revision) {
    Ordering::Greater => ("applied", incoming),
    Ordering::Less => ("stale", current),
    Ordering::Equal if incoming.value == current.value => ("duplicate", current),
    Ordering::Equal => ("conflict", current),
}
```

El tipo tampoco sabe si dos valores pertenecen a tiendas distintas. Y si el servidor pasa de 65 535 a cero, habremos roto un supuesto central. Aumentar el ancho del contador puede retrasar ese problema. Cuando los reinicios son legítimos hay que diseñar la identidad de cada generación y cómo distinguir una respuesta anterior al reinicio.

## Diez casos compartidos y una modificación de un carácter

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-03/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Elige los comandos de los lenguajes que tengas instalados. Las comprobaciones se han hecho con Node 26.15.1, TypeScript 5.9.3, Python 3.12.3 y Rust 1.100.1.

```bash
node revisions/check.mjs
tsc --strict --noEmit --target es2022 --module nodenext revisions/revision.mts
python3 -B revisions/revision.py
rustc --edition 2021 --test revisions/revision.rs -o revision-test
./revision-test
```

El archivo `revisions/cases.csv` tiene diez filas de datos. Cada programa comprueba la decisión y los dos campos de la instantánea resultante. Las cuatro implementaciones superan esos casos. Que todas coincidan no convierte la tabla en una especificación incuestionable. Las cuatro comparten la interpretación de qué significa una revisión.

En una copia, cambia el primer `>` por `>=`. En Rust deja que la igualdad se comporte como una actualización nueva. Las pruebas deben detectar el cambio. Para un duplicado fallará la decisión aunque el dato final coincida. Para un conflicto se habrá perdido además el valor anterior.

## Laboratorio de frontend · Dos promesas y una pantalla

En este componente, las dos consultas ya han empezado. Los botones resuelven sus promesas. Así puedes decidir el orden exacto sin intentar acertar con una pausa de red. Pulsa **Recibir B** y después **Recibir A**. Observa qué revisión y qué valor conserva la vista. Activa la corrección y repite la secuencia.

<iframe src="/assets/interactive/vde/frontend.html?case=reads&amp;lang=es" title="Respuestas fuera de orden" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

En la variante inicial cada respuesta escribe en la vista. Al activar la corrección, el manejador compara la revisión recibida con la vigente **cuando se resuelve la promesa**. Si capturase la revisión diez al iniciar ambas consultas, las dos pasarían el filtro. Una función de comparación correcta recibiría el estado equivocado.

La prueba de navegador exige ver primero `ON · v12` y volver a verlo después de recibir A. También invierte el orden. Eso permite distinguir la corrección de un programa que ignora siempre la segunda respuesta. Como ejercicio, cambia la comparación para usar el valor inicial y comprueba cuál de los dos recorridos lo detecta.

Compara los [manejadores del componente](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) con las [comprobaciones del navegador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs). Con Chromium instalado a través de Playwright, ejecuta el ejercicio desde la carpeta del laboratorio.

```bash
node --test --test-name-pattern=reads frontend.test.mjs
```

## Una función correcta y dos escrituras incompatibles

Imagina dos procesos que leen la revisión diez. Uno propone la once y el otro la doce. Los dos reciben `applied`. El segundo guarda la doce y después el primero guarda la once. La función respetó su contrato en las dos llamadas.

El hueco está entre leer el estado y publicar la decisión. En una caché local podemos comparar dentro de la actualización que recibe el estado vigente. En una base de datos podemos condicionar la escritura a la revisión almacenada y estudiar qué significa que no se modifique ninguna fila. Si además necesitamos distinguir una repetición de un conflicto, tendremos que observar el valor con garantías de consistencia suficientes.

Como ejercicio, añade la secuencia `2, off → 4, off → 3, on` con un acumulador que utilice el resultado anterior en cada paso. Después intenta eliminar las actualizaciones que mantienen el mismo valor. Si tus pruebas distinguen las dos implementaciones, ya tienes una razón concreta para conservar la revisión incluso cuando el usuario no percibe ningún cambio.

---

**VDE en pruebas · 03 de 10**

Anterior · [Verification-Driven Engineering: un experimento para decidir qué verificar antes de programar](/posts/verification-driven-engineering)

Siguiente · [Cómo comprobar qué acciones debe mostrar una interfaz con un ejemplo de OpenNebula](/posts/verificar-interfaz-permisos-opennebula)
