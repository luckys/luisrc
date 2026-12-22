import json
import platform
from registry import Registry, register

registry = Registry()
try:
    register(registry, 'alpha', 0)
except ValueError:
    invalid_count = len(registry.entries)
first = register(registry, 'alpha', 3)
second = register(registry, 'alpha', 3)
try:
    register(registry, 'alpha', 4)
except ValueError:
    conflict_rejected = True
else:
    conflict_rejected = False
print(json.dumps({'python': platform.python_version(), 'result': {
    'after_invalid': invalid_count, 'after_retry': len(registry.entries),
    'same_object': first is second, 'conflict_rejected': conflict_rejected,
    'stored_timeout': registry.entries['alpha'].timeout,
}}, indent=2))
