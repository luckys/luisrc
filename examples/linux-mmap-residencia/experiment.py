import ctypes
import mmap
import os
import platform
import re

HEADER = re.compile(r'^([0-9a-f]+)-([0-9a-f]+)\s')
FIELDS = {'Size', 'Rss', 'Pss', 'Private_Dirty', 'AnonHugePages'}


def mapping_at(text, address):
    current = None
    values = {}
    for line in text.splitlines():
        match = HEADER.match(line)
        if match:
            if current:
                break
            start, end = (int(value, 16) for value in match.groups())
            current = start <= address < end
        elif current and ':' in line:
            key, _, value = line.partition(':')
            if key in FIELDS:
                parts = value.split()
                if len(parts) != 2 or parts[1] != 'kB':
                    raise ValueError(f'Unidad inesperada: {line}')
                values[key] = int(parts[0])
    if not FIELDS <= values.keys():
        raise ValueError('No se encontró un mapa con todas las métricas')
    return values


def measure(size=8 * 1024 * 1024):
    page = os.sysconf('SC_PAGE_SIZE')
    if size < page or size % page:
        raise ValueError('El tamaño debe ser múltiplo del tamaño de página')
    with mmap.mmap(-1, size, flags=mmap.MAP_PRIVATE | mmap.MAP_ANONYMOUS,
                   prot=mmap.PROT_READ | mmap.PROT_WRITE) as region:
        nohuge = hasattr(region, 'madvise') and hasattr(mmap, 'MADV_NOHUGEPAGE')
        if nohuge:
            region.madvise(mmap.MADV_NOHUGEPAGE)
        address = ctypes.addressof(ctypes.c_char.from_buffer(region))
        def snapshot():
            with open('/proc/self/smaps', encoding='ascii') as source:
                return mapping_at(source.read(), address)
        before = snapshot()
        for offset in range(0, size, page):
            region[offset] = 1
        after = snapshot()
        return {'kernel': platform.release(), 'python': platform.python_version(),
                'page_bytes': page, 'requested_bytes': size,
                'madvise_nohuge': nohuge, 'before': before, 'after': after}
