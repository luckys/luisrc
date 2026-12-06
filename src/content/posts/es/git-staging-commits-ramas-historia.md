---
id: P010-GIT-BASICS
title: 'Git: qué guardan los commits y para qué sirven staging y ramas'
published: 2026-12-06T09:00:00Z
locale: es
translationKey: git-staging-commits-branches
slug: git-staging-commits-ramas-historia
draft: true
status: draft
level: inicial
prerequisites: []
description: 'Entiende cómo preparar cambios, crear commits revisables y trabajar en una rama sin confundir el directorio de trabajo con la historia.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, desarrollo, herramientas]
---

Has corregido un error y, mientras investigabas, también has reformateado otro archivo. ¿Cómo guardas la corrección sin incluir ese cambio accidental? **Git** permite preparar una selección de cambios antes de crear un commit. Entender esa separación también ayuda a revisar lo que otra persona propone.

Este artículo está pensado para quien ya ha usado `git commit` pero quiere entender qué ocurre entre editar un archivo y compartir una rama. En la siguiente entrega resolveremos un conflicto de verdad, dentro de un repositorio temporal.

## Directorio de trabajo, staging y commits

El **directorio de trabajo** contiene los archivos que editas. El **índice**, también llamado *staging area*, guarda la versión de cada archivo preparada para el próximo commit. Un **commit** registra una instantánea del proyecto junto con metadatos y referencias a sus padres.

```text
Archivos editados      Índice preparado          Historia local
    archivo ── git add ──> versión preparada ── git commit ──> commit
       │                         │
       └── git diff              └── git diff --cached
```

Git optimiza el almacenamiento, pero pensar en instantáneas relacionadas ayuda más que imaginar cada commit como una carpeta independiente. El índice no sigue automáticamente los cambios posteriores: si editas el archivo después de `git add`, debes añadir de nuevo la parte que quieras incluir.

Supongamos que solo quieres guardar la corrección en `src/price.ts`:

```bash
git status --short
git diff -- src/price.ts
git add src/price.ts
git diff --cached
git commit -m 'Corrige el redondeo del precio'
```

`git diff` compara el directorio de trabajo con el índice. `git diff --cached` compara lo preparado con `HEAD`, normalmente el último commit de la rama actual. En un repositorio nuevo sin commits, el segundo muestra lo preparado para el primer commit. Si quieres elegir fragmentos de un mismo archivo, `git add -p` permite revisarlos de forma interactiva.

Un mensaje de commit útil cuenta qué cambió; el cuerpo puede explicar por qué. La unidad de cambio debe poder revisarse y entenderse, aunque no hay un tamaño universal: dividir un cambio en exceso también puede ocultar la relación entre sus partes.

## Una rama es una referencia, no una copia del proyecto

Una **rama** suele ser un nombre que apunta a un commit. Al crear un commit estando en esa rama, Git mueve su referencia al nuevo commit. `HEAD` identifica normalmente la rama activa, aunque también puede apuntar directamente a un commit en modo *detached HEAD*.

```text
A ── B ── C  main
      \
       D ── E  feature/limit
```

Aquí ambas ramas comparten `A` y `B`; después han avanzado por separado. Puedes crear una rama con `git switch -c feature/limit`, trabajar y confirmarla con `git commit`. Para ver la historia disponible localmente:

```bash
git log --oneline --graph --decorate --all
```

Cambiar de rama también actualiza los archivos del directorio de trabajo. Si tus cambios locales se sobrescribirían, Git puede rechazar el cambio: revisa `git status` y decide si debes confirmarlos, guardarlos temporalmente o descartarlos. No descartes trabajo sin saber qué contiene.

## Merge, rebase y referencias compartidas

**Merge** integra una historia en otra. Si la rama actual es antepasada de la otra, Git puede avanzar la referencia mediante *fast-forward*. Si han divergido, un merge puede crear un commit con dos padres. Un **rebase** reaplica commits sobre otra base y crea commits nuevos, con identificadores distintos.

Ambas herramientas pueden producir conflictos. Merge conserva explícitamente la unión de historias; rebase puede facilitar una secuencia lineal. La decisión depende del flujo del equipo. Evita reescribir commits que otras personas ya están utilizando sin coordinarlo: sus referencias seguirán apuntando a la historia anterior.

Una **tag** da nombre a un commit, por ejemplo una versión publicada. Puede ser ligera o anotada; una tag anotada guarda metadatos propios y puede firmarse. Ni una rama ni una tag sustituyen una copia de seguridad o una política de permisos.

## Compartir no es lo mismo que hacer commit

`git commit` modifica la historia local. `git push` envía referencias y objetos a un remoto; `git fetch` descarga información del remoto sin integrar automáticamente esos cambios en la rama actual. Una **pull request** propone integrar una rama y añade conversación y revisión en una plataforma como GitHub; no es un objeto básico de Git.

Una propuesta pequeña ayuda a revisar la intención, los cambios y las pruebas. Describe el problema, qué comportamiento cambia y cómo lo has comprobado. Las reglas de protección pueden exigir revisiones y comprobaciones; su configuración depende del repositorio.

Continúa con [resolver conflictos de Git y revisar una propuesta](/posts/git-conflictos-merge-revision-cambios), donde veremos cómo distinguir la base común de las dos versiones en conflicto.

### Para profundizar

- [El libro de Git: fundamentos y área de preparación](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository).
- [Documentación de `git rebase`](https://git-scm.com/docs/git-rebase).
- [Pull requests en GitHub](https://docs.github.com/en/pull-requests/reference/pull-requests).
