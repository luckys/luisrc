import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def run():
    with tempfile.TemporaryDirectory(prefix='log-descriptor-') as tmp:
        root = Path(tmp)
        current = root / 'service.log'
        rotated = root / 'service.log.1'
        worker = Path(__file__).with_name('worker.py')
        with subprocess.Popen([sys.executable, '-u', str(worker), str(current)], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as process:
            def send(op, value=None):
                process.stdin.write(json.dumps({'op': op, 'value': value}) + '\n')
                process.stdin.flush()
                line = process.stdout.readline()
                if not line:
                    raise RuntimeError('El proceso escritor terminó antes de responder')
                return json.loads(line)
            try:
                initial = send('write', 'antes\n')
                os.rename(current, rotated)
                current.write_text('', encoding='utf-8')
                old_after_rotation = send('write', 'despues\n')
                new_before_reopen = current.read_text(encoding='utf-8')
                rotated.unlink()
                deleted = send('inspect')
                reopened = send('reopen')
                new_after_write = send('write', 'nuevo\n')
                visible = current.read_text(encoding='utf-8')
                return {'same_old_identity': (initial['device'], initial['inode']) == (old_after_rotation['device'], old_after_rotation['inode']) == (deleted['device'], deleted['inode']),
                        'different_new_identity': (initial['device'], initial['inode']) != (reopened['device'], reopened['inode']),
                        'old_after_rotation': old_after_rotation['content'], 'new_before_reopen': new_before_reopen,
                        'deleted_open': deleted['deleted'], 'deleted_links': deleted['links'], 'deleted_content': deleted['content'],
                        'new_after_reopen': new_after_write['content'], 'visible_content': visible}
            finally:
                process.stdin.close()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
