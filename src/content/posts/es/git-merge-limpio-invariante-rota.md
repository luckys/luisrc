---
id: P010-SEMANTIC-CONFLICT
title: 'Un merge sin conflictos puede romper una regla de negocio'
published: 2026-12-06T09:30:00Z
locale: es
translationKey: git-clean-merge-broken-invariant
slug: git-merge-limpio-invariante-rota
draft: true
status: draft
level: intermedio
prerequisites: [P010-GIT-CONFLICTS]
description: 'Reproduce una fusión textual limpia que combina cambios válidos por separado en una configuración inválida.'
author: 'Luis Ramírez Calle'
series: 'Git y colaboración'
tags: [git, pruebas, revision, desarrollo]
---

Git termina un merge sin mostrar conflictos. Las pruebas de ambas ramas habían pasado por separado, pero la configuración combinada exige un mínimo de 8 y un máximo de 5. El repositorio está limpio desde el punto de vista textual; la regla de negocio ya no se cumple.

La entrega sobre [conflictos de merge](/posts/git-conflictos-merge-revision-cambios) muestra cómo resolver cambios incompatibles en la misma línea. Aquí investigamos el caso contrario: cambios en líneas separadas que Git combina, pero que interactúan semánticamente.

## Dos cambios válidos por separado

La configuración inicial admite valores entre `min=0` y `max=10`. Una rama eleva el mínimo a 8; otra reduce el máximo a 5. Cada rama conserva `min ≤ max` si se comprueba por sí sola.

```text
                  main:    min=8, max=10  → válido
                 /
base: min=0, max=10
                 \\
                  feature: min=0, max=5   → válido

merge automático:          min=8, max=5   → inválido
```

En el [laboratorio descargable](/assets/laboratorios/git-merge-invariante.zip), las dos líneas están separadas por varias líneas de contexto. Git 2.43.0 genera un commit de merge con dos padres y sin conflicto textual. La comprobación de la regla falla después de la combinación.

<iframe src="/assets/interactive/git-merge-invariante/explorer.html" title="Regla de límites antes y después de un merge" loading="lazy" width="100%" height="360" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/git-merge-invariante/explorer.html). Muestra el resultado archivado de un repositorio temporal; no accede al tuyo.

## El merge resuelve texto, no intención

Git puede combinar modificaciones que no compiten por el mismo fragmento sin conocer el significado de `min` y `max`. Un resultado sin marcas indica que la estrategia aplicada pudo construir un árbol; no demuestra que sus invariantes, contratos o migraciones sean compatibles. La [documentación de `git merge`](https://git-scm.com/docs/git-merge) describe la operación y la resolución de conflictos, no una validación de reglas de negocio.

El laboratorio ejecuta una comprobación sencilla antes y después:

```text
¿existen min y max? ¿min ≤ max?
```

Después del merge, el ejemplo ajusta `max` a 12 y vuelve a comprobar la regla. Ese valor es una decisión ficticia para el experimento: en un producto real puede ser incorrecto elevar el máximo, bajar el mínimo o combinar ambos cambios sin consultar el requisito.

## Qué conviene comprobar en una revisión

Las pruebas ejecutadas sobre cada rama son útiles, pero no sustituyen las pruebas sobre la combinación final. Ejecuta las comprobaciones relevantes en el árbol que se propone integrar y revisa cómo interactúan los cambios, especialmente cuando modifican contratos compartidos, límites, esquemas o supuestos de otras funciones.

Una prueba que solo comprueba que existe `min` y otra que solo comprueba `max` podrían pasar y no detectar el problema. La invariante necesita observar **ambos valores juntos**. También es posible que una prueba aislada pase y que otras partes del sistema fallen: una condición comprobada no certifica el producto completo.

## Reproducir

Descarga y extrae el laboratorio en la raíz del proyecto; con Bash y Git 2.28 o posterior:

```bash
bash examples/git-merge-invariante/run.sh
node --test tests/git-merge-invariante.test.mjs
```

El script crea y elimina únicamente su repositorio temporal, configura una identidad ficticia para los commits y no usa red. La prueba automatizada indicada pertenece al repositorio del blog; el archivo ZIP contiene el script ejecutable y no incluye esa prueba. La salida registra las comprobaciones y valores observados. No crea una pull request ni demuestra una política real de límites.

**Ejercicio:** en una copia del laboratorio, introduce una prueba que compruebe `min ≤ max` como parte de una tarea de CI. Debe pasar en cada rama inicial y fallar sobre el árbol combinado. Explica qué requisito o conversación necesitarías para escoger una reparación válida.

## Referencias

Consultada el 22 de diciembre de 2026: [Git: `git merge`](https://git-scm.com/docs/git-merge) y [Git: resolución de conflictos](https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging#_basic_merge_conflicts).
