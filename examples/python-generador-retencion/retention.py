"""Observar la vida de un objeto sin conservarlo mediante una referencia fuerte."""
import gc
import inspect
import json
import platform
import weakref


class Batch:
    def __init__(self, size):
        self.data = bytearray(size)


def pending_batch(size=1024 * 1024):
    batch = Batch(size)
    yield weakref.ref(batch)
    yield len(batch.data)  # La continuación necesita el objeto todavía.


def demo(extra_owner=False):
    generator = pending_batch()
    observe = next(generator)
    owner = observe() if extra_owner else None
    gc.collect()
    suspended = {'state': inspect.getgeneratorstate(generator), 'alive': observe() is not None}
    generator.close()
    gc.collect()
    after_close = {'state': inspect.getgeneratorstate(generator), 'alive': observe() is not None,
                   'frame_is_none': generator.gi_frame is None,
                   'gc_reports_batch_referent': any(isinstance(item, Batch) for item in gc.get_referents(generator))}
    generator = None
    gc.collect()
    after_generator_release = {'alive': observe() is not None}
    owner = None
    gc.collect()
    after_owner_release = {'alive': observe() is not None}
    return {'extra_owner': extra_owner, 'suspended': suspended,
            'after_close': after_close, 'after_generator_release': after_generator_release,
            'after_owner_release': after_owner_release}


if __name__ == '__main__':
    print(json.dumps({'implementation': platform.python_implementation(), 'python': platform.python_version(),
                      'scenarios': [demo(False), demo(True)]}, ensure_ascii=False, indent=2))
