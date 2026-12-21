import json
import selectors
import signal
import subprocess
import sys
import tempfile
from pathlib import Path
from worker import initialize, process, snapshot


def experiment(mode):
    with tempfile.TemporaryDirectory() as folder:
        path = str(Path(folder) / 'queue.sqlite')
        initialize(path)
        worker = Path(__file__).with_name('worker.py')
        child = subprocess.Popen([sys.executable, str(worker), path, mode, 'pause'],
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            with selectors.DefaultSelector() as selector:
                selector.register(child.stdout, selectors.EVENT_READ)
                if not selector.select(timeout=5) or child.stdout.readline().strip() != 'COMMIT_OK':
                    raise RuntimeError('El worker no confirmó el commit a tiempo')
            child.kill()
            child.communicate(timeout=5)
            if child.returncode != -signal.SIGKILL:
                raise RuntimeError(f'El worker no fue terminado como se esperaba: {child.returncode}')
        finally:
            if child.poll() is None:
                child.kill()
                child.communicate(timeout=5)
        after_crash = snapshot(path)
        process(path, mode)
        return {'mode': mode, 'after_crash': after_crash, 'after_retry': snapshot(path)}


if __name__ == '__main__':
    print(json.dumps([experiment('naive'), experiment('inbox')], ensure_ascii=False, indent=2))
