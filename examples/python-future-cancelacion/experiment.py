from concurrent.futures import ThreadPoolExecutor
from threading import Event


def compare():
    started, release, pending_ran = Event(), Event(), Event()

    def running():
        started.set()
        if not release.wait(5):
            raise TimeoutError('No se liberó el trabajo en ejecución')
        return 'finished'

    with ThreadPoolExecutor(max_workers=1) as pool:
        first = pool.submit(running)
        try:
            if not started.wait(2):
                raise TimeoutError('El hilo no comenzó')
            pending = pool.submit(pending_ran.set)
            running_cancel = first.cancel()
            pending_cancel = pending.cancel()
        finally:
            release.set()
        running_finished = first.result(timeout=2) == 'finished'
        # Este marcador confirma que el único hilo ya atendió la cola anterior.
        pool.submit(lambda: None).result(timeout=2)
        return {
            'running_cancel': running_cancel,
            'pending_cancel': pending_cancel,
            'pending_cancelled': pending.cancelled(),
            'pending_ran': pending_ran.is_set(),
            'running_finished': running_finished,
        }
