from dataclasses import dataclass


@dataclass(frozen=True)
class Plugin:
    name: str
    timeout: int


class Registry:
    def __init__(self):
        self.entries = {}


def register(registry, name, timeout):
    # La construcción de este ejemplo no realiza efectos externos.
    if not isinstance(name, str) or not name or type(timeout) is not int or timeout <= 0:
        raise ValueError('Configuración inválida')
    candidate = Plugin(name, timeout)
    existing = registry.entries.get(name)
    if existing is not None:
        if existing != candidate:
            raise ValueError('La clave ya tiene otra configuración')
        return existing
    registry.entries[name] = candidate
    return candidate
