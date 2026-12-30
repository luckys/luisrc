---
id: P003-MAPPING-RSS
title: 'Reservar memoria virtual no es lo mismo que ocupar RAM: un experimento en Linux'
published: 2026-12-06T15:00:00Z
locale: es
translationKey: linux-virtual-memory-mmap-rss-pages
slug: linux-memoria-virtual-rss-paginas
draft: true
status: draft
level: intermedio
prerequisites: [P003]
description: 'Observa un mapeo anónimo antes y después de escribir en sus páginas y distingue tamaño virtual, RSS y PSS.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes'
tags: [linux, memoria, rendimiento, sistemas-operativos]
---

Un proceso muestra un espacio de direcciones virtuales muy grande y una memoria residente mucho menor. ¿Ha reservado toda esa RAM? ¿Ha perdido memoria? Ninguna de las dos conclusiones se deduce únicamente de esas cifras.

La entrega sobre [procesos, hilos y memoria virtual](/posts/procesos-hilos-memoria-virtual-bloqueos) presenta el modelo general. Aquí seguiremos **una sola región anónima** para observar qué cambia al escribir en sus páginas y aprender qué pregunta responde cada contador.

## El experimento

Pedimos un mapeo anónimo privado de **8 MiB** y consultamos su entrada en `/proc/self/smaps`. Después escribimos un byte al inicio de cada página base y consultamos de nuevo la misma área. La dirección del buffer permite localizar la entrada que la contiene; si el kernel fusionara áreas contiguas, la entrada observada podría abarcar más de los 8 MiB solicitados.

```text
mmap anónimo privado → área de direcciones virtuales
        │
        ├── antes de escribir → leer Size, Rss, Pss en smaps
        └── escribir una vez por página → volver a leer la misma área
```

La ejecución archivada utilizó Linux **7.0.0-44-generic**, CPython **3.12.3** y páginas base de **4.096 bytes**. Se solicitó `MADV_NOHUGEPAGE` para esta región; es una indicación al kernel, no una garantía universal. `AnonHugePages` fue cero en las dos lecturas de esta ejecución.

| Campo de la región | Tras mapear | Tras escribir |
| --- | ---: | ---: |
| `Size` | 8.192 KiB | 8.192 KiB |
| `Rss` | 0 KiB | 8.192 KiB |
| `Pss` | 0 KiB | 8.192 KiB |
| `Private_Dirty` | 0 KiB | 8.192 KiB |

<iframe src="/assets/interactive/linux-mmap-residencia/explorer.html" title="Área virtual y páginas residentes antes y después de escribir" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/linux-mmap-residencia/explorer.html). Muestra una ejecución archivada, no inspecciona el dispositivo del lector.

## Una dirección disponible no implica una página residente

[`mmap`](https://man7.org/linux/man-pages/man2/mmap.2.html) crea un mapeo en el espacio de direcciones virtuales del proceso. En este experimento, antes de escribir, `smaps` muestra un área de 8 MiB sin páginas residentes contabilizadas en ella. Después de escribir en cada página base, contabiliza 8 MiB residentes y privados modificados.

La observación es consistente con la asignación diferida de páginas para este mapeo, pero **no establece que cualquier reserva de cualquier aplicación se comporte así**. El tipo de mapeo, el acceso, la política del kernel, las páginas enormes, el intercambio y la presión de memoria influyen. Una lectura de páginas anónimas tampoco debe tratarse como equivalente a una escritura: el kernel puede satisfacerla de otra forma.

[`smaps`](https://man7.org/linux/man-pages/man5/proc_pid_smaps.5.html) describe, entre otros campos, el tamaño virtual del área (`Size`), su parte residente (`Rss`) y una atribución proporcional de páginas compartidas (`Pss`). En el ejemplo el área observada es privada y los valores de RSS y PSS coinciden; eso no ocurrirá necesariamente con bibliotecas o páginas compartidas. `Private_Dirty` describe páginas privadas modificadas, no un coste de disco medido.

## Reproducir la observación

Archivo: `packages/linux-mmap-residencia/experiment.py` del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/linux-mmap-residencia), fragmento de la parte central.

```python
with mmap.mmap(-1, size, flags=mmap.MAP_PRIVATE | mmap.MAP_ANONYMOUS,
               prot=mmap.PROT_READ | mmap.PROT_WRITE) as region:
    # El laboratorio solicita MADV_NOHUGEPAGE si está disponible.
    address = ctypes.addressof(ctypes.c_char.from_buffer(region))
    before = snapshot_for(address)
    for offset in range(0, size, page):
        region[offset] = 1
    after = snapshot_for(address)
```

`snapshot_for` representa la lectura y búsqueda de la entrada que contiene la dirección; el archivo completo implementa esa operación como `snapshot` y `mapping_at`. El contexto cierra el mapeo al terminar. Las cifras se refieren a esa entrada de `smaps`, no a todos los mapeos del proceso. La lectura no es una fotografía atómica de todo el sistema.

Con Linux, `/proc/self/smaps` disponible y Python 3, desde `packages/linux-mmap-residencia` del repositorio de ejemplos:

```bash
python3 run.py
python3 -m unittest -v
```

Las pruebas comprueban la selección de una entrada por dirección y, en este entorno, que el área sigue teniendo el mismo tamaño y su RSS aumenta. Las cifras pueden variar por configuración y carga; si `/proc` está restringido o falta `smaps`, el experimento no puede leer esa evidencia. No prueba comportamiento en macOS o Windows, ni mide fallos de página, latencia, memoria del contenedor o consumo de una aplicación real.

## Cómo utilizar esta distinción

Para investigar un proceso, observa primero qué métrica es relevante: el tamaño virtual describe direcciones mapeadas; RSS cuenta páginas residentes atribuidas a las áreas, incluidas las compartidas; PSS reparte proporcionalmente páginas compartidas. Sumar RSS de procesos puede contar varias veces una página compartida. Ninguna de estas cifras basta para explicar por sí sola el consumo atribuido a un contenedor o una fuga de objetos.

Relaciona después los cambios con el ciclo de vida de la aplicación, límites efectivos y otras fuentes de memoria. Una instantánea de heap de JavaScript, por ejemplo, responde a preguntas distintas de `smaps`: sigue con [retención y snapshots](/posts/memory-profiling-heap-snapshots-retencion-cache).

**Ejercicio:** modifica una copia local del experimento para escribir solo en la mitad de los offsets. Compara el RSS con la ejecución completa e indica explícitamente el kernel, tamaño de página y campos observados. No consideres un resultado distinto un fallo hasta revisar la configuración de páginas y la región efectivamente encontrada.

## Referencias

Consultadas el 21 y el 30 de diciembre de 2026: [Linux `mmap(2)`](https://man7.org/linux/man-pages/man2/mmap.2.html), [Linux `proc_pid_smaps(5)`](https://man7.org/linux/man-pages/man5/proc_pid_smaps.5.html) y [Python `mmap`](https://docs.python.org/3/library/mmap.html).
