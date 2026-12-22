import json
import os
from pathlib import Path
import re
import subprocess
import sys


def run():
    worker = Path(__file__).with_name('worker.py')
    with subprocess.Popen([sys.executable, '-u', str(worker)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True) as child:
        try:
            line = child.stdout.readline()
            if not line:
                raise RuntimeError('El proceso hijo no comunicó su puerto')
            port = json.loads(line)['port']
            proc = Path('/proc') / str(child.pid)
            inodes = set()
            for fd in (proc / 'fd').iterdir():
                try:
                    match = re.fullmatch(r'socket:\[(\d+)\]', os.readlink(fd))
                except FileNotFoundError:
                    continue
                if match:
                    inodes.add(match.group(1))
            listeners = []
            for line in (proc / 'net/tcp').read_text(encoding='ascii').splitlines()[1:]:
                parts = line.split()
                if len(parts) >= 10 and parts[3] == '0A' and int(parts[1].split(':')[1], 16) == port:
                    listeners.append(parts[9])
            return {'has_listening_port': bool(listeners),
                    'has_socket_descriptor': bool(inodes),
                    'same_socket_inode': bool(inodes.intersection(listeners))}
        finally:
            if child.poll() is None:
                child.stdin.write('cerrar\n')
                child.stdin.flush()
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=5)
