---
id: VDE-10
title: "Cómo probar Verification-Driven Engineering en un equipo y decidir si merece la pena"
published: 2026-12-23T12:10:00Z
locale: es
translationKey: vde-10
slug: evaluar-verification-driven-engineering
draft: true
status: draft
description: "Diseña un piloto con cambios comparables, errores conocidos, tiempo de revisión y bloqueos injustificados. Incluye datos ficticios y una plantilla de trabajo."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, equipos, experimentacion, calidad-de-software]
---

En una revisión de código cambiamos el texto de un botón. En otra modificamos qué ocurre cuando la tienda pierde la respuesta de un cobro. ¿Cuánto tiempo dedicarías a comprobar cada cambio?

Antes de responder, imagina que el primer botón decía «Continuar» y ahora dice «Confirmar compra». Quizá estábamos corrigiendo una errata. Quizá el cliente está a punto de asumir un compromiso que antes no entendía. El tamaño del cambio en Git dice poco sobre las consecuencias de equivocarnos.

Empecé esta serie intentando averiguar si merece la pena formular una pregunta antes de implementar una solución. **¿Qué error plausible sería capaz de pasar nuestras comprobaciones y cómo podríamos reconocerlo?** Después de preparar los laboratorios tengo mejores ejemplos para explicar la idea. Sigo sin tener una medida de cuánto tiempo ahorraría en un equipo o de cuántos incidentes evitaría.

Por eso me gustaría cerrar esta primera serie sobre **Verification-Driven Engineering** proponiendo un experimento que también pueda dar un resultado desfavorable.

## Qué sabemos después de los laboratorios

En [el inventario](/posts/todas-las-pruebas-pasan-software-incorrecto), una nueva prueba consiguió detectar un descuento fijo que había sobrevivido a las seis anteriores. En [el selector de acciones](/posts/verificar-interfaz-permisos-opennebula), comparar las acciones en ambas direcciones descubrió que el menú se quedaba vacío. En [PostgreSQL](/posts/inventario-concurrencia-ultima-unidad), dos transacciones dejaron cero unidades y dos reservas cuando escribieron un saldo calculado con datos antiguos.

Cada caso nos permite reproducir un mecanismo. Hemos elegido los defectos que queríamos introducir y conocemos las condiciones en las que aparecen. Es una ventaja para enseñar el problema y una limitación para evaluar el método. Quien construye el ejemplo tiene mucha información sobre qué prueba va a distinguir las dos versiones.

En particular, no sabemos qué habría hecho otro desarrollador al revisar el mismo cambio con su procedimiento habitual. Quizá habría detectado el descuento fijo inmediatamente. Quizá necesitaba una explicación distinta. Si queremos recomendar algo a un equipo, necesitamos comparar decisiones en unas condiciones más próximas a su trabajo.

## La versión que probaría en una pull request

Empezaría por una familia de cambios que se repita con frecuencia. Por ejemplo, las reglas que deciden qué operaciones se ofrecen a los usuarios de un panel. Buscaría una decisión que el revisor tenga que tomar de todas formas y añadiría la información más pequeña que pudiera cambiarla.

Para una corrección de acciones ausentes dejaría una nota parecida a esta.

> Una máquina pendiente debe ofrecer la acción de retener cuando la vista y los permisos la habilitan. El selector vacío pasaba la prueba anterior. El nuevo caso exige que aparezca la acción y sigue rechazando acciones indebidas. El ensayo cubre una máquina. Si cambia la política de selección múltiple hay que revisar las expectativas del menú.

Eso puede caber en la descripción que ya utilizamos. Si la prueba de regresión reproduce bien el incidente original, aprovecharía ese incidente como control. No veo una razón para inventar otro defecto sólo para completar una plantilla.

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-10/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

En `review.md` encontrarás una versión editable con espacio para el coste, la duda pendiente y la persona que puede resolverla. Puedes dejar las respuestas en el código, en la prueba o en una decisión de diseño y enlazarlas desde la revisión.

## Cómo elegir cuánto verificar

Me resultan útiles tres preguntas. ¿Qué perderíamos si nos equivocamos? ¿Cuánto tardaríamos en saberlo? ¿Podríamos deshacer el efecto? Una operación reversible y visible admite una estrategia distinta de un cobro que sólo descubrimos al conciliar las cuentas.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Un piloto con pares de cambios" tabindex="0">

| Cambio | Primera comprobación que intentaría | Qué justificaría ampliar |
|---|---|---|
| Texto de una acción | Leerlo en el flujo real y comprobar el nombre accesible | La acción implica una decisión irreversible |
| Función de cálculo | Un caso habitual y otro que distinga dos fórmulas | Hay varias representaciones numéricas o límites difíciles de cubrir |
| Política de permisos | Comprobar acciones indebidas y ausentes | La política depende de varias entidades o clientes |
| Reserva compartida | Forzar dos operaciones que compiten por la última unidad | El resultado cambia entre adaptadores o niveles de aislamiento |
| Pago externo | Perder una respuesta y contar los efectos fuera de la tienda | Hay recuperación automática, caducidad o intervención de terceros |

</div>

El presupuesto no tiene por qué ser una cuota de pruebas. Podemos acordar que para una regla pequeña revisaremos una tabla y dedicaremos unos minutos al ejemplo que podría contradecirla. Para un cobro quizá necesitemos además ensayar la recuperación. Si agotamos el tiempo y falta esa comprobación, podemos separar un cambio independiente o posponer la operación afectada. La incertidumbre sigue ahí aunque llegue la fecha de entrega.

Si trabajas con TDD, aprovecha el primer fallo como punto de partida. En BDD, las conversaciones sobre ejemplos pueden aclarar el criterio antes de implementarlo. En Scrum o Kanban empezaría durante la preparación del trabajo y volvería a la misma pregunta al revisar el cambio. Añadir una ceremonia plantea otro coste que también habría que justificar.

## Un piloto que permita comparar decisiones

<a href="/assets/visuals/vde/evaluar-verification-driven-engineering.svg"><img src="/assets/visuals/vde/evaluar-verification-driven-engineering.svg" width="880" height="510" loading="lazy" alt="Se forman pares de revisiones sobre los mismos cambios con un procedimiento habitual y otro experimental. Una referencia independiente permite contrastar decisiones, errores y minutos." style="max-width:100%;height:auto" /></a>

Seleccionaría correcciones históricas cuya causa esté documentada. Recuperaría el estado anterior y añadiría también cambios correctos. Si todos los ejemplos contienen errores, una persona que bloquee cualquier entrega obtendrá un resultado aparentemente perfecto.

Una persona prepara los casos y reserva las comprobaciones que permiten juzgar cada decisión. Dos revisores distintos reciben el mismo cambio de partida. Uno utiliza el proceso habitual y el otro añade el contrato breve y el contraejemplo. En la tarea siguiente intercambian los procedimientos. Evitaría que alguien viera dos veces el mismo defecto, porque probablemente recordaría la respuesta.

Antes de empezar acordaría el tiempo disponible, qué cuenta como detección y cómo registrar una revisión que queda inconclusa. Mantendría en ambos grupos los controles que el equipo ya exige. Una interrupción del entorno merece quedar registrada aparte de una decisión equivocada del revisor.

El paso siguiente sería trabajar en modo de observación sobre cambios nuevos. Seguiríamos usando el procedimiento de entrega habitual y registraríamos qué decisiones habría cambiado la propuesta. Cada discrepancia requiere revisión. Puede ser un defecto que se nos escapaba, un requisito malinterpretado o una comprobación que estamos pagando sin necesidad.

## Laboratorio con seis cambios ficticios

En `pilot.csv` he preparado seis parejas inventadas. Tres cambios tienen un defecto conocido y tres son correctos para el criterio elegido. Cada fila contiene la referencia, las dos decisiones y los minutos de revisión activa.

```bash
python3 -B pilot.py
```

El programa comprueba que las filas tengan identificadores distintos, decisiones reconocidas y tiempos no negativos. Se limita a pares completos con una referencia conocida. Estos datos sirven para practicar la lectura de la comparación.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · Un piloto con pares de cambios" tabindex="0">

| Medida en el ejemplo ficticio | Proceso habitual | Ensayo |
|---|---|---|
| Cambios defectuosos bloqueados | 1 de 3 | 2 de 3 |
| Cambios correctos bloqueados | 0 de 3 | 1 de 3 |
| Minutos activos totales | 40 | 57 |

</div>

Podríamos escribir que se ha duplicado la detección. Me parece mucho más informativo decir que en estos datos ficticios se encuentra un defecto adicional, se bloquea por error un cambio correcto y se dedican 17 minutos más a revisar. Todavía nos queda saber cuánto cuesta resolver el bloqueo y qué consecuencias habría tenido el defecto.

<iframe src="/assets/interactive/vde/index.html?lab=10" title="¿Compensa el tiempo de revisión?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Prueba a copiar `pilot.csv` como `otra-muestra.csv` y cambia la decisión experimental de la fila `a` a `accept`. Ejecuta el programa sobre la copia.

```bash
python3 -B pilot.py otra-muestra.csv
```

Ahora los dos procedimientos encuentran un defecto de tres. El ensayo sigue consumiendo más minutos y bloqueando un cambio correcto. Si esos fueran los únicos efectos que nos importan, tendríamos una buena razón para retirar la comprobación añadida y estudiar por qué no ayudó.

Para datos reales guardaría además los abandonos y sus causas fuera de este pequeño cálculo de pares completos. Publicaría cuántos se excluyeron y comprobaría si los abandonos se concentran en una variante. Mediría espera y minutos de máquina por separado. Si se utilizan agentes, incluiría sus reintentos y el tiempo que dedicó una persona a revisar la salida.

## Cuándo conservaría una parte y cuándo la retiraría

Una mejora en selectores de permisos no basta para justificar el mismo proceso en todos los cambios de estilo. Si los contraejemplos ayudan a detectar errores en políticas de acceso, los mantendría en esa familia. Si el seguimiento detallado de dependencias de CI ahorra segundos y obliga a mantener otro fichero en cada cambio, volvería a ejecutar las pruebas completas.

En un piloto con pocos casos compartiría los ejemplos individuales. Para estudiar fallos que escapan a producción necesitaríamos seguir los cambios durante periodos comparables, conocer cuánto se ha utilizado cada función y distinguir la gravedad de cada incidencia. Una semana sin errores en una función que nadie abrió aporta poca información.

También podría ocurrir que el equipo ya hiciera todo esto dentro de sus revisiones y sólo cambiásemos el nombre. Si ese es el resultado, conservaría la forma de trabajo que el equipo entiende mejor y retiraría el vocabulario añadido.

## La siguiente prueba puede ser un cambio de tu proyecto

Elige una corrección reciente que puedas compartir sin exponer información privada. Recupera el comportamiento anterior y escribe qué observación habría hecho que rechazaras el cambio. Comprueba si la prueba actual detecta ese fallo y anota cuánto tiempo has necesitado para averiguarlo.

Me interesa especialmente el caso en que esta manera de trabajar te haya llevado a una conclusión equivocada. ¿Había una propiedad mal elegida? ¿Una prueba seguía pasando con el programa roto? ¿Conseguiste tomar la misma decisión con menos trabajo?

Si compartes el ejemplo, incluye el requisito, el fallo mínimo, cómo reproducirlo, el resultado y lo que te costó llegar hasta ahí. Con esa información podemos discutir qué conservar de este experimento y qué conviene cambiar antes de recomendarlo a otra persona.

---

**VDE en pruebas · 10 de 10**

Anterior · [La IA escribe el código y también las pruebas. ¿Quién verifica el resultado?](/posts/ia-escribe-codigo-y-pruebas)

Volver al inicio · [Introducción a Verification-Driven Engineering: ¿qué nos convence de que un cambio funciona?](/posts/todas-las-pruebas-pasan-software-incorrecto)
