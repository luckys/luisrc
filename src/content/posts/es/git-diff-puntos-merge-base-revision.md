---
id: P010-REVIEW-DIFF
title: 'Git diff en una revisión: por qué la base común cambia lo que ves'
published: 2026-12-21T12:00:00Z
locale: es
translationKey: git-review-diff-merge-base
slug: git-diff-puntos-merge-base-revision
draft: true
status: draft
level: intermedio
prerequisites: [P010-GIT-REMOTE]
description: 'Compara las puntas de dos ramas con sus cambios desde el ancestro común y descubre qué pregunta responde cada diff.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, revision, colaboracion]
---

Estás revisando una rama que añade `feature.txt`. Mientras tanto, otra persona añade `main.txt` a la rama principal. Comparas las dos puntas y el diff indica que `main.txt` se ha borrado. La rama de la propuesta no lo ha borrado: nunca llegó a contenerlo.

La diferencia está en la pregunta. ¿Quieres comparar el estado actual de dos árboles o ver qué cambió en la propuesta desde que compartía historia con la base? Ambas comparaciones son útiles y pueden mostrar resultados distintos.

![Desde el ancestro común A, main llega a B y feature a C; se comparan las puntas B y C o la base común A y C](/assets/visuals/git-diff-review/ramas.svg)

## La misma historia, dos preguntas

Imagina esta secuencia de commits:

```text
          B  main: añade main.txt
         /
A ------
         \
          C  feature: añade feature.txt
```

A es un ancestro común. B y C tienen cambios distintos respecto a A. Para comparar los árboles de sus puntas:

```bash
git diff --name-status main feature
```

En nuestro ejemplo aparece:

```text
A       feature.txt
D       main.txt
```

El resultado describe cómo convertir el árbol de `main` en el de `feature`: añadir un archivo y quitar otro. No afirma que alguien ejecutara una eliminación en la rama de la propuesta.

Para ver qué cambia en `feature` respecto a la base común:

```bash
git diff --name-status main...feature
```

```text
A       feature.txt
```

En `git diff`, `A...B` compara el árbol de una *merge base* de A y B con el árbol de B. El orden importa: `feature...main` mostraría el cambio del lado de `main`. La [documentación de git diff](https://git-scm.com/docs/git-diff) define esta comparación y advierte que aquí se comparan extremos, no un rango de commits.

## Qué significa la base común

Una merge base es un ancestro común apropiado para integrar dos historias. Puedes inspeccionarla y hacer explícita la comparación:

```bash
git merge-base main feature
git diff "$(git merge-base main feature)" feature
```

En la historia sencilla del diagrama, la base es A. En historias con merges cruzados puede existir más de una mejor base común; `git merge-base --all main feature` permite identificarlas. No supongas sin comprobar que una única comparación resume todos los conflictos o todas las decisiones de una integración. La [documentación de merge-base](https://git-scm.com/docs/git-merge-base) describe esos casos.

Tampoco confundas `git diff main...feature` con `git log main...feature`: para `log` la notación de tres puntos selecciona commits de la diferencia simétrica. En `diff` selecciona los dos árboles descritos arriba.

## Reproduce la comparación sin tocar tus ramas

El [laboratorio del artículo](https://github.com/luckys/luisrc/blob/posts-series/examples/git-diff-review/check.sh) crea un repositorio temporal con ambas ramas, verifica las salidas y lo elimina al terminar. Desde la raíz de este proyecto:

```bash
bash examples/git-diff-review/check.sh
```

El laboratorio usa Git local y no necesita remoto, cuenta ni red. Su ejemplo muestra una divergencia simple, sin conflictos y con una única base común. No crea una pull request ni demuestra las reglas de una plataforma.

## Cómo utilizarlo en una revisión

Antes de revisar una propuesta real, actualiza las referencias remotas pertinentes y comprueba qué ramas estás comparando. Por ejemplo, si tu equipo usa `origin/main`, `git fetch origin` actualiza las referencias configuradas; no incorpora automáticamente los cambios a tu rama. Después puedes inspeccionar `git diff origin/main...HEAD`, siempre que `HEAD` sea la propuesta y exista una base común adecuada.

Una vista desde la base común ayuda a entender la propuesta; comparar las puntas muestra además diferencias con el estado actual de la base. Ninguna de las dos, por sí sola, demuestra que el resultado de integrar ambas ramas compile, supere pruebas o preserve el comportamiento esperado. Para eso hay que revisar y probar el resultado de integración con el procedimiento del equipo.

Las plataformas pueden elegir una base de comparación según su flujo. GitHub documenta el comportamiento de sus [comparaciones entre ramas](https://docs.github.com/en/pull-requests/reference/branches#comparing-branches-in-pull-requests); comprueba la interfaz y la configuración concretas antes de asumir que una vista local coincide exactamente con ella.

Continúa con [ramas remotas y push rechazado](/posts/git-ramas-remotas-push-revision) para seguir una actualización de rama con dos colaboradores.
