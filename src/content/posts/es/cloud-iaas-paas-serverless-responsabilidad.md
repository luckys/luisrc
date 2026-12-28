---
id: "P064"
title: "IaaS, PaaS y serverless: qué trabajo delegas y qué sigue siendo tuyo"
published: "2026-10-25T14:00:00Z"
locale: "es"
translationKey: "aws-foundations-p064"
slug: "cloud-iaas-paas-serverless-responsabilidad"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P005", "P062"]
description: "Cómo elegir un nivel de gestión sin confundir cloud con ausencia de operación. Ejemplos, decisiones y límites de un laboratorio verificable."
author: "Luis Ramírez Calle"
series: "AWS: elegir servicios y hacer explícitas sus responsabilidades"
tags: ["aws", "cloud", "arquitectura", "backend"]
---

La API está lista para desplegarse y aparecen tres propuestas: una máquina virtual, un servicio de containers o una función. Las tres pueden ejecutar código. Lo que cambia es quién mantiene cada capa, cómo se obtiene capacidad y qué ocurre cuando algo falla.

Esta serie está pensada para quien ya ha trabajado con una API y [Docker](/posts/docker-images-containers-entorno-reproducible), pero necesita entender las decisiones detrás de los nombres de **AWS**. Usaremos un catálogo ficticio que devuelve un producto por identificador. Mantener el problema pequeño permite comparar servicios sin cambiar de aplicación en cada artículo.

## IaaS, PaaS y serverless describen cuánto gestionas

Con **IaaS**, como una máquina virtual **EC2**, eliges una capacidad y administras el sistema operativo invitado y la aplicación. AWS mantiene la infraestructura física; tu equipo decide cómo instala, actualiza, supervisa y recupera el servicio.

En una **PaaS** delegas más trabajo de plataforma. Entregas una aplicación con un contrato de ejecución y el proveedor se ocupa de parte de su despliegue y operación. No es una frontera universal: conviene mirar qué hace cada producto, porque dos plataformas pueden repartir las responsabilidades de forma distinta.

**Serverless** describe servicios donde no administras los servidores que ejecutan tu carga. En **Lambda**, por ejemplo, trabajas con funciones e invocaciones. Eso no significa que desaparezcan los límites, los servidores o la necesidad de operar la aplicación. **Fargate** también permite ejecutar containers sin mantener sus hosts; su unidad de capacidad y facturación es diferente.

La responsabilidad sobre los datos, la autorización y las decisiones de la aplicación permanece en el equipo. El [modelo de responsabilidad compartida de AWS](https://aws.amazon.com/compliance/shared-responsibility-model/) ayuda a identificar esa frontera. No convierte una configuración insegura en segura por haber elegido un servicio gestionado.

## Región y Availability Zone son decisiones de diseño

Una **Region** agrupa infraestructura de una ubicación geográfica. Dentro hay **Availability Zones**, o **AZ**, separadas para reducir fallos compartidos. Elegir región afecta a la proximidad de usuarios y datos, a requisitos de residencia, disponibilidad de servicios y precios.

Distribuir dos procesos entre dos AZ reduce una dependencia de ubicación. Para afirmar que el servicio resiste la pérdida de una zona también hay que comprobar capacidad restante, rutas, datos y recuperación. Dos casillas en un diagrama no prueban ese comportamiento.

En nuestro ejercicio fijamos **us-east-1**, USD y dos AZ para el diseño ECS. No asumimos que sea la región adecuada para cualquier proyecto. La fijamos para no mezclar tarifas ni comparar arquitecturas que cambian de ubicación sin avisar.

## Una misma lectura permite comparar dos diseños

La API ofrece `GET /catalogue/book-1`. La lógica de lectura se comparte entre un servidor HTTP y un adaptador de evento Lambda. Si el producto existe devuelve `200`; si falta, `404`; un método no permitido devuelve `405`; un fallo de la dependencia produce `503`.

El diseño A propone **API Gateway HTTP API → Lambda → DynamoDB**. El diseño B propone **Application Load Balancer → ECS Fargate → DynamoDB**, con tasks privadas. La persistencia propuesta es la misma para separar la elección de compute de un cambio de base de datos.

<img src="/assets/visuals/aws-foundations/P064.svg" alt="La petición de catálogo puede atenderse con HTTP API y Lambda o con ALB y ECS Fargate. Ambos diseños proponen DynamoDB por clave; la capacidad y la operación deben verificarse por separado." width="284" height="829" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/aws-foundations/P064.svg).

Los diseños son documentos, no despliegues ejecutados. El laboratorio verifica que ambos adaptadores locales conservan los cuatro resultados de la API. No mide tiempos de Lambda, no arranca Fargate y no consulta DynamoDB.

Esta separación permite hacer preguntas distintas: ¿el código conserva el contrato?, ¿la red permite arrancarlo?, ¿cuánta capacidad necesita?, ¿qué partidas se facturan? Aprobar una de ellas no responde automáticamente a las demás.

## La misma carga no implica la misma capacidad

Supongamos que, durante un intervalo estable, llegan **100 lecturas por segundo** y cada invocación tarda **200 ms de media**. Si contamos solo el tiempo de ejecución de la función, hay unas `100 × 0,2 = 20` invocaciones simultáneas de media. Es una aplicación de la relación entre tasa, tiempo y trabajo en curso: no describe el pico, no es un percentil y no dimensiona por sí sola el servicio. Si la dependencia tarda más, la concurrencia también crece aunque no aumente la tasa de llegada.

En el diseño de **HTTP API con Lambda Event Functions de ejecución predeterminada**, cada invocación simultánea ocupa un entorno de ejecución; un entorno reutilizado puede atender otra cuando termina la anterior. La concurrencia disponible y la velocidad de escalado tienen límites distintos. Además, una inicialización puede añadir latencia. AWS también ofrece otros tipos de función y opciones de ejecución con reglas diferentes, por lo que esta comparación no debe extenderse a todos los modos de Lambda. Consulta [cómo escala una Lambda Event Function](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).

En **ECS sobre Fargate**, cada task ejecuta el servidor y puede atender varias peticiones a la vez. No sabemos cuántas caben con una latencia aceptable solo a partir de la CPU o de los 20 trabajos en curso: depende del código, los recursos, la contención y las dependencias. El escalado del servicio ajusta el número deseado de tasks a partir de métricas y políticas; pedir más tasks no equivale a tenerlas listas inmediatamente. La [guía de autoescalado de ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/capacity-autoscaling-best-practice.html) explica por qué la métrica elegida debe reflejar la carga.

| Pregunta para la guardia | HTTP API + Lambda | ALB + ECS Fargate |
| --- | --- | --- |
| ¿Qué unidad crece? | Entornos de ejecución para invocaciones concurrentes, sujetos a cuotas y ritmo de escalado. | Tasks deseadas según la política; cada task comparte recursos entre peticiones. |
| ¿Qué observar durante un pico? | Invocaciones, duración, concurrencia, rechazos y latencia de extremo a extremo. | Peticiones por task, latencia, errores, utilización, tasks deseadas frente a sanas y tiempo de arranque. |
| ¿Qué puede proteger la dependencia? | Acotar la concurrencia de la función y revisar el comportamiento de la integración al alcanzar el límite. | Acotar tasks y concurrencia por task, controlar conexiones y rechazar o limitar trabajo antes de saturar la dependencia. |
| ¿Qué falta medir? | Distribución de duración, inicializaciones, cuotas reales y efecto de los picos. | Capacidad por task bajo carga, tiempo hasta estar sana y comportamiento al perder capacidad. |

Una concurrencia reservada en Lambda puede ayudar a limitar la presión de una función sobre una dependencia, pero también puede provocar rechazos cuando se alcanza; su efecto observable depende de la integración. En ECS, limitar el número de tasks tampoco basta si cada una abre conexiones sin límite. En ambos casos hay que elegir un presupuesto para la dependencia, probar qué sucede al agotarlo y acordar cómo responde el cliente. Véanse [controles de concurrencia y tratamiento de errores](https://docs.aws.amazon.com/wellarchitected/latest/serverless-applications-lens/rel-foundations.html) y [reintentos y backpressure](/posts/retries-deadlines-backoff-backpressure).

Por ejemplo, si una base de datos admite un presupuesto de 80 conexiones para esta API, cuatro tasks con un pool máximo de 20 agotan ese presupuesto en el peor caso, antes de contar tareas de mantenimiento u otros consumidores. No significa que las cuatro abran siempre 20 ni que 80 sea una configuración segura: durante un despliegue pueden coexistir versiones, y hay que reservar margen y medir. Para DynamoDB, usado en el diseño del catálogo, el límite relevante no es un pool de conexiones SQL: hay que examinar su capacidad, patrón de partición y rechazos por limitación. Cambiar de base de datos cambia también la pregunta operacional.

El laboratorio no reproduce este cálculo ni genera un pico contra AWS. Para elegir una arquitectura, diseñaría una prueba con carga sostenida y ráfagas, mediría la distribución de latencias y errores de extremo a extremo y registraría cuotas, configuración, duración y capacidad observada. Después repetiría con la dependencia degradada y con una zona indisponible, en un entorno autorizado y con límites de coste. Hasta entonces, los 20 trabajos simultáneos son una hipótesis de partida, no una recomendación de dimensionamiento.

## El coste operacional incluye trabajo y riesgo

Una máquina virtual exige gestionar su sistema operativo, además del proceso. Fargate elimina la gestión del host, pero conservas la image, sus dependencias, el servicio, la red y su capacidad. Lambda cambia el empaquetado y la ejecución, pero sigues decidiendo timeouts, permisos, concurrencia y tratamiento de errores.

No vamos a inventar una cifra de horas de ingeniería para convertir esa diferencia en dinero. Un equipo con operación EC2 automatizada parte de una situación distinta de otro que tendría que construirla. La comparación debe registrar qué tareas existen, quién las asume y qué evidencia falta.

Por el mismo motivo, una factura menor de compute puede ser una mala compensación si obliga a adaptar un proceso largo a un modelo que no encaja. También puede ocurrir lo contrario: mantener máquinas para una tarea ocasional añade trabajo que no mejora el producto.

## Código completo y pruebas

El [laboratorio AWS foundations](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/aws-foundations/README.md) incluye los dos diseños, tarifas archivadas, escenarios y tests. Para reproducirlo:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm --dir packages/aws-foundations install --ignore-workspace --ignore-scripts --frozen-lockfile
(cd packages/aws-foundations && node --test tests/*.test.mjs)
(cd packages/aws-foundations && node scripts/exercise.mjs)
(cd packages/aws-foundations && node scripts/verify.mjs)
```

`exercise` ejecuta HTTP loopback real y calcula los escenarios. `verify` revisa la captura y sus hashes sin llamar a AWS. La descarga explícita de tarifas usa catálogos públicos; no necesitas credenciales ni crear recursos facturables.

## Garantías y límites

Hay evidencia local de cuatro respuestas equivalentes y un modelo de coste trazable. No hay un despliegue cloud, pruebas de failover o capacidad equivalente demostrada. Las estimaciones son subtotales, no una factura completa ni el **TCO**, el coste total de propiedad.

## Ejercicio: repartir una guardia antes de elegir compute

Escribe quién actuaría si caduca un certificado, se agota una conexión a DB o una versión devuelve precios incorrectos. Repite la lista para EC2, Fargate y Lambda. Marca qué tarea elimina el proveedor y cuál solo cambia de herramienta. Continúa con [IAM y roles](/posts/aws-iam-roles-politicas-permisos) para acotar lo que podrá hacer cada servicio.

## Referencias

Fuentes oficiales consultadas el 25 de octubre de 2026:

- [Responsabilidad compartida en AWS](https://aws.amazon.com/compliance/shared-responsibility-model/).
- [Regiones y zonas de disponibilidad](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions-availability-zones.html).
- [Task definitions de ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definitions.html).
- [Concurrencia y escalado de Lambda Event Functions](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).
- [Elección de métricas para escalar un servicio ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/capacity-autoscaling-best-practice.html).
- [Fiabilidad y controles de concurrencia en aplicaciones serverless](https://docs.aws.amazon.com/wellarchitected/latest/serverless-applications-lens/rel-foundations.html).
