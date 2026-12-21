---
id: P010-GIT-TAGS
title: 'Una etiqueta Git no es una versión desplegada: cómo seguir un release hasta su commit'
published: 2026-12-21T12:15:00Z
locale: es
translationKey: git-tags-release-commit
slug: git-etiquetas-versiones-publicacion-referencias
draft: true
status: draft
level: intermedio
prerequisites: [P010-GIT-REMOTE]
description: 'Sigue una etiqueta ligera o anotada desde tu repositorio al remoto y comprueba qué commit identifica realmente.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, versiones, despliegue]
---

El equipo quiere investigar una incidencia de la versión `v1.0.0`. El nombre aparece en el repositorio de una persona, pero no en el remoto; otra persona tiene el mismo nombre apuntando a un commit diferente. Antes de buscar el error hay que responder una pregunta: **¿qué código se publicó realmente?**

Una etiqueta es una referencia Git bajo `refs/tags/`. Puede ayudar a nombrar un punto de la historia, pero el nombre por sí solo no demuestra qué artefacto se construyó ni qué está ejecutándose en producción.

## Etiqueta ligera y anotada: dos caminos hasta el commit

Una etiqueta ligera puede apuntar directamente al commit. Una etiqueta anotada apunta a un objeto `tag`, que a su vez identifica otro objeto y conserva metadatos como autor de la etiqueta, fecha y mensaje. Nuestro ejemplo etiqueta commits; Git también permite etiquetar otros tipos de objetos.

![Una etiqueta ligera apunta a un commit y una etiqueta anotada pasa por un objeto tag con metadatos antes de llegar al commit](/assets/visuals/git-etiquetas/objetos.svg)

```bash
git tag v-light
git tag -a v1.0.0 -m 'Versión 1.0.0'
git cat-file -t v-light
git cat-file -t v1.0.0
git rev-parse 'v1.0.0^{commit}'
```

En el laboratorio, los tipos observados son `commit` y `tag`, respectivamente. La expresión `^{commit}` sigue la etiqueta hasta un commit y falla si no puede resolverlo como tal. Los identificadores concretos varían entre ejecuciones porque los commits y las etiquetas incluyen metadatos.

La etiqueta anotada es apropiada cuando quieres guardar información de publicación junto al nombre. Una ligera puede servir como marca local sencilla. Ambas son referencias modificables: la elección por sí sola no impide que alguien cambie su destino. Git también admite etiquetas firmadas, cuya verificación requiere gestionar claves y confianza por separado. La [referencia de git tag](https://git-scm.com/docs/git-tag) explica estas variantes.

## Publicar una rama no equivale a publicar una etiqueta

En el laboratorio se crea un remoto *bare* local y se ejecuta:

```bash
git push origin main
git ls-remote --tags origin
git push origin refs/tags/v1.0.0
git ls-remote --tags origin
```

En esa ejecución, el primer push actualiza `main` y no envía etiquetas. El segundo publica explícitamente solo `v1.0.0`. Los refspecs y la configuración del repositorio pueden cambiar qué se envía, por lo que conviene inspeccionar el comando real y el remoto; no supongas que todos los flujos usan la misma configuración. La [documentación de git push](https://git-scm.com/docs/git-push) describe los refspecs y las opciones de etiquetas.

Para una etiqueta anotada, `git ls-remote --tags` puede mostrar una línea para el objeto `tag` y otra terminada en `^{}` para el objeto al que llega al desenvolverla. Esos dos identificadores cumplen funciones diferentes. En el caso del laboratorio, la línea desenvuelta identifica el commit original.

<iframe src="/assets/interactive/git-etiquetas/explorer.html" title="Recorrer los estados de una etiqueta local y remota" loading="lazy" width="100%" height="430" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/git-etiquetas/explorer.html). Representa los cuatro pasos del laboratorio; no consulta ni modifica ningún repositorio.

## Qué ocurre si se mueve un nombre ya compartido

La práctica crea un segundo commit y mueve la etiqueta anotada **solo en el repositorio local**. Un push ordinario de esa referencia se rechaza porque la etiqueta ya existe en el remoto con otro valor. La práctica comprueba que el remoto sigue apuntando al primer commit y la copia local al segundo.

Ese rechazo evita una actualización accidental en este caso, pero no hace imposible cambiar o borrar etiquetas si se utilizan otros comandos, permisos o configuraciones. Si una etiqueta de release ya se ha compartido, lo más fácil de auditar suele ser conservarla y crear otra versión para el cambio. Si se ha publicado una etiqueta incorrecta, acuerda una corrección con el equipo y ten en cuenta las copias y artefactos que ya existen: cambiar el nombre en un remoto no actualiza mágicamente todos los clones.

## Reproduce la historia y verifica el despliegue por separado

El [laboratorio](https://github.com/luckys/luisrc/blob/posts-series/examples/git-etiquetas/check.sh) usa un directorio temporal, un repositorio local y un remoto *bare* también local. Desde la raíz del proyecto:

```bash
bash examples/git-etiquetas/check.sh
```

El script verifica los tipos, la ausencia de etiquetas tras el push de la rama, la publicación explícita y el rechazo al mover una etiqueta sin forzar. No crea una release en GitHub, no firma etiquetas y no despliega software.

Para investigar una versión real, registra al menos la referencia y el identificador de commit resuelto, el identificador del artefacto construido y la evidencia del despliegue. Una etiqueta puede señalar el código previsto, pero necesitas el sistema de build y despliegue para comprobar qué artefacto se generó y ejecutó. La documentación de Git explica [cómo trabajar con etiquetas](https://git-scm.com/book/en/v2/Git-Basics-Tagging); las garantías de un despliegue dependen además de tu pipeline.
