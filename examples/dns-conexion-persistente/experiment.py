from contextlib import ExitStack
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def do_GET(self):
        self.server.hosts.append(self.headers.get('Host'))
        body = self.server.label.encode('ascii')
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, fmt, *args):
        pass


def start(stack, host, port, label, hosts):
    server = ThreadingHTTPServer((host, port), Handler)
    server.label, server.hosts = label, hosts
    thread = Thread(target=server.serve_forever, kwargs={'poll_interval': 0.01}, daemon=True)
    thread.start()
    def stop():
        server.shutdown()
        thread.join(timeout=2)
        server.server_close()
    stack.callback(stop)
    return server


def run():
    hosts, resolutions = [], []
    address = '127.0.0.1'
    def resolve():
        resolutions.append(address)
        return address
    with ExitStack() as stack:
        a = start(stack, '127.0.0.1', 0, 'A', hosts)
        port = a.server_address[1]
        start(stack, '127.0.0.2', port, 'B', hosts)
        first = HTTPConnection(resolve(), port, timeout=2)
        stack.callback(first.close)
        def request(conn):
            conn.request('GET', '/', headers={'Host': 'service.example.test'})
            response = conn.getresponse()
            if response.status != 200:
                raise RuntimeError(f'HTTP inesperado: {response.status}')
            return response.read().decode('ascii'), conn.sock.getsockname()
        before, first_socket = request(first)
        address = '127.0.0.2'
        still_old, second_socket = request(first)
        second = HTTPConnection(resolve(), port, timeout=2)
        stack.callback(second.close)
        new, _ = request(second)
        return {'responses': [before, still_old, new],
                'same_socket_first_two': first_socket == second_socket,
                'resolutions': resolutions, 'hosts': hosts}
