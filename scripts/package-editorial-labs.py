#!/usr/bin/env python3
"""Package editorial examples as reproducible archives for draft articles."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
LABS = (
    'api-conflictos-traza', 'api-enum-despliegue', 'cola-efecto-ack', 'dns-conexion-persistente', 'dsa-equivalencia', 'git-diff-review', 'git-etiquetas', 'git-merge-invariante',
    'http-if-match', 'http-vary-idioma', 'keyset-orden-mixto', 'javascript-snapshots', 'linux-log-descriptor', 'linux-proceso-socket',
    'ml-cache-etapas', 'ml-features-temporales', 'ml-puerta-subgrupos',
    'node-esm-identidad', 'node-libuv-pool', 'node-stream-backpressure',
    'node-utf8-finalizacion', 'node-workers-muestras', 'oidc-identidad-local', 'python-contexto-tareas', 'python-future-cancelacion',
    'sesion-plazos-actividad', 'python-generador-retencion', 'python-generador-recurso', 'python-cola-fallo', 'python-registro-explicito', 'rag-evaluacion', 'sql-antijoin-null',
    'typescript-frontera-json', 'validacion-acumulada', 'validacion-salida-transaccion', 'workflow-replay',
)


def files_for(lab):
    root = ROOT / 'examples' / lab
    if not root.is_dir():
        raise FileNotFoundError(root)
    return sorted(p for p in root.rglob('*') if p.is_file() and not p.is_symlink()
                  and '__pycache__' not in p.parts and p.suffix != '.pyc')


def build():
    target = ROOT / 'public/assets/laboratorios'
    target.mkdir(parents=True, exist_ok=True)
    for lab in LABS:
        files = files_for(lab)
        if not files:
            raise ValueError(f'Laboratorio vacío: {lab}')
        with ZipFile(target / f'{lab}.zip', 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
            for path in files:
                info = ZipInfo(path.relative_to(ROOT).as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.external_attr = (0o755 if path.stat().st_mode & 0o111 else 0o644) << 16
                archive.writestr(info, path.read_bytes())


if __name__ == '__main__':
    build()
