---
id: VDE-08
title: "¿Cuándo debemos volver a ejecutar una prueba después de un cambio?"
published: 2026-12-23T12:08:00Z
locale: es
translationKey: vde-08
slug: integracion-continua-vigencia-pruebas
draft: true
status: draft
description: "Un cambio en SQLite permite reutilizar unas comprobaciones y obliga a repetir otras. Construimos una pequeña regla de aceptación para integración continua."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, ci-cd, testing, automatizacion]
---

Ayer ejecutaste las pruebas de inventario y guardaste los resultados. Hoy llega una actualización de SQLite. La función que calcula cuántas unidades quedan después de una reserva sigue siendo idéntica. La consulta SQL también.

Si tuvieras que aprobar el cambio, ¿qué volverías a ejecutar?

Una respuesta razonable para nuestro laboratorio es «todo». Los ejemplos son pequeños y seguramente tardaríamos más en discutir la selección que en ejecutarlos. La pregunta empieza a ser interesante cuando una comprobación necesita preparar una base de datos grande, levantar varios servicios o utilizar una máquina que comparten cinco equipos.

En esta entrega de **VDE en pruebas** quiero explorar una idea que todavía tendría que evaluar con una integración continua real. ¿Podemos explicar por qué sigue siendo útil un resultado anterior y detectar cuándo hemos dejado de tener motivos para reutilizarlo?

## Qué información se pierde al guardar únicamente el resultado

Imagina que en la solicitud de cambios aparece una línea que dice «Inventario verificado». Podría referirse a las seis ordenaciones de dos compradores, a siete pruebas sobre SQLite o a una consulta matemática de Z3. Cada una responde a una objeción distinta.

Si estamos investigando una carrera entre dos conexiones, nos interesa saber qué motor se utilizó, cómo se inició la transacción y en qué punto se encontraron los dos procesos. Si la duda está en la fórmula del descuento, queremos ver la expresión, el dominio y las precondiciones. Incluso un informe muy detallado de una comprobación puede resultar irrelevante para la otra.

En el laboratorio vamos a conservar cinco datos antes de ejecutar nada.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Qué depende de qué" tabindex="0">

| Dato | Comprobación aritmética | Comprobación de persistencia |
|---|---|---|
| Identificador | `INV-1.step` | `INV-1.db` |
| Objeto que estudiamos | Enteros del modelo | Adaptador SQLite |
| Técnica | Consulta SMT | Prueba de integración |
| Entradas | Fórmula y sus supuestos | Código, esquema, motor y casos |
| Resultado que necesitamos | Propiedad demostrada en el modelo | Ejemplos ejecutados satisfactoriamente |

</div>

Después adjuntaremos el resultado observado y una referencia al archivo que permita revisarlo. En un proyecto pequeño esos datos podrían estar repartidos entre la configuración del trabajo, el informe de pruebas y el identificador de la revisión. Empezaría enlazando lo que ya existe.

## Cuándo sigue siendo cierta una afirmación antigua

En el [artículo sobre Z3](/posts/verificacion-formal-inventario-z3) estudiamos una resta sobre enteros matemáticos. Actualizar SQLite deja esa proposición intacta. La ejecución que hicimos en la versión anterior del motor sigue siendo una observación histórica válida. Lo que necesitamos decidir ahora es si describe el motor que vamos a desplegar.

Imagina otro cambio. El adaptador pasa a guardar las cantidades en un campo sin signo de ocho bits. La demostración sobre enteros conserva su significado. Lo que hemos perdido es la justificación para aplicar ese resultado a cantidades que podrían desbordarse. Si el seguimiento sólo busca cambios en `stock.cpp`, no encontrará el problema.

<a href="/assets/visuals/vde/integracion-continua-vigencia-pruebas.svg"><img src="/assets/visuals/vde/integracion-continua-vigencia-pruebas.svg" width="880" height="510" loading="lazy" alt="La política de reserva afecta al modelo y al adaptador. La fórmula afecta al modelo y la versión de SQLite al adaptador. La decisión final necesita evidencias de las dos ramas." style="max-width:100%;height:auto" /></a>

La palabra **dependencia** tiene aquí un sentido bastante concreto. Si un dato cambia, ¿podría alterar lo que significa o lo que observa esta comprobación? La respuesta puede incluir una regla de producto, una variable de configuración o un conjunto de datos que ningún compilador importa.

Prueba a cambiar sólo el generador de entradas. La implementación puede ser idéntica y el trabajo seguir ejecutando mil casos. Si hemos eliminado sin querer las compras que agotan exactamente el saldo, se ha perdido una frontera importante aunque el contador se mantenga.

<iframe src="/assets/interactive/vde/index.html?lab=8" title="Cambia una entrada de la verificación" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Cómo expresar lo que sabemos sin inventar una escala de calidad

Estos nombres son una convención para el experimento. Un equipo podría utilizar otros si conserva las distinciones relevantes.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · Qué depende de qué" tabindex="0">

| Resultado | Qué permite afirmar |
|---|---|
| `TESTED` | Los ejemplos indicados produjeron el resultado esperado |
| `EXHAUSTIVE` | Se recorrió por completo el dominio finito declarado |
| `PROVED` | Se demostró una proposición bajo los supuestos indicados |
| `FAILED` | Se observó una contradicción con el criterio |
| `UNKNOWN` | La ejecución terminó sin resolver la pregunta |
| `NOT_VERIFIED` | Falta una comprobación necesaria |
| `STALE` | El resultado corresponde a entradas que han cambiado |
| `NOT_APPLICABLE` | Se justificó previamente que esa obligación queda fuera del alcance |

</div>

Recorrer los 48 casos de un selector simplificado es exhaustivo para esa tabla. Una sola prueba de integración puede revelar que la aplicación ni siquiera está llamando al selector. ¿Cuál es más fuerte? Depende de la afirmación que intentemos defender.

También conviene distinguir una prueba que encuentra dos cargos de un ejecutor que se queda sin memoria. En ambos casos puede ser razonable detener la entrega. Para resolver el primero investigaría la lógica del cobro. Para el segundo empezaría recuperando una ejecución válida.

## Un programa pequeño que rechaza evidencias incompatibles

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-08/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

El laboratorio `decision.py` usa datos sintéticos. No hace falta conectar el repositorio a una plataforma de CI.

```bash
python3 -B decision.py
```

El programa prepara un plan con las dos comprobaciones anteriores y una colección de observaciones. La función `blockers` recibe ambos por separado. Devuelve un diccionario vacío cuando no encuentra impedimentos dentro de las reglas representadas. Si falta una comprobación, necesitamos saber cuál.

En el bucle de `blockers`, una vez comprobado el identificador, se compara cada resultado con lo que se había pedido.

```python
expected = required[key]
if (result.subject, result.method) != (expected.subject, expected.method):
    issues[key] = "MISMATCH"
elif not result.artifact:
    issues[key] = "NOT_VERIFIED"
elif result.inputs != expected.inputs:
    issues[key] = "STALE"
elif result.status != expected.expected_status:
    issues[key] = "UNMET"
```

`UNMET` expresa que falta cumplir el criterio de aceptación. Para averiguar si hubo un fallo o se agotó el tiempo seguimos necesitando el resultado original. `MISMATCH` identifica otra equivocación. Un ensayo sobre PostgreSQL puede ser perfectamente válido y haberse adjuntado a la solicitud que pedía estudiar SQLite.

El programa comprueba también que el plan tenga contenido, que las claves sean únicas y que el informe no oculte una comprobación ausente. Si se aceptaran dos resultados para el mismo identificador, bastaría cambiar el orden de lectura de un informe con un fallo y un éxito para alterar la decisión. En un sistema con reintentos conservaría el historial y definiría qué intento corresponde a la revisión que estamos evaluando.

Las siete pruebas del laboratorio pasan. Entre ellas hay una que entrega sólo el resultado matemático y espera que se señale la ausencia del adaptador. Otra conserva la etiqueta de éxito y cambia la entrada de `adapter-v1` a `adapter-v0`. El resultado pasa a estar desactualizado.

## Una cadena de texto puede engañar a nuestro propio programa

Haz esta prueba en una copia de `decision.py`. Sustituye el nombre `database.log` por `archivo-que-no-existe.log`. Mientras el campo contenga texto y coincidan los demás datos, el programa seguirá aceptando esa observación.

El ejemplo comprueba la correspondencia entre registros. Todavía necesita que alguien establezca de dónde proceden. En una integración real haría que el sistema de ejecución asociase el trabajo con la revisión que obtuvo, registrase las versiones efectivas y conservase archivos recuperables. El código evaluado no debería poder afirmar por sí solo con qué configuración fue evaluado.

La [documentación de procedencia de SLSA](https://slsa.dev/spec/v1.2/provenance) sirve para entender cómo se puede relacionar un artefacto con su proceso de construcción. Aun con una procedencia fiable sigue siendo necesario revisar si el ensayo identifica el defecto que nos importa.

## Cómo probar una selección de trabajos antes de depender de ella

Empezaría manteniendo la ejecución completa. En paralelo calcularía qué trabajos habría elegido el selector y registraría la diferencia sin utilizarla todavía para aprobar cambios. Para cada fallo de la ejecución completa preguntaría si también lo habría visto la selección.

Un ejemplo ayuda a decidir. Modificamos una migración que cambia el tipo de la cantidad. El selector sólo reconoce archivos de aplicación y omite la prueba de persistencia. La ejecución completa detecta una conversión incorrecta. Antes de plantearnos ahorrar tiempo necesitamos corregir esa dependencia y conservar el cambio como prueba del propio selector.

Si el mapa está incompleto o resulta más caro mantenerlo que ejecutar los trabajos, preferiría ejecutar el conjunto amplio. Cuando los controles son costosos, mediría por separado minutos de máquina, tiempo de espera del desarrollador y fallos omitidos. Dos trabajos que duran cinco minutos y se ejecutan en paralelo consumen diez minutos de máquina, mientras que el desarrollador puede esperar aproximadamente cinco.

Para terminar, añade al plan una obligación de recuperación tras una interrupción. Comprueba que una ejecución sin ese resultado deje de ser admisible aunque el resto siga pasando. Después pregúntate quién debería poder quitar la obligación del plan. Esa decisión adquiere otra dimensión cuando el mismo agente que modifica el programa tiene permiso para editar sus pruebas.

---

**VDE en pruebas · 08 de 10**

Anterior · [¿Qué podemos demostrar sobre nuestro inventario con Z3?](/posts/verificacion-formal-inventario-z3)

Siguiente · [La IA escribe el código y también las pruebas. ¿Quién verifica el resultado?](/posts/ia-escribe-codigo-y-pruebas)
