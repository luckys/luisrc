---
id: VDE-04
title: "Cómo comprobar qué acciones debe mostrar una interfaz con un ejemplo de OpenNebula"
published: 2026-12-23T12:04:00Z
locale: es
translationKey: vde-04
slug: verificar-interfaz-permisos-opennebula
draft: true
status: draft
description: "Una pantalla vacía pasa las pruebas de permisos. Exploramos 48 combinaciones y seguimos una acción de máquina virtual de Sunstone al servidor."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, frontend, opennebula, javascript]
---

Una máquina virtual está esperando a que el planificador elija dónde ejecutarla. Antes de que arranque, necesitas retenerla para revisar la configuración. Abres el menú de acciones y la opción ha desaparecido.

La prueba del componente recorre todos los botones que hay en pantalla y comprueba que tienes permiso para utilizarlos. Pasa incluso si el menú está completamente vacío.

Hay dos preguntas que me interesa separar al revisar esa interfaz. ¿Puede el usuario ver una acción que no debería aparecer? ¿Puede dejar de ver una que necesita para trabajar? Es fácil escribir una buena prueba para la primera y olvidarse de la segunda.

Para esta entrega del experimento **VDE** he tomado como referencia el código público de OpenNebula 7.4. Vamos a seguir una acción desde la interfaz hasta el servidor y a construir un ejemplo reducido que puedas ejecutar sin instalar una nube. El menú vacío es un defecto que introduciremos en el ejemplo para probar nuestro criterio.

## Qué necesita saber la pantalla para ofrecer una acción

Una **máquina virtual** (VM) es un ordenador definido por software que utiliza recursos de una máquina física. Al solicitar una VM en una nube, el sistema tiene que decidir en qué equipo ejecutarla y preparar los recursos necesarios. Durante esa espera podemos querer evitar que se inicie.

En el [ciclo de vida de una VM en OpenNebula](https://docs.opennebula.io/7.4/product/operation_references/configuration_references/vm_states/) nos interesan dos estados. En `PENDING` la máquina está pendiente de planificación. En `HOLD` se mantiene retenida. La acción `hold` permite retenerla y `release` permite que vuelva a ser candidata a planificación. Liberarla todavía deja trabajo pendiente antes de poder conectarnos a ella.

Sunstone es la interfaz web desde la que el usuario gestiona, entre otras cosas, esas máquinas. En el árbol de FireEdge encontramos parte del código que prepara las acciones de la vista. Para entender una decisión concreta conviene seguir los datos en lugar de empezar por el botón.

1. ¿Qué máquinas están seleccionadas y qué estado conocemos de cada una?
2. ¿Tiene sentido esa operación para ese estado y ese hipervisor, el software que gestiona las máquinas virtuales?
3. ¿Está habilitada en la vista y debe ofrecerse a ese usuario?
4. Cuando llega la petición, ¿sigue siendo posible ejecutarla en el servidor?

<a href="/assets/visuals/vde/verificar-interfaz-permisos-opennebula.svg"><img src="/assets/visuals/vde/verificar-interfaz-permisos-opennebula.svg" width="880" height="510" loading="lazy" alt="La vista decide qué ofrecer con la instantánea disponible. El servidor evalúa la petición con su estado actual. Una respuesta obliga a reconciliar la vista." style="max-width:100%;height:auto" /></a>

La distinción entre las dos últimas preguntas importa incluso si el programa funciona perfectamente. Mientras tienes abierto el menú, otra persona puede retener la máquina. En el momento del clic, estarás pidiendo retener una VM que ya está retenida.

## Leer el código desde una acción concreta

Para que puedas seguir el recorrido aunque el proyecto evolucione, los enlaces apuntan a la revisión `a6bd64d` del repositorio de OpenNebula.

Comenzaría por las [definiciones de las acciones](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/resources/VirtualMachine/Actions/definitions.js#L326). Localiza `hold` y `release`. Una cosa es decidir qué acción debe aparecer y otra construir la petición con el identificador de la máquina seleccionada. Un test puede acertar con el texto del botón y pasar por alto que el usuario va a modificar otra VM.

Después abriría [`isVmAvailableAction`](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/models/VirtualMachine/general.js#L393). La función admite una máquina o una colección y utiliza `every` para evaluar la selección. Consulta las [tablas de estados por hipervisor](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/fireedge/src/modules/constants/vm.js#L712). Si la VM está en `ACTIVE`, también puede importar `LCM_STATE`, que detalla la fase del ciclo de vida.

Hay dos listas vacías con significados diferentes en este recorrido. Una lista de estados permitidos de longitud cero recibe un tratamiento explícito en el selector. Una selección vacía de máquinas afecta a la semántica de `every`. Para saber si la segunda situación puede producir una acción visible habría que revisar también al llamador. Leer esa línea aislada sería insuficiente para atribuir un fallo a Sunstone.

En el servidor, [`DispatchManager::hold` y `DispatchManager::release`](https://github.com/OpenNebula/one/blob/a6bd64d67792c353cc5f51ec808226f507775863/src/dm/DispatchManagerActions.cc#L506) vuelven a considerar el estado. Al liberar la máquina se recalculan requisitos automáticos. Incluso la ruta de error merece atención, porque puede actualizarse el objeto. Si escribiéramos una prueba que exigiese que cualquier error dejase todos los campos intactos, podríamos estar imponiendo una regla que el sistema nunca prometió.

## La comprobación que acepta una pantalla vacía

Reducimos el problema a una máquina, dos acciones y tres estados. El tercero, `UNKNOWN`, representa información que nuestro ejemplo todavía no sabe interpretar. Elegimos ocultar ambas acciones en ese caso. La vista recibe una lista de permisos ya calculados y una lista de acciones habilitadas. Es una política didáctica.

En `actions.mjs` el selector queda así.

```javascript
function visible({ state, permitted, enabled }) {
  const candidates = []
  if (state === 'PENDING') candidates.push('hold')
  if (state === 'HOLD') candidates.push('release')
  return candidates.filter(action => permitted.includes(action) && enabled.includes(action))
}
```

Supón que `required` contiene las acciones esperadas y `actual` las que devuelve el programa. La expresión `actual.every(action => required.includes(action))` comprueba que cada acción visible está permitida. Si `actual` está vacía, [`every` devuelve verdadero](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/every). No ha encontrado ningún elemento que contradiga la condición. En lógica se conoce como **verdad vacía**.

Para comprobar que el menú es completo también hay que recorrer el camino inverso. Cada acción esperada debe encontrarse entre las visibles. Y si un error de composición añade el mismo botón dos veces, los dos recorridos seguirán dando verdadero. Para detectar ese tercer fallo comparamos el tamaño de la lista con el de un conjunto construido a partir de ella.

<iframe src="/assets/interactive/vde/index.html?lab=4" title="Prueba los permisos de una máquina virtual" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Cuándo merece la pena recorrer todas las combinaciones

Con dos acciones tenemos cuatro listas posibles para los permisos. Podemos permitir ninguna, sólo retener, sólo liberar o ambas. Hay otras cuatro posibilidades para la configuración de la vista y tres estados. El espacio contiene `3 × 4 × 4 = 48` combinaciones.

Podríamos escribir ejemplos sueltos para el comportamiento más habitual. Aquí cuesta poco enumerar todas las entradas y eso nos obliga a decidir qué esperamos cuando, por ejemplo, alguien habilita una acción en la vista pero carece del permiso correspondiente.

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-04/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Para este laboratorio basta con Node.js.

```bash
node actions.mjs
```

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Una acción atraviesa varias decisiones" tabindex="0">

| Variante del selector | Casos con acción indebida | Casos con acción ausente |
|---|---|---|
| Selector del ejemplo | 0 | 0 |
| Devuelve siempre una lista vacía | 0 | 8 |
| Ignora los permisos | 8 | 0 |

</div>

Podemos explicar el ocho sin ejecutar el programa. En `PENDING` hay dos listas de permisos que incluyen `hold` y dos configuraciones de vista que también la incluyen. Son cuatro casos en los que debe aparecer. En `HOLD` tenemos otros cuatro para `release`. Un único error puede producir ocho discrepancias. Contarlas como ocho defectos independientes exageraría el resultado.

El laboratorio calcula las expectativas mediante una tabla escrita aparte. En la fila `-h-h`, las columnas corresponden a ninguna acción habilitada, sólo retener, sólo liberar y ambas. La letra marca dónde debe aparecer `hold`. Esa tabla permite revisar la política sin depender de la misma función que queremos evaluar. Si hemos interpretado mal lo que significa un permiso, el error puede estar en los dos sitios.

## Laboratorio de frontend · Una acción desaparece mientras la usas

La VM 42 comienza en `PENDING`. Con el permiso marcado, busca **Retener** usando el teclado. El selector defectuoso oculta el botón incluso en ese caso. Activa la corrección. Quita y devuelve el permiso para comprobar que la acción desaparece y vuelve a estar disponible.

<iframe src="/assets/interactive/vde/frontend.html?case=actions&amp;lang=es" title="Permisos, estado y foco del teclado" loading="lazy" width="100%" height="625" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Ahora pulsa **Retener desde otra sesión**. El servicio simulado pasa a `HOLD`, pero dejamos en pantalla la instantánea anterior. Activa **Retener** con Enter. El servicio rechaza la petición, la interfaz muestra el estado actualizado y el foco vuelve al control de permiso. Si simplemente eliminásemos el botón enfocado, el usuario podría perder su posición en la navegación.

Reinicia y repite sin la segunda sesión. La VM termina en `HOLD` en ambos recorridos. Sólo observando la respuesta puedes distinguir una transición aceptada de una vista que se recupera de un rechazo. Lo comprobamos en un componente didáctico local.

Compara los [manejadores del componente](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.js) con las [comprobaciones del navegador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/verification-driven-engineering/frontend.test.mjs). Con Chromium instalado a través de Playwright, ejecuta el ejercicio desde la carpeta del laboratorio.

```bash
node --test --test-name-pattern=actions frontend.test.mjs
```

## Qué comprobaría antes de proponer un cambio real

Empezaría por una prueba de integración que controle el orden de dos lecturas. Una devuelve una VM en `PENDING` y otra la misma máquina en `HOLD`. Haría que terminase primero la segunda. Necesitaría averiguar qué información permite a esa ruta identificar una respuesta obsoleta. El [contrato de revisiones del artículo anterior](/posts/requisitos-contratos-verificables) es una opción de diseño que habría que contrastar con la API disponible.

Después observaría la pantalla mediante el nombre accesible de la acción y activaría el control con teclado. Comprobaría qué identificador se envía. Por último, provocaría un cambio de estado en el servidor entre la lectura y el clic. La respuesta debería permitir al usuario entender qué ha ocurrido y recuperar una vista coherente. La autorización del servidor requiere sus propias pruebas, incluso cuando la acción está oculta.

El laboratorio local sólo cubre el selector reducido. Estas pruebas de integración quedan como propuesta para un entorno de desarrollo de OpenNebula.

Te dejo una ampliación que no requiere ese entorno. Permite seleccionar dos VM y decide qué hacer cuando una esté pendiente y la otra retenida. ¿Prefieres ocultar la operación, deshabilitarla con una explicación o permitir que se aplique a una parte de la selección? Escribe primero qué verá el usuario y cuántas peticiones podrá generar. Después prueba también la selección vacía. Acabas de encontrar dos decisiones de producto que un recorrido con `every` no puede tomar por ti.

---

**VDE en pruebas · 04 de 10**

Anterior · [Cómo convertir un requisito ambiguo en un contrato verificable](/posts/requisitos-contratos-verificables)

Siguiente · [Dos clientes compran la última unidad y el inventario nunca es negativo](/posts/inventario-concurrencia-ultima-unidad)
