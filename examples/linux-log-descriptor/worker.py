import json
import os
import sys

path = sys.argv[1]
fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_APPEND, 0o600)
try:
    for line in sys.stdin:
        command = json.loads(line)
        if command['op'] == 'write':
            os.write(fd, command['value'].encode('utf-8'))
        elif command['op'] == 'reopen':
            new_fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_APPEND, 0o600)
            os.close(fd)
            fd = new_fd
        elif command['op'] != 'inspect':
            raise ValueError('Comando desconocido')
        info = os.fstat(fd)
        print(json.dumps({'device': info.st_dev, 'inode': info.st_ino, 'links': info.st_nlink,
                          'content': os.pread(fd, info.st_size, 0).decode('utf-8'),
                          'deleted': os.readlink(f'/proc/self/fd/{fd}').endswith(' (deleted)')}), flush=True)
finally:
    os.close(fd)
