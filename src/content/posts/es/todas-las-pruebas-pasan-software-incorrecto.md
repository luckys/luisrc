---
id: VDE-01
title: "De Rattle y AnTT a VDE: ¿podemos incorporar la verificación al desarrollo diario?"
published: 2026-12-23T12:01:00Z
locale: es
translationKey: vde-01
slug: todas-las-pruebas-pasan-software-incorrecto
draft: false
status: published
description: "Al leer sobre Rattle y AnTT me pregunté cómo llevar la verificación matemática al trabajo diario con DDD, TDD y agentes de IA. Así nació el experimento de VDE."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, testing, mutation-testing, sqlite, calidad-de-software]
---

Leyendo sobre [Rattle](https://github.com/anthropics/rattle) y [AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md) me hice una pregunta que acabó dando lugar a esta serie. ¿Podría usar las mismas técnicas matemáticas para demostrar que una función escrita en TypeScript cumple lo que promete?

Pensaba en las funciones que escribo a diario. Si mañana me toca corregir cómo se calcula un descuento en una tienda, ¿por dónde empiezo? ¿Qué tendría que demostrar y en qué momento lo haría si ya trabajo con TDD?

Hay un [ejemplo en la documentación de AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md#example) que ayuda a entender la duda. Es una función que suma números. Al final del ejemplo se demuestra que al sumar 7, 8 y 9 se obtiene 24. Hasta ahí, se parece bastante a una prueba que podría haber escrito yo. Lo interesante ocurre unas líneas antes.

Los números están en una colección en la que el orden es irrelevante. Es decir, si intercambio el 7 y el 8, sigo teniendo la misma colección. Y si es la misma colección, ¿cómo justifico que mi función vaya a devolver el mismo resultado por mucho que cambie el orden en el que recibe los números?

Podría añadir otra prueba con el 8 delante. Incluso podría probar las seis maneras de ordenar esos tres números. En AnTT, quien escribe la función tiene que justificar el intercambio para **dos números naturales cualesquiera y sea cual sea el resto de la colección**.

Si llamamos `x` e `y` a esos dos números y `s` a la suma del resto, lo que hay que demostrar es que `x + (y + s) = y + (x + s)`. Basta con agrupar los dos primeros sumandos, intercambiarlos y volver a colocar los paréntesis. El razonamiento sirve igual si detrás quedan tres números o tres millones.

Lo que me interesó fue que esa demostración formase parte del trabajo de escribir la función. Rattle es un lenguaje experimental de sistemas que utiliza AnTT, un asistente de demostración, para expresar [qué se le exige a una función y qué garantiza a cambio](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md#contracts). A partir del código y de ese contrato, el compilador genera afirmaciones que hay que demostrar. Se llaman *obligaciones de prueba*. Algunas se resuelven automáticamente y, para las demás, hay que aportar una demostración que AnTT comprueba.

De ahí nace **Verification-Driven Engineering (VDE)**, una propuesta experimental para tomar decisiones de diseño y entrega a partir de obligaciones verificables. Una obligación describe algo que debería seguir siendo cierto, el error que lo refutaría y la evidencia que aceptaremos para un alcance concreto. Se puede aplicar a una función, un servicio o un cambio asistido por IA.

En VDE uso «obligación» en este sentido práctico, que puede incluir pruebas y otras comprobaciones. Una obligación de prueba formal, como las que genera Rattle, exige una demostración dentro de un sistema lógico.

Quiero averiguar qué parte de esa forma de razonar puedo incorporar a mis proyectos en JavaScript, TypeScript, Python y Rust, cómo encaja con DDD y TDD y qué cambia cuando delego parte del trabajo en un agente de IA.

## ¿Debería costar lo mismo una cesta si cambio el orden de los productos?

Imagina que en una librería tenemos una oferta del 50 % en la segunda unidad. Añado primero un libro de 20 euros y después uno de 10. Pago 25 euros. Si los añado al revés y el descuento se aplica al segundo que entró en la cesta, pago 20.

Antes de escribir una sola prueba ya tengo algo que preguntarle a quien ha definido la oferta. Cuando dice «la segunda unidad», ¿se refiere a la segunda que añadí o a la más barata de las dos?

Aquí es donde seguiría trabajando con diseño guiado por el dominio (*Domain-Driven Design*, DDD). Si la tienda aplica el descuento al libro más barato, el orden en que llegaron los libros es un detalle de la interfaz. Si premia al cliente por añadir un segundo libro, quizá necesitemos conservar ese orden incluso cuando el cliente cierre la sesión y vuelva mañana.

Supongamos que acordamos descontar la mitad del precio del libro más barato. Con [desarrollo guiado por pruebas (TDD)](https://martinfowler.com/bliki/TestDrivenDevelopment.html) escribiría primero el ejemplo en el que añado el libro de 10 euros y después el de 20. Si la tienda me cobra 20 en lugar de 25, ya tengo una prueba que falla. Corregiría el cálculo hasta que pasara y después podría refactorizarlo con ese ejemplo a mano.

La suma de AnTT me sugiere otra prueba que puedo automatizar. Genero parejas de libros con distintos precios y, para cada pareja, calculo el importe, intercambio los libros y vuelvo a calcularlo. Si los dos importes difieren, he encontrado un error. ¿Podría entonces ahorrarme la prueba de los 25 euros?

Si mañana borro el descuento por accidente, la tienda me cobrará 30 euros en los dos órdenes. **La propiedad seguirá cumpliéndose.** Incluso si consiguiera demostrarla matemáticamente para todos los precios posibles, seguiría sin saber si a alguien le han aplicado la oferta.

Por eso me interesa conservar las dos comprobaciones. El ejemplo fija cuánto debe pagar el cliente en una compra concreta. La propiedad me permite buscar otras compras en las que el orden influya en el precio.

Aquí está el límite de lo que acabo de trasladar de AnTT a mi trabajo diario. He aprovechado la idea de preguntarme qué debería mantenerse al intercambiar dos elementos. Al ejecutar las pruebas sólo sé lo que pasó con las parejas de libros que generé. Y aunque llegara a demostrar la propiedad para todas, seguiría dependiendo de haber entendido bien la oferta. El [modelo de confianza de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) también deja en manos de quien revisa el contrato comprobar que expresa lo que se quería pedir.

## Qué le pediría a un agente de IA antes de dejarle implementar el cambio

En mis primeras notas llamé al experimento *Verification-Driven Agentic Engineering*. Me interesaba especialmente qué ocurría cuando el mismo agente podía interpretar «segunda unidad», implementar el descuento y escribir todas las pruebas. Si entendía que debía descontar el segundo libro añadido, podía entregarme una solución perfectamente coherente con su interpretación.

En una sesión de programación agéntica, probaría a empezar con este encargo.

> La oferta descuenta la mitad del precio del libro más barato. Si añado uno de 10 euros y después uno de 20, debo pagar 25. Antes de tocar el código de la tienda, busca una forma equivocada de calcular el descuento que pase esa prueba. Escribe otra que descubra el error y ejecuta las dos contra tu versión defectuosa.

Una solución que descuente siempre el primer libro pasaría la prueba de los 25 euros. Al invertir el orden cobraría 20. Puedo revisar ese fallo, decidir si la prueba protege la regla que acordamos y pedirle al agente que corrija el cálculo manteniendo las dos pruebas. Si para terminar necesita cambiar lo que significa «segunda unidad», quiero volver a discutirlo con la tienda.

Acabé quitando *Agentic* del nombre porque me puedo equivocar exactamente igual programando yo solo. Lo que quiero averiguar con VDE es si hacerme esas preguntas a tiempo cambia alguna de las decisiones que tomo al diseñar software. De momento es un experimento.

## Qué pasa cuando la función que quiero verificar depende de otro sistema

Sigamos con la misma compra. La tienda calcula bien los 25 euros y ahora me pide que evite los cobros duplicados. Desactivo el botón de pago después del primer clic y escribo una prueba que hace doble clic y comprueba que sólo sale una petición.

Imagina que el proveedor acepta el cobro, pero la respuesta se pierde por el camino. El cliente recarga la página y vuelve a intentarlo. El proveedor reconoce los reintentos siempre que reciba el mismo identificador que la primera vez. ¿Quién se encarga de que ese identificador siga existiendo después de recargar la página?

Si cada pulsación genera uno nuevo, el proveedor puede cumplir su contrato al pie de la letra y cobrar dos veces. Ahora tengo que seguir una condición que daba por supuesta hasta el lugar de mi aplicación donde alguien se hace responsable de cumplirla.

Al revisar el cambio del botón me quedan tres dudas. Cada una me llevaría a hacer un trabajo diferente.

**Todavía podemos estar en desacuerdo sobre el requisito.** Dos compras del mismo producto, por el mismo importe y con un minuto de diferencia pueden ser un reintento o dos pedidos legítimos. ¿Qué distingue una intención de compra de otra? Si la tienda y yo respondemos de forma distinta, puedo pasar días perfeccionando una prueba que protege la regla equivocada.

**Podemos estar mirando en el sitio equivocado.** El navegador cuenta peticiones. La tienda cuenta pedidos. El proveedor registra cargos. Si quiero saber cuánto dinero se ha cobrado, necesito contrastar el pedido con los cargos que aceptó el proveedor. Mirar otra vez el estado del botón me aporta muy poco.

**La prueba puede haber dejado de representar el sistema.** Imagina que ayer sólo se podía reintentar desde la página de pago y hoy un proceso en segundo plano recupera pedidos pendientes. La prueba de doble clic sigue siendo útil. Lo que ha cambiado es la conclusión que puedo sacar de ella sobre todas las vías de cobro.

Si en los tres casos escribo «faltan pruebas» en la revisión, le dejo al siguiente ingeniero la parte difícil de la decisión.

## Qué había antes de VDE

Mientras preparaba estas notas encontré un antecedente incluso para el nombre. Fabrice Kordon y Yann Thierry-Mieg ya empleaban *Verification Driven Engineering* en [un trabajo sobre la verificación de modelos de comportamiento en UML](https://www.lip6.fr/fabrice.kordon/pdf/2010-frommonterey08.pdf). Les interesaba detectar defectos en los modelos que después servían para construir el sistema. Si una decisión equivocada se propaga desde el modelo al código y a las pruebas, es fácil que ambos coincidan.

Si has trabajado con [diseño por contrato](https://www.eiffel.org/doc/eiffel/ET-_Design_by_Contract_%28tm%29%2C_Assertions_and_Exceptions), te resultará familiar ese reparto de responsabilidades entre el proveedor y la tienda. Y la idea de calcular dos veces el precio y comparar los resultados tiene su propia historia en las [pruebas metamórficas](https://doi.org/10.1145/3143561).

Las [pruebas de mutación](https://stryker-mutator.io/docs/) permiten invertir la pregunta. Si introduzco un error deliberado en el programa, ¿alguna prueba se da cuenta? Y el [problema del oráculo](https://web.eecs.umich.edu/~weimerw/2021-481F/readings/testoracles.pdf) me obliga a pensar de dónde sale la respuesta que voy a dar por buena. Si el mismo cálculo produce el importe del cobro y el importe esperado en la prueba, un error en ese cálculo puede cambiar ambos a la vez.

## Qué quiero poner a prueba con esta serie

¿Qué cambiaría mañana en mi forma de trabajar si quisiera probar la idea con el equipo? Para el pago, empezaría por acordar cómo vamos a distinguir un reintento seguro de otro que podría costarle al cliente 25 euros de más. Dejaría esto escrito en la propia tarea.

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

En las siguientes entregas iremos desde una función que reparte trabajo hasta una interfaz que recibe respuestas desordenadas, las acciones de una máquina virtual y los reintentos de una tienda. También veremos qué ocurre cuando un agente puede modificar tanto el código como las pruebas que usamos para evaluarlo. Al final propondré cómo comparar el coste y los resultados con la forma de trabajar que ya tenga un equipo.

El siguiente problema que vamos a encontrar es que, a veces, ni siquiera probar todas las entradas nos saca de dudas. Basta con pedirle a un proceso que recoja como máximo tres trabajos y ver qué ocurre cuando decide no recoger ninguno.

---

**VDE en pruebas · 01 de 10**
