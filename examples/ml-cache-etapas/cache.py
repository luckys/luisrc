"""Caché didáctica en memoria para una transformación determinista de datos."""
import hashlib
import json


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')


def stage_key(path, snapshot, factor, code_version, policy):
    if policy == 'path_only':
        identity = {'path': path}
    elif policy == 'declared_inputs':
        identity = {'snapshot': snapshot, 'factor': factor, 'code_version': code_version}
    else:
        raise ValueError('política desconocida')
    return hashlib.sha256(canonical(identity)).hexdigest()


def run(cache, *, path, snapshot, factor, code_version, policy, fail=False):
    key = stage_key(path, snapshot, factor, code_version, policy)
    if key in cache:
        return {'reused': True, 'output': list(cache[key])}
    if fail:
        raise RuntimeError('fallo simulado antes de publicar')
    result = [value * factor for value in snapshot]
    cache[key] = tuple(result)
    return {'reused': False, 'output': result}


def demonstrate(policy):
    cache = {}
    first = run(cache, path='data.csv', snapshot=[1, 2], factor=2, code_version='v1', policy=policy)
    second = run(cache, path='data.csv', snapshot=[1, 3], factor=2, code_version='v1', policy=policy)
    return {'policy': policy, 'first': first, 'after_source_change': second}


if __name__ == '__main__':
    print(json.dumps([demonstrate('path_only'), demonstrate('declared_inputs')], indent=2))
