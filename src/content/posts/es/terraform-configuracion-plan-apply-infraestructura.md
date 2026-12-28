---
id: "P065"
title: "Terraform: describir infraestructura, revisar el plan y comprobar el resultado"
published: "2026-10-25T15:00:00Z"
locale: "es"
translationKey: "terraform-series-p065"
slug: "terraform-configuracion-plan-apply-infraestructura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P062", "P063", "P064"]
description: "Cómo separar configuración, plan, state y comportamiento observado. Ejemplos de infraestructura y evidencia de un laboratorio local."
author: "Luis Ramírez Calle"
series: "Terraform: describir, revisar y reconciliar infraestructura"
tags: ["terraform", "infraestructura", "kubernetes", "devops"]
---

El servicio funciona, pero nadie sabe reproducir cómo se configuraron su red, sus recursos y su entrada HTTP. La consola muestra el resultado de varias sesiones manuales; el repositorio solo contiene el código de la aplicación.

**Terraform** permite describir recursos y revisar los cambios necesarios para acercarlos a esa configuración. Después de [elegir recursos cloud](/posts/cloud-iaas-paas-serverless-responsabilidad) y [separar despliegue de validación](/posts/ci-cd-pipeline-gates-evidencia), necesitamos distinguir lo que pedimos, lo que Terraform propone y lo que realmente atiende al usuario.

Esta ruta se centra en Terraform. Usaremos Kubernetes como API real de infraestructura, con un clúster **K3s** local. Los objetos y controladores de Kubernetes tendrán su propio bloque de artículos; aquí bastará con identificar qué papel desempeña cada uno.

## La configuración describe recursos, no una secuencia de clics

En **HCL**, el lenguaje de configuración de Terraform, un bloque `resource` declara un objeto que gestionará un provider. La dirección del bloque identifica ese recurso en la configuración y en el state; no es necesariamente el nombre que tendrá en el sistema remoto.

Nuestro root module crea un namespace, un ámbito con nombre para los objetos del ejercicio:

```hcl
resource "kubernetes_namespace_v1" "lab" {
  metadata {
    name   = var.namespace
    labels = { "luisrc-lab" = "declarative-infrastructure" }
  }
}
```

`kubernetes_namespace_v1.lab` es la dirección Terraform. `var.namespace` contiene el nombre concreto que enviamos a Kubernetes, generado para cada ejecución. La etiqueta permite reconocer el ámbito del laboratorio; por sí sola no implementa permisos o aislamiento de red.

El resto se agrupa en un módulo: ConfigMap, Secret ficticio, Deployment, Service e Ingress. En conjunto son **seis recursos gestionados por Terraform**. Los Pods que el Deployment crea no son seis recursos adicionales en nuestro state: los mantiene Kubernetes.

Una referencia al nombre del namespace expresa una dependencia entre recursos. Terraform construye un grafo para ordenar las operaciones que lo requieren. Repartir bloques en varios archivos no define ese orden; los archivos del directorio forman parte del mismo módulo.

<img src="/assets/visuals/terraform/P065.svg" alt="La configuración HCL define el objetivo; un plan propone acciones y apply las ejecuta mediante el provider sobre Kubernetes. La prueba HTTP verifica después el resultado que recibe la aplicación." width="303" height="845" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/terraform/P065.svg).

## Init, validate, plan y apply responden a preguntas distintas

**Init** prepara el directorio de trabajo, backend y providers necesarios. **Validate** comprueba la coherencia de la configuración con sus esquemas disponibles. Que valide no demuestra que existan permisos, capacidad o conectividad para crear los recursos.

**Plan** consulta el estado conocido y los objetos gestionados, compara con la configuración y propone acciones. El plan puede incluir creaciones, actualizaciones y reemplazos que también implican borrados. Conviene leer sus direcciones y atributos, no solo el número final.

**Apply** ejecuta operaciones del plan mediante los providers. El laboratorio guarda el plan para aplicar ese archivo, en lugar de revisar una propuesta y recalcular otra silenciosamente justo antes de ejecutarla.

Dentro del container Terraform, el harness realiza operaciones equivalentes a estas sobre su directorio privado:

```bash
terraform init -input=false -lockfile=readonly
terraform fmt -check -recursive
terraform validate
terraform plan -detailed-exitcode -out=create.plan
terraform apply create.plan
```

Con `-detailed-exitcode`, un plan sin cambios devuelve `0`; uno con cambios devuelve `2`; un error devuelve `1`. El código `2` no es una prueba fallida de Terraform. El runner debe distinguirlo de los errores reales.

## Un apply correcto todavía necesita una prueba del servicio

Después de aplicar, esperamos el rollout del Deployment y consultamos `/catalogue` mediante el Ingress **Traefik**. La respuesta tiene que ser `200` y contener el mensaje de configuración esperado. Eso comprueba un recorrido HTTP, no únicamente que el API de Kubernetes haya aceptado objetos.

Durante el primer arranque del laboratorio, el nodo alcanzó `Ready` antes de existir el Deployment de Traefik. Intentar esperar su rollout en ese instante devolvió `NotFound`. Se corrigió la espera: el controlador de entrada debe existir y estar disponible. La salud del nodo no sustituye la preparación de todos los componentes.

El servidor lee un archivo de ConfigMap y recibe una fixture pública mediante un Secret. No hay catálogo de producción ni credenciales reales. La aplicación informa de que la configuración está presente, sin devolver el valor del Secret.

## Del plan aceptado a una petición atendida hay varios pasos

Para diagnosticar un despliegue no basta con preguntar si «Terraform terminó». Una misma configuración atraviesa varias fronteras y cada una deja una señal diferente. El provider puede incorporar esperas específicas del recurso; el alcance de esas esperas depende de su implementación y configuración. Incluso cuando espera un rollout, no sustituye una petición desde el punto de vista del cliente.

| Etapa | Evidencia que buscaría | Qué no permite concluir por sí sola |
| --- | --- | --- |
| Terraform ejecuta el cambio | Resultado de `apply`, dirección del recurso y errores del provider. | Que el servicio responda al usuario o que todos los componentes sigan sanos más tarde. |
| El controlador procesa el Deployment | `metadata.generation` frente a `status.observedGeneration`, réplicas actualizadas y disponibles, condiciones del Deployment. | Que la red, la ruta de entrada o una consulta de negocio funcionen. |
| Los Pods arrancan y están preparados | Asignación a nodo, estado del container, condición `Ready`, eventos y reinicios. | Que el Service seleccione esos Pods o que la aplicación devuelva datos correctos. |
| El Service tiene destinos utilizables | Selector, EndpointSlices y condiciones de sus endpoints. | Que un cliente externo alcance el Ingress o que el puerto de aplicación sea correcto. |
| La petición completa llega a la API | Respuesta y contenido esperados desde el origen elegido, con Host y ruta correctos. | Disponibilidad continua, capacidad bajo carga o que funcionen otros orígenes y rutas. |

`observedGeneration` identifica la generación de la especificación que el controlador ha observado, no una garantía de que ya se haya completado. `readyReplicas` y `availableReplicas` también responden a preguntas distintas: la disponibilidad tiene en cuenta, entre otras condiciones, el tiempo mínimo configurado de preparación. La [referencia del Deployment](https://kubernetes.io/docs/reference/kubernetes-api/apps/deployment-v1/) define cada campo.

El laboratorio hermano de Kubernetes ilustra dos fallos que se confundirían al mirar solo si existe el objeto. En la captura, un Pod con una petición de CPU deliberadamente imposible quedó `Pending`, con `scheduled: false` y motivo `Unschedulable`. En otra fase, un Pod siguió `Running` y con el mismo UID, pero perdió `Ready`: su endpoint figuraba con `ready: false` y la petición al Ingress devolvió `503`. Al recuperar `Ready`, se observó un `200`. Son situaciones locales controladas, no una medición de disponibilidad ni una lista exhaustiva de causas. Puedes seguirlas en [requests y scheduling](/posts/kubernetes-requests-limits-scheduling-oom) y [readiness](/posts/kubernetes-readiness-probe-trafico).

Para un incidente real empezaría por la señal que cambió y avanzaría hacia la siguiente frontera, sin borrar recursos para «reiniciar todo». Por ejemplo, `Pending` incluye tanto espera de asignación como preparación de containers; el motivo y los eventos permiten distinguir falta de capacidad de una image que no se descarga. Si los Pods están preparados pero el Service falla, hay que comprobar selector, puertos y EndpointSlices antes de atribuirlo a Terraform. Las guías oficiales de [diagnóstico de Pods](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/) y [Services](https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/) detallan estas comprobaciones.

## Terraform y Kubernetes tienen ciclos de reconciliación diferentes

Borramos un Pod del servicio y esperamos otro con un UID distinto. Kubernetes lo repone mediante sus controladores. Después, un nuevo plan Terraform sigue sin cambios: el Deployment declarado conserva su estado deseado.

Terraform no se queda ejecutándose para vigilar cada Pod después de apply. Un futuro plan vuelve a observar los recursos de su ámbito. Kubernetes, mientras tanto, mantiene sus propios controladores activos.

Esta diferencia explica por qué utilizar ambas herramientas no es duplicar necesariamente el mismo trabajo. Sí aparece un conflicto si dos gestores intentan imponer continuamente valores diferentes sobre el mismo campo. Antes de automatizar cambios conviene asignar su propiedad.

## Código completo y pruebas

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples.git). Las [fuentes del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/declarative-infrastructure/README.md) explican los requisitos y la limpieza:

```bash
(cd packages/declarative-infrastructure && node --test tests/*.test.mjs)
(cd packages/declarative-infrastructure && node scripts/exercise.mjs)
(cd packages/declarative-infrastructure && node scripts/verify.mjs)
```

Necesitas Docker con soporte para el container privilegiado de K3s y acceso inicial a images y provider. Terraform y kubectl se ejecutan en containers; no se instalan binarios en el host. El harness crea un clúster propio, aplica y destruye su namespace y elimina ese clúster. No apunta a tu kubeconfig habitual.

## Garantías y límites

El ejercicio comprueba recursos y HTTP locales, no una plataforma de producción. Un único nodo no prueba alta disponibilidad. Tampoco acredita capacidad, autoscaling, TLS o locking remoto. El [bloque Kubernetes](/posts/kubernetes-pods-api-controladores) completa los experimentos de P065; este recorrido de Terraform conserva los límites indicados.

## Ejercicio: leer un plan antes de contar sus cambios

Elige una creación y una actualización de la captura. Identifica dirección, objeto remoto y responsable del cambio. Explica por qué un `apply` correcto y un HTTP `200` son evidencias distintas. Continúa con [providers y lockfile](/posts/terraform-providers-versiones-lockfile).

## Referencias

Fuentes oficiales consultadas el 25 de octubre de 2026:

- [Terraform plan](https://developer.hashicorp.com/terraform/cli/commands/plan).
- [Terraform apply](https://developer.hashicorp.com/terraform/cli/commands/apply).
- [Referencias y dependencias](https://developer.hashicorp.com/terraform/language/expressions/references).
- [Deployment de Kubernetes](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).
- [Campos de estado del Deployment](https://kubernetes.io/docs/reference/kubernetes-api/apps/deployment-v1/).
- [Diagnóstico de Pods](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/) y [diagnóstico de Services](https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/).
