---
id: P010-GIT-CONFLICTS
title: 'Cómo resolver un conflicto de Git sin perder la intención de los cambios'
published: 2026-12-06T09:01:00Z
locale: es
translationKey: git-conflicts-merge-review
slug: git-conflictos-merge-revision-cambios
draft: true
status: draft
level: inicial
prerequisites: [P010-GIT-BASICS]
description: 'Reproduce un conflicto en un repositorio temporal, compara la base y las dos ramas, y comprueba la resolución antes de compartirla.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, desarrollo, herramientas]
---

Dos personas modifican el mismo límite: una lo cambia de 10 a 15 y otra de 10 a 20. Cuando intentas combinar las ramas, Git no sabe cuál refleja la decisión correcta. Puede mostrar las versiones y detenerse, pero elegir el comportamiento sigue siendo responsabilidad del equipo.

En la [entrega anterior](/posts/git-staging-commits-ramas-historia) vimos el índice y las ramas. Ahora crearemos ese conflicto en un repositorio local desechable y comprobaremos el resultado. No necesitas una cuenta ni acceso a un remoto.

## Qué compara Git en un merge

Cuando las ramas han divergido, Git usa una base común y los extremos de ambas historias para intentar combinar los cambios:

```text
                 main: límite 15
                /
base: límite 10
                \
                 feature: límite 20
```

Si los cambios no pueden combinarse automáticamente, Git deja el merge pendiente. En este conflicto de contenido, el archivo muestra marcas como estas:

```text
  <<<<<<< HEAD
  max_items=15
  =======
  max_items=20
  >>>>>>> feature/limit
```

`HEAD` representa la versión de la rama actual en este merge. La sección inferior procede de la rama que intentamos integrar. Las marcas indican alternativas, no señalan qué opción es correcta. El formato puede variar según la configuración y no todos los conflictos tienen este aspecto, por ejemplo, un archivo eliminado frente a una modificación.

Para un conflicto de contenido como este, el índice conserva hasta tres entradas: base común (`:1:`), lado actual (`:2:`) y lado incorporado (`:3:`). Puedes consultarlas con `git show :1:limits.conf`, `git show :2:limits.conf` y `git show :3:limits.conf`. En un rebase, interpretar *ours* y *theirs* puede resultar menos intuitivo: mira el estado y las versiones concretas antes de elegir.

## Reproducir el conflicto en un repositorio temporal

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/git-conflict-lab) necesita Bash y Git 2.28 o posterior. Clona el repositorio de ejemplos, entra en él y ejecuta:

```bash
bash packages/git-conflict-lab/run.sh
```

El script crea un directorio temporal, configura una identidad ficticia dentro del repositorio de prueba y lo elimina al terminar. No realiza peticiones de red ni modifica tu repositorio de trabajo. El núcleo del experimento crea una base y modifica la misma línea en dos ramas:

```bash
printf 'max_items=10\n' > limits.conf
git add limits.conf
git commit -m 'Define el límite inicial'
git switch -c feature/limit
echo 'max_items=20' > limits.conf
git commit -am 'Aumenta el límite a 20'
git switch main
echo 'max_items=15' > limits.conf
git commit -am 'Ajusta el límite a 15'
git merge feature/limit
```

Este fragmento presupone un repositorio ya inicializado y una identidad de Git configurada. El script proporciona ese contexto. El último comando falla deliberadamente con un conflicto; no significa que se hayan perdido los commits.

## Resolver significa tomar una decisión y verificarla

En el ejemplo, imaginemos que el equipo ha acordado un límite de 20. La resolución consiste en dejar únicamente `max_items=20`, sin marcas, y registrar el archivo resuelto:

```bash
echo 'max_items=20' > limits.conf
git add limits.conf
git diff --cached
git merge --continue
git log --oneline --graph --all
```

`git add` indica que el archivo está resuelto. `git merge --continue` termina el merge pendiente si no quedan conflictos. El laboratorio comprueba el contenido final, que el commit resultante tiene dos padres y que el árbol queda limpio. Se ejecutó localmente con Git y Bash; no demuestra que 20 sea el límite correcto en un sistema real.

En un proyecto real, busca la intención de ambos cambios en los commits, pruebas y conversación. Una resolución puede conservar parte de cada lado o requerir una solución distinta. Ejecuta las pruebas afectadas y revisa el resultado completo, no solo la ausencia de marcas. Si decides abandonar la operación, `git merge --abort` intenta restaurar el estado anterior al merge; consulta la [documentación](https://git-scm.com/docs/git-merge) y evita comenzar con cambios locales que puedan complicar la recuperación.

## Preparar una revisión útil

Antes de compartir una rama, comprueba `git status`, examina el diff frente a la base apropiada y ejecuta las pruebas relevantes. La descripción de una pull request debería incluir el problema, la decisión tomada, las pruebas ejecutadas y cualquier limitación conocida. Para esta práctica podrías escribir: «Ambas ramas cambiaron el límite; se acordó 20. He comprobado la configuración final y los padres del merge».

El laboratorio no crea una pull request. En una plataforma real, la revisión y las reglas de protección dependen de su configuración; una conversación favorable no sustituye automáticamente las comprobaciones exigidas por el repositorio. La [guía de revisión de GitHub](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request) explica el flujo de esa plataforma.

Como ejercicio, repite el conflicto manualmente en un repositorio temporal y cambia la decisión a 15. Antes de concluir el merge, compara las tres entradas del índice y explica por qué ese resultado sería adecuado para el requisito imaginado.

En la siguiente entrega veremos [qué hacer cuando otra persona actualiza una rama remota](/posts/git-ramas-remotas-push-revision) mientras preparamos una revisión.
