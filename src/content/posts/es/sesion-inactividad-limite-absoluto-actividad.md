---
id: P026-SESSION-TIMEOUTS
title: 'Una sesión activa no tiene por qué durar para siempre'
published: 2026-12-08T04:00:00Z
locale: es
translationKey: session-idle-absolute-activity
slug: sesion-inactividad-limite-absoluto-actividad
draft: true
status: draft
level: intermedio
prerequisites: [P026]
description: 'Compara expiración por inactividad y duración máxima de sesión, y analiza cómo afecta el tráfico de fondo.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [sesiones, autenticacion, seguridad, expiracion]
---

Una persona deja una aplicación abierta. La interfaz sigue haciendo consultas periódicas, así que el servidor observa una petición cada pocos minutos. Si cada petición renueva la sesión, el contador de inactividad puede avanzar indefinidamente aunque nadie esté delante de la pantalla.

La [sesión del artículo anterior](/posts/sesiones-web-cookies-identidad) tiene una caducidad absoluta y no la prolonga al consultar `/me`. Ahora vamos a comparar esa regla con un plazo deslizante de inactividad y con la decisión de qué actividad cuenta para renovarlo.

## Dos plazos responden a preguntas diferentes

El límite de **inactividad** vence tras un tiempo sin actividad que la política considere válida. La **duración máxima** limita la vida de la sesión desde su inicio o desde la reautenticación que corresponda a la política. Si se aplican ambas, la primera que vence determina cuándo deja de aceptarse la sesión.

Para un ejemplo didáctico usamos cinco minutos de inactividad y doce de duración máxima. El reloj comienza en cero y la sesión deja de aceptarse exactamente al alcanzar una frontera:

```text
vencimiento por inactividad = última actividad aceptada + 5
vencimiento absoluto        = inicio de sesión + 12
vencimiento efectivo        = el menor de ambos
```

Son números elegidos para entender el recorrido, no una recomendación para un producto. Si la persona realiza acciones en los minutos 3, 7 y 11, el plazo de inactividad se desplaza a 16, pero el máximo sigue en 12. Una solicitud en 12 ya no se acepta en nuestro modelo.

```text
minuto    0       3       7       11  12
          │───────●───────●────────●───X
          inicio  actividad aceptada    límite absoluto
```

El modelo evalúa el vencimiento **antes** de actualizar la actividad. Una petición que llega exactamente cinco minutos después de la última actividad no revive la sesión. Si ambos límites ya se han alcanzado al observar el siguiente evento, el modelo etiqueta el rechazo como absoluto; esa prioridad es una decisión del ejemplo, no una regla universal.

## Una petición de fondo no demuestra presencia humana

Supongamos que en el minuto 4 el navegador consulta automáticamente las notificaciones y en el minuto 6 la persona vuelve a interactuar:

| Política para la consulta automática | Límite de inactividad tras el minuto 4 | Petición de la persona en 6 |
| --- | --- | --- |
| No renueva el plazo | 5 | Rechazada por inactividad |
| Renueva el plazo | 9 | Aceptada; después se aplica también el máximo absoluto |

Ambas políticas pueden ser intencionadas. La diferencia es que la segunda mide **tráfico autenticado**, no necesariamente interacción humana. Conviene inventariar polling, pestañas abiertas, reintentos y tareas automáticas antes de prometer que «inactividad» significa ausencia de la persona.

El servidor tampoco puede deducir con certeza la presencia humana porque el cliente envíe una etiqueta como `user`. El visor usa ese tipo de evento como entrada idealizada. Una implementación real necesita definir qué señales acepta, qué operaciones renuevan el plazo y qué nivel de confianza requieren; para operaciones sensibles puede exigir reautenticación según su política. No basta con esconder un contador en la interfaz.

[Abre la simulación interactiva](/assets/interactive/sesion-plazos-actividad/explorer.html) y alterna la política de tráfico de fondo. También puedes observar la frontera exacta del minuto 5 y una sesión activa que alcanza el minuto 12. El visor no crea cookies ni contacta con un servidor.

## Comprobar y renovar es una operación sobre estado compartido

Una implementación de varias instancias necesita que todas apliquen la misma política sobre el estado de sesión. Comprobar `expiresAt`, aceptar la solicitud y actualizar la última actividad sin coordinar esas operaciones puede producir carreras con logout o con otra renovación. La solución concreta depende del almacén: una operación condicional o una transacción apropiada pueden ayudar a evitar que una actualización tardía vuelva a activar un registro revocado.

La autoridad del vencimiento debe estar en el servidor. Un contador visual puede avisar a la persona, pero la cookie o el reloj del navegador no sustituyen la comprobación de la sesión. También hay que decidir qué ocurre si el almacén no está disponible y cómo se sincronizan los relojes o se obtiene una referencia temporal coherente entre procesos.

La [guía de sesiones de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) distingue límites de inactividad y absolutos y sitúa su aplicación en el servidor. [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) describe límites de inactividad y duración total en su ámbito de identidad digital. Los valores aplicables dependen del contexto y de las obligaciones de cada sistema; este ejemplo no pretende certificar cumplimiento.

## Reautenticación y logout son eventos diferentes

Una reautenticación exitosa puede iniciar nuevos plazos si esa es la política del servicio. No basta con recibir otra petición o con que el proveedor externo mantenga una sesión previa: la aplicación debe verificar que el evento satisface sus requisitos. Una sesión local y la sesión del proveedor de identidad también pueden terminar por separado.

Cerrar sesión requiere invalidar la sesión del servidor y retirar la cookie del navegador según la implementación. Un temporizador en pantalla no demuestra que una copia de la credencial haya dejado de funcionar. El modelo de este artículo se limita a tiempos; no implementa logout, reautenticación, credenciales ni un almacén compartido.

## Reproducir los límites

[Descarga el modelo y las pruebas](/assets/laboratorios/sesion-plazos-actividad.zip) y ejecuta desde la raíz de la extracción con Node.js 22 o posterior:

```bash
node --test examples/sesion-plazos-actividad/model.test.mjs
```

Las pruebas comprueban expiración exacta, ausencia de resurrección, límite máximo pese a la actividad y las dos políticas de tráfico automático. Los instantes son números virtuales y los eventos se procesan en orden; no se usan temporizadores reales, múltiples servidores ni concurrencia. Una prueba adicional del blog comprueba que el visor utiliza el mismo código que el laboratorio.

Como ejercicio, añade una operación de reautenticación exitosa con una política explícita para reiniciar ambos plazos. Después prueba una reautenticación fallida y una solicitud simultánea de logout: tendrás que definir qué estado gana antes de escribir la implementación.

Fuentes: [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) y [NIST SP 800-63B, gestión de sesiones](https://pages.nist.gov/800-63-4/sp800-63b/session/), consultadas el 23 de diciembre de 2026.
