---
id: P010-GIT-REMOTE
title: 'Git en equipo: qué hacer cuando la rama remota ha cambiado'
published: 2026-12-06T09:02:00Z
locale: es
translationKey: git-remote-branches-review
slug: git-ramas-remotas-push-revision
draft: true
status: draft
level: inicial
prerequisites: [P010-GIT-BASICS, P010-GIT-CONFLICTS]
description: 'Aprende a interpretar un push rechazado, consultar la divergencia y preparar cambios para revisión sin sobrescribir trabajo ajeno.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, desarrollo, revision]
---

Ana intenta subir una corrección y Git rechaza el `push`. Mientras trabajaba, Luis había añadido otro commit a la misma rama compartida. Los cambios de Ana siguen en su repositorio, pero el servidor no puede avanzar la rama hasta ellos sin dejar atrás el commit de Luis.

En las entregas anteriores vimos [staging y ramas](/posts/git-staging-commits-ramas-historia) y [conflictos de merge](/posts/git-conflictos-merge-revision-cambios). Ahora seguiremos dos copias locales y un remoto simulado para entender el rechazo, integrar ambas historias y preparar una revisión.

## Una referencia remota puede quedarse desactualizada

`origin` es un nombre habitual para un remoto, no una palabra especial que siempre apunte a GitHub. `origin/feature/review` es una **referencia de seguimiento remoto** guardada en tu repositorio: representa la última posición que Git conoce de esa rama remota. Puede quedar desactualizada si alguien publica cambios después de tu última comunicación.

```text
Base ── propuesta ── revisión de Luis    remoto real
                 \
                  detalle de Ana         rama local de Ana
```

En el laboratorio, Ana y Luis parten de la misma propuesta. Luis sube su revisión primero. Ana crea otro commit sin haberla descargado e intenta subirlo. Un `push` normal rechaza el cambio porque su commit no incluye la nueva punta de la rama remota.

El rechazo protege esa referencia, pero no resuelve la situación por sí mismo. Hay que descargar la información y decidir cómo integrar las dos líneas de trabajo.

## Reproducir el rechazo sin usar una cuenta

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/git-remote-review) requiere Bash y Git 2.28 o posterior. Tras clonar el repositorio de ejemplos, desde su raíz ejecuta:

```bash
bash packages/git-remote-review/run.sh
```

El script crea un repositorio remoto *bare* y dos clones en un directorio temporal. Usa identidades ficticias, provoca el rechazo, integra los commits con merge y elimina los archivos temporales al terminar. No crea una pull request ni modifica tus repositorios existentes.

La parte de Ana que interesa para el diagnóstico es esta:

```bash
git push origin feature/review  # rechazado: la rama del remoto ha avanzado
git fetch origin
git log --oneline --left-right origin/feature/review...HEAD
```

`git fetch` descarga referencias y objetos disponibles según la configuración del remoto. Actualiza las referencias de seguimiento, pero no integra automáticamente esos cambios en la rama de trabajo. En esta comparación, `<` identifica commits alcanzables desde `origin/feature/review` y no desde `HEAD`; `>` identifica los del lado de `HEAD` que no están en la referencia remota.

En la ejecución local se observó un commit a cada lado: «Añade notas de revisión» y «Añade detalles». Los identificadores concretos varían. El script integra ambos y comprueba que los archivos de las dos contribuciones existen y que el remoto apunta al resultado:

```bash
git merge origin/feature/review
git push origin feature/review
```

Este caso no produce un conflicto de contenido porque cada persona añade un archivo diferente. Si el merge se detiene por un conflicto, hay que resolverlo, revisar la intención y comprobar el resultado como en el [laboratorio anterior](/posts/git-conflictos-merge-revision-cambios).

## Qué revisar antes de abrir una pull request

Una **pull request** propone integrar una rama en otra y reúne cambios, pruebas y conversación. Git por sí solo no crea esa interfaz: el flujo concreto depende de la plataforma. Una descripción útil explica el problema, la decisión, las pruebas ejecutadas y lo que queda fuera.

Antes de compartir, comprueba el estado y compara tu rama con la base acordada:

```bash
git status --short
git fetch origin
git diff --stat origin/main...HEAD
git diff origin/main...HEAD
```

En `git diff`, los tres puntos comparan la base común encontrada con `HEAD`. Ayudan a ver lo introducido por la rama desde su divergencia. En cambio, `git diff origin/main HEAD` compara directamente las dos instantáneas actuales; si `main` ha avanzado, puede mostrar también diferencias causadas por cambios de la base. La notación de `git log` tiene otra interpretación basada en conjuntos de commits, así que no conviene extrapolar el resultado de un comando al otro.

Ejecuta las pruebas relevantes y revisa también los archivos generados, dependencias y migraciones cuando formen parte del cambio. Una pull request pequeña suele facilitar la revisión, pero dividir artificialmente un cambio inseparable puede dificultar su comprensión. En GitHub, las protecciones pueden exigir revisiones o checks; una aprobación y su efecto dependen de esas reglas.

## ¿Y si ya he reescrito la historia?

Un `rebase` o un `commit --amend` puede producir commits nuevos que sustituyen a los anteriores. Si ya compartiste la rama, un push normal puede rechazarse incluso cuando eres la única persona que la ha modificado. Antes de reescribir una rama compartida, coordina la decisión y asegúrate de conocer qué trabajo contiene.

Git ofrece `--force-with-lease` para condicionar una actualización forzada al valor esperado de la referencia remota. No es una garantía de que nadie perderá trabajo: si una herramienta hace `fetch` automáticamente, la forma que se apoya en la referencia de seguimiento puede actualizar su expectativa sin que hayas revisado esos commits. La [documentación de `git push`](https://git-scm.com/docs/git-push) explica la variante con valor esperado explícito. En caso de duda, detente, inspecciona la historia y coordina la recuperación con el equipo.

El laboratorio usa merge y un push normal; no prueba un push forzado ni una protección de rama. Como ejercicio, ejecútalo y dibuja dónde quedan los dos commits antes del merge. Luego explica por qué aceptar el commit de Ana sin integrar el de Luis dejaría la referencia remota apuntando a una historia diferente.

### Referencias

- [Git: `fetch` y referencias de seguimiento](https://git-scm.com/docs/git-fetch).
- [Git: reglas de `push` y `--force-with-lease`](https://git-scm.com/docs/git-push).
- [GitHub: comparación de ramas con dos y tres puntos](https://docs.github.com/en/pull-requests/reference/branches).
- [GitHub: revisar una pull request](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request).
