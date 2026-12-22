import json
import socket
import sys

with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
    server.bind(('127.0.0.1', 0))
    server.listen()
    print(json.dumps({'port': server.getsockname()[1]}), flush=True)
    sys.stdin.readline()
