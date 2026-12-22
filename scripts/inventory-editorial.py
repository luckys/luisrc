#!/usr/bin/env python3
"""Map roadmap IDs to candidate posts without declaring editorial completion."""
from collections import defaultdict
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
ROADMAP = ROOT / 'docs/roadmap-editorial-ingenieria-paysafe-ia.md'
POSTS = ROOT / 'src/content/posts/es'
OUTPUT = ROOT / 'docs/inventario-roadmap-articulos.md'
ALIASES = {
    '032': 'modelado-relacional-integridad-datos.md',
    '034': 'normalizacion-desnormalizacion-datos.md',
    '035': 'indices-postgresql-fundamentos.md',
    '036': 'explain-analyze-postgresql.md',
    '037': 'propiedades-acid-bases-de-datos.md',
    '038': 'concurrencia-bloqueos-postgresql.md',
    '039': 'redis-cache-consistencia.md',
    '040': 'elegir-sql-nosql-motores-especializados.md',
    '041': 'migraciones-base-datos-sin-romper-aplicacion.md',
    '042': 'disenar-api-pagos-requisitos-estimaciones.md',
    '049': 'idempotencia-api-claves-efectos.md',
    '052': 'transactional-outbox-inbox-eventos.md',
    '121': 'llmops-experimento-latencia-coste-pipelines.md',
}


def collect():
    entries = re.findall(r'^#### P(\d{3})\. (.+)$', ROADMAP.read_text(encoding='utf-8'), re.M)
    if len(entries) != 175 or len({i for i, _ in entries}) != 175:
        raise ValueError('El catálogo no contiene 175 fichas únicas')
    by_id = defaultdict(list)
    for path in sorted(POSTS.glob('*.md*')):
        text = path.read_text(encoding='utf-8')
        front = text.split('---', 2)[1] if text.startswith('---') else ''
        match = re.search(r'^id:\s*["\']?P(\d{3})(?:[-"\'\s]|$)', front, re.M)
        if match:
            by_id[match.group(1)].append(path)
    result = []
    for number, title in entries:
        matches = by_id.get(number, [])
        if not matches and number in ALIASES:
            alias = POSTS / ALIASES[number]
            if not alias.is_file():
                raise FileNotFoundError(alias)
            matches = [alias]
        result.append((number, title, matches))
    return result


def render(entries):
    matched = sum(bool(paths) for _, _, paths in entries)
    lines = [
        '# Inventario de fichas y artículos candidatos', '',
        'Inventario generado desde el catálogo del roadmap y los metadatos de los artículos en español.',
        'Una coincidencia indica **existencia de un candidato**, no cobertura completa, revisión técnica,',
        'cumplimiento del laboratorio ni preparación para publicar. Todos esos puntos requieren revisión.', '',
        f'- Fichas: {len(entries)}; fichas con al menos un candidato: {matched}; sin candidato: {len(entries) - matched}.',
        '- Los IDs P032, P034–P042, P049, P052 y P121 usan correspondencias manuales porque sus artículos emplean otros identificadores.',
        '- Una ficha puede tener varios artículos; el ID compartido no garantiza que uno de ellos cubra todo el temario.',
        '- El estado de borrador y las dependencias deben verificarse en cada archivo; este inventario no cambia la publicación.', '',
        'Regenerar desde la raíz con `python3 scripts/inventory-editorial.py`.', '',
        '| Ficha | Título del roadmap | Artículos candidatos |',
        '| --- | --- | --- |',
    ]
    for number, title, paths in entries:
        links = ', '.join(f'[{p.stem}](../src/content/posts/es/{p.name})' for p in paths) if paths else '**Sin candidato identificado**'
        lines.append(f'| P{number} | {title.replace("|", "\\|")} | {links} |')
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    OUTPUT.write_text(render(collect()), encoding='utf-8')
