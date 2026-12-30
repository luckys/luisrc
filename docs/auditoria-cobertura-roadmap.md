# Comprobación de cobertura del roadmap editorial

La herramienta `node scripts/check-roadmap-coverage.mjs` compara las 175 fichas
`P001`–`P175` del roadmap con el campo `id` de los artículos en español. Usa
IDs numerados y doce correspondencias explícitas para series anteriores con IDs
como `DB-MODEL` o `LLMOPS-TRACES`. Con `--json` incluye los archivos asociados a
cada ficha, su ID y su indicador de borrador.

En la comprobación del 30 de diciembre de 2026 se encontró al menos un artículo
para cada ficha: 163 por ID numerado y 12 por correspondencia explícita. Esto
**solo demuestra existencia de un archivo asociado**. Una ficha puede requerir
varios artículos, conceptos, pruebas, recursos o un laboratorio que no están
completos aunque tenga un archivo. No revisa calidad, exactitud, publicación,
traducción, cumplimiento de todos los criterios ni duplicación con los cursos.
Las correspondencias explícitas requieren revisión si cambian los IDs o la
organización de las series.

Una comprobación local adicional recorrió los 682 archivos españoles existentes:
no encontró destinos ausentes en 1.557 referencias directas detectadas a
`/assets/`, ni slugs inexistentes en enlaces Markdown detectados a `/posts/`.
La búsqueda cubrió formas literales habituales, no rutas dinámicas, `srcset`,
redirecciones, enlaces externos, páginas publicadas ni funcionalidad real de los
recursos. Las páginas que enlazan borradores pueden seguir sin existir en el
build de producción si este excluye borradores.

Para avanzar hacia la finalización hay que revisar ficha por ficha el temario,
los laboratorios y sus pruebas, las fuentes y la calidad editorial; verificar
recursos interactivos en ejecución; y resolver los huecos detectados. En
particular, el caso PaySafe cuenta con pruebas y componentes simulados, pero no
con todas las garantías y validaciones operativas previstas en el roadmap.
