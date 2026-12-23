---
id: VDE-01
title: "Por qué nace Verification-Driven Engineering y qué quiero averiguar"
published: 2026-12-23T12:01:00Z
locale: es
translationKey: vde-01
slug: todas-las-pruebas-pasan-software-incorrecto
draft: false
status: published
description: "De una duda sobre cómo revisar el trabajo de un agente de IA a un experimento de ingeniería de software inspirado en Rattle y AnTT."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, testing, mutation-testing, sqlite, calidad-de-software]
---

En la primera versión de mis notas, esta idea tenía un nombre bastante más largo. La llamé *Verification-Driven Agentic Engineering*. Estaba intentando resolver un problema muy concreto. Si le encargo a un agente de IA que implemente una funcionalidad, escriba las pruebas y corrija los errores que encuentre, ¿qué parte del trabajo tengo que hacer yo para poder fiarme del resultado?

Pensaba en algo tan cotidiano como pedirle que evitara los cobros duplicados en una tienda. El agente podía desactivar el botón de pago después del primer clic y escribir una prueba que hiciera doble clic y comprobara que sólo salía una petición. Yo habría aceptado esa prueba para revisar el botón. Para asegurarle a un cliente que sólo le íbamos a cobrar una vez, me habría costado bastante más.

Basta con imaginar que el proveedor acepta el cobro y la respuesta se pierde por el camino. El cliente recarga la página y vuelve a intentarlo. ¿Qué sabe ahora nuestra aplicación sobre el primer intento?

Este ejemplo ilustra por qué quité *Agentic* del nombre. Podría escribir yo mismo el código y la prueba y cometer exactamente el mismo error. Lo que empezó como una duda sobre cómo supervisar a un agente se convirtió en una pregunta de diseño. **¿Qué información tendría que conservar mi aplicación para que, después de un fallo, yo pudiera averiguar qué ocurrió?**

## La idea que me traje de Rattle y AnTT

La pista para ordenar estas dudas la encontré estudiando [Rattle](https://github.com/anthropics/rattle), un lenguaje experimental de sistemas, y [AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md), el asistente de demostración con el que se expresan sus contratos y se comprueban las demostraciones.

En la presentación de Rattle hay un ejemplo que me gusta por lo pequeño que es. Una función lee un elemento de un vector y exige que la posición esté dentro de sus límites. Si le pasamos un vector de tres elementos y queremos leer el segundo, parece que hay poco que discutir. Lo interesante aparece cuando dejamos de elegir nosotros la posición y la recibimos de otra parte del programa.

La función puede dar por válida la posición porque **cada llamada tiene que justificar que lo es**. En cuanto escribo esa condición en el contrato de la función, he creado trabajo en otro lugar del programa. En verificación formal, una afirmación que queda por demostrar se llama *obligación de prueba*. El compilador de Rattle genera esas obligaciones a partir del programa y de sus contratos. Algunas se resuelven automáticamente. Para las que quedan hay que aportar una demostración.

Volví al ejemplo del pago. Supongamos que el servicio de cobros sabe reconocer un reintento siempre que reciba el mismo identificador que la primera vez. ¿Quién se encarga de que ese identificador siga existiendo después de recargar la página? Si cada pulsación genera uno nuevo, el servicio puede cumplir su contrato al pie de la letra y cobrar dos veces.

Eso fue lo que quise trasladar a los proyectos en los que trabajo con JavaScript, TypeScript, Python o Rust. Cuando una pieza de software da algo por supuesto, quiero poder seguir ese supuesto hasta el lugar donde alguien se hace responsable de cumplirlo. A veces, al seguirlo, descubro que todavía me falta diseñar esa parte.

Hay una distancia importante entre ambas cosas. En los laboratorios de esta serie voy a ejecutar pruebas, provocar fallos y, en algún caso, demostrar propiedades de un modelo pequeño. Cada resultado tiene un alcance distinto. Incluso una demostración correcta puede referirse a una especificación que entendimos mal, como explica el [modelo de confianza de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md).

## Tres problemas que se parecen cuando todas las pruebas pasan

Hay al menos tres motivos por los que aprobaría el cambio del botón y seguiría preocupado por los cobros. Cada uno me llevaría a hacer un trabajo diferente.

**Todavía podemos estar en desacuerdo sobre el requisito.** Dos compras del mismo producto, por el mismo importe y con un minuto de diferencia pueden ser un reintento o dos pedidos legítimos. ¿Qué distingue una intención de compra de otra? Si la tienda y yo respondemos de forma distinta, puedo pasar días perfeccionando una prueba que protege la regla equivocada.

**Podemos estar mirando en el sitio equivocado.** El navegador cuenta peticiones. La tienda cuenta pedidos. El proveedor registra cargos. Si quiero saber cuánto dinero se ha cobrado, necesito contrastar el pedido con los cargos que aceptó el proveedor. Mirar otra vez el estado del botón me aporta muy poco.

**La prueba puede haber dejado de representar el sistema.** Imagina que ayer sólo se podía reintentar desde la página de pago y hoy un proceso en segundo plano recupera pedidos pendientes. La prueba de doble clic sigue siendo útil. Lo que ha cambiado es la conclusión que puedo sacar de ella sobre todas las vías de cobro.

En el primer caso hablaría con quien conoce el negocio. En el segundo, prepararía una prueba en la que pudiera perder la respuesta y consultar los cargos por separado. En el tercero, revisaría cómo identifica el proceso nuevo los intentos que recupera. Si en los tres casos escribo «faltan pruebas» en la revisión, le dejo al siguiente ingeniero la parte difícil de la decisión.

## Qué había antes de VDE

Mientras preparaba estas notas encontré un antecedente incluso para el nombre. Fabrice Kordon y Yann Thierry-Mieg ya empleaban *Verification Driven Engineering* en [un trabajo sobre la verificación de modelos de comportamiento en UML](https://www.lip6.fr/fabrice.kordon/pdf/2010-frommonterey08.pdf). Les interesaba detectar defectos en los modelos que después servían para construir el sistema. Si una decisión equivocada se propaga desde el modelo al código y a las pruebas, es fácil que ambos coincidan.

En el trabajo diario también tenemos herramientas para abordar partes de este problema. El [diseño por contrato](https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions) ayuda a repartir responsabilidades entre quien ofrece una operación y quien la utiliza. Con [TDD](https://martinfowler.com/bliki/TestDrivenDevelopment.html) puedo escribir primero el ejemplo de la respuesta perdida y dejar que la dificultad de probarlo influya en el diseño. Quizá así descubra pronto que necesito poder consultar un intento de pago por su identificador.

Las [pruebas de mutación](https://stryker-mutator.io/docs/) permiten invertir la pregunta. Si introduzco un error deliberado en el programa, ¿alguna prueba se da cuenta? Y el [problema del oráculo](https://web.eecs.umich.edu/~weimerw/2021-481F/readings/testoracles.pdf) me obliga a pensar de dónde sale la respuesta que voy a dar por buena. Si el mismo cálculo produce el importe del cobro y el importe esperado en la prueba, un error en ese cálculo puede cambiar ambos a la vez.

## Qué quiero poner a prueba con esta serie

Uso **Verification-Driven Engineering (VDE)**, o ingeniería guiada por verificación, como nombre provisional de un experimento. Quiero averiguar si merece la pena conectar esas prácticas alrededor de una decisión concreta antes de programar. Para el pago, llevaría a la conversación con el equipo algo así.

> Si el proveedor acepta un cobro y perdemos la respuesta, al recuperar ese intento debe seguir habiendo un solo cargo aceptado. Vamos a cortar la respuesta después de que el proveedor de prueba registre el cargo. Después repetiremos la operación y consultaremos su registro. Para comprobar que el ensayo descubre el fallo, repetiremos el recorrido con una versión que genera un identificador nuevo al reintentar.

El resultado que me interesa llega incluso antes de ejecutar el ensayo. Ahora tenemos que decidir dónde guardar la identidad del intento **antes de enviar el primer cobro**. Si esperábamos obtenerla únicamente de la respuesta que acabamos de perder, toca revisar el diseño.

También quiero saber cuándo dejar de investigar. Para aprobar un cambio en el texto del botón me bastaría con verlo en los estados afectados. Para cambiar cómo se recuperan los pagos, querría ver qué sucede al perder la respuesta. Y si cambia la política con la que el proveedor reconoce reintentos, volvería a revisar la decisión aunque nuestro código siguiera intacto.

## Una forma de probar la idea en cinco minutos

Vamos a reducir el problema hasta poder verlo sin tener que integrar un proveedor de pagos. Imagina una tienda con tres cuadernos. Al aceptar una reserva debe retirar del inventario tantos cuadernos como haya pedido el cliente. ¿Qué pedido harías para detectar que la tienda descuenta siempre uno?

Preparé dos versiones de la operación en Python y SQLite. En una cambié a propósito la cantidad que se resta. Las dos pasaron las mismas seis pruebas, incluida una en la que dos compradores competían por la última unidad. En todas las reservas que llegaban a descontar existencias con éxito se retiraba un solo cuaderno. Incluso había peticiones de dos, pero se rechazaban antes de llegar a la resta.

<a href="/assets/visuals/vde/todas-las-pruebas-pasan-software-incorrecto.svg"><img src="/assets/visuals/vde/todas-las-pruebas-pasan-software-incorrecto.svg" width="880" height="510" loading="lazy" alt="Con tres unidades, una reserva de una deja dos en ambos programas. Una reserva de dos deja una en el original y dos en la variante defectuosa." style="max-width:100%;height:auto" /></a>

Prueba a pedir los tres cuadernos. Después pide cuatro. Fíjate en qué situación una entrada más grande deja de ser útil para descubrir este fallo.

<iframe src="/assets/interactive/vde/index.html?lab=1" title="¿Qué pedido distingue los programas?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Al reservar dos de los tres cuadernos debe quedar uno disponible y dos comprometidos. Elegí esas cantidades porque también detectarían una variante que vaciase el estante entero. Si hubiera pedido los tres, esa otra variante habría acertado por casualidad.

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-01/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Necesitas Python 3 con el módulo estándar `sqlite3`. He usado Python 3.12.3 y SQLite 3.45.1. Cada prueba crea una base de datos temporal.

```bash
python3 -B mutation.py
python3 -B inventory.py
```

Al ejecutar el laboratorio, la séptima prueba pasa en el original y falla en la versión que descuenta siempre uno. La diferencia se ve en el saldo. Esperábamos uno y quedaron dos. Eso nos dice que la prueba distingue ese error concreto. Para saber si dos compradores pueden quedarse con la misma unidad tendremos que diseñar otro ensayo.

## Qué me haría cambiar de opinión

Si después de diez artículos lo único que consigo es escribir una explicación más larga para las mismas pruebas que ya iba a hacer, me costará defender el tiempo invertido. Me interesa saber en qué cambios esta forma de trabajar nos lleva a descubrir antes una decisión pendiente, descartar una solución equivocada o ahorrarnos una comprobación que aporta poco.

En las siguientes entregas iremos desde una función que reparte trabajo hasta una interfaz que recibe respuestas desordenadas, las acciones de una máquina virtual en OpenNebula y los reintentos de una tienda. También volveremos a los agentes de IA y a la pregunta que dio origen a estas notas. Al final propondré cómo comparar el coste y los resultados con la forma de trabajar que ya tenga un equipo.

El siguiente problema que vamos a encontrar es que, a veces, ni siquiera probar todas las entradas nos saca de dudas. Basta con pedirle a un proceso que recoja como máximo tres trabajos y ver qué ocurre cuando decide no recoger ninguno.

---

**VDE en pruebas · 01 de 10**
