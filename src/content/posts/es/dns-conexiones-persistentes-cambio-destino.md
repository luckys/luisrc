---
id: P005-PERSISTENT
title: 'Cambiar DNS no mueve una conexión HTTP que ya está abierta'
published: 2026-12-06T15:30:00Z
locale: es
translationKey: dns-persistent-connections-address-change
slug: dns-conexiones-persistentes-cambio-destino
draft: true
status: draft
level: intermedio
prerequisites: [P005, P008]
description: 'Observa dos conexiones HTTP locales y distingue el tiempo de caché DNS de la vida de un socket ya conectado.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes'
tags: [redes, dns, http, despliegues]
---

Un equipo cambia la dirección asociada a un servicio y espera que todos sus clientes empiecen a usar el servidor nuevo. Algunos siguen enviando peticiones al anterior aunque ya podrían resolver el nombre de otra forma. Una posible causa es una conexión persistente establecida antes del cambio.

La entrega sobre [DNS, IP y rutas](/posts/internet-ip-routing-nat-dns) separa resolución y conectividad. Aquí añadimos otra distinción: **obtener una dirección para una conexión nueva** y **reutilizar un socket que ya tiene un destino** son operaciones diferentes.

## Tres peticiones y dos conexiones

El [laboratorio](/assets/laboratorios/dns-conexion-persistente.zip) inicia dos servidores HTTP/1.1 en loopback: A en `127.0.0.1` y B en `127.0.0.2`, usando el mismo puerto local. Una función sustituye al resolver y devuelve primero la dirección de A y después la de B. El cliente fija la cabecera `Host` a `service.example.test` en las tres peticiones.

```text
resolver simulado → A → conexión 1 ──→ petición 1: A
resolver cambia   → B     conexión 1 ──→ petición 2: A
                          conexión 2 ──→ petición 3: B
```

En Linux 7.0.0-44 y Python 3.12.3, el resultado fue `A, A, B`. La prueba también comprobó que las dos primeras peticiones usaron el mismo endpoint local del socket y que la función de resolución se consultó solo al crear cada conexión.

<iframe src="/assets/interactive/dns-conexion-persistente/explorer.html" title="Destino de tres peticiones con una conexión reutilizada y otra nueva" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/dns-conexion-persistente/explorer.html). Muestra resultados archivados; no realiza peticiones desde el navegador.

Este caso usa **un resolver simulado**, no un servidor DNS, no mide cachés ni hace esperar un TTL. El cliente conecta explícitamente a las IP seleccionadas; `Host` conserva el nombre lógico para el servidor HTTP. Las dos IP son locales al experimento y no representan tráfico por Internet.

## Qué significa el TTL y qué no hace

El TTL de un registro DNS limita, según las reglas aplicables, cuánto tiempo puede conservarse esa información en caché antes de volver a consultar. No es un temporizador que cierre sockets abiertos. Las cachés y resolutores reales pueden introducir capas y comportamientos adicionales, por lo que un cambio tampoco se observa necesariamente en todos los clientes a la vez. Consulta el formato de registros en [RFC 1035](https://www.rfc-editor.org/rfc/rfc1035.html#section-3.2.1) y las reglas de caché de tu infraestructura.

La segunda petición del laboratorio no solicita una dirección nueva: reutiliza la conexión a A. La tercera crea otra y consulta la función simulada, que devuelve B. En HTTP/1.1, una conexión persistente permite intercambiar varias peticiones; el cliente debe leer la respuesta completa para reutilizarla correctamente, como especifica [RFC 9112](https://www.rfc-editor.org/rfc/rfc9112.html#name-persistence).

Una implementación de cliente puede tener un pool con sus propias políticas, cerrar conexiones por inactividad, resolver en distintos momentos o volver a conectar tras un fallo. El experimento muestra una secuencia controlada, no establece cómo se comportan todos los clientes ni promete cuánto tiempo permanecerá una conexión abierta.

## Qué cambia en un despliegue

Si vas a retirar A, comprueba los tiempos de caché y de vida de conexión de los clientes y componentes intermedios que controlas. Mantén una ventana de convivencia y observa qué destino recibe tráfico antes de apagarlo. Para un balanceador o proxy, hay que analizar además las conexiones de cada tramo: la conexión del cliente al balanceador y la del balanceador al backend pueden tener vidas independientes.

Cerrar una conexión puede provocar errores o reintentos. Antes de forzar esa transición, considera qué peticiones pueden repetirse y cómo se reconcilian efectos si no se conoce el resultado. Un TTL pequeño tampoco sustituye health checks, drenaje ni una estrategia de retirada. Este laboratorio usa HTTP sin cifrado en loopback y no prueba TLS, balanceadores, fallos ni reintentos.

## Reproducir

Con Python 3 en Linux, desde la raíz del blog:

```bash
python3 examples/dns-conexion-persistente/run.py
python3 -m unittest discover -s examples/dns-conexion-persistente -v
```

El entorno debe permitir escuchar en `127.0.0.1` y `127.0.0.2` en un mismo puerto efímero. Los servidores solo escuchan en loopback y se cierran al terminar. La prueba comprueba respuestas, reutilización del socket, consultas simuladas y cabecera `Host`; no verifica comportamiento de resolutores externos.

**Ejercicio:** cierra la primera conexión después de la primera petición. Abre otra con la nueva dirección simulada y verifica que la siguiente respuesta proviene de B. Explica qué parte del cambio depende de una conexión nueva y cuál dependería, en una aplicación real, de la política de resolución y caché.

## Referencias

Consultadas el 21 de diciembre de 2026: [RFC 9112: conexiones persistentes HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html#name-persistence) y [RFC 1035: formato y TTL de registros DNS](https://www.rfc-editor.org/rfc/rfc1035.html#section-3.2.1).
