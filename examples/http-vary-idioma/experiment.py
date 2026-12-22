from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        lang = self.headers.get('Accept-Language')
        if lang not in ('es', 'en'):
            self.send_error(400)
            return
        etag = f'"{lang}-1"'
        self.server.requests.append([lang, self.headers.get('If-None-Match')])
        match = self.headers.get('If-None-Match') == etag
        body = {'es': 'Hola', 'en': 'Hello'}[lang].encode('utf-8')
        self.send_response(304 if match else 200)
        self.send_header('Cache-Control', 'public, max-age=60')
        self.send_header('Vary', 'Accept-Language')
        self.send_header('ETag', etag)
        if not match:
            self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if not match:
            self.wfile.write(body)
    def log_message(self, fmt, *args):
        pass


class TeachingCache:
    # Solo GET /greeting, dos idiomas, un origen y reloj simulado.
    def __init__(self, port, use_language):
        self.port, self.use_language, self.entries = port, use_language, {}

    def get(self, language, now):
        key = ('/greeting', language) if self.use_language else ('/greeting',)
        old = self.entries.get(key)
        if old is not None and now - old['at'] < 60:
            return {'body': old['body'], 'source': 'cache', 'status': None}
        headers = {'Accept-Language': language}
        if old is not None:
            headers['If-None-Match'] = old['etag']
        conn = HTTPConnection('127.0.0.1', self.port, timeout=2)
        try:
            conn.request('GET', '/greeting', headers=headers)
            response = conn.getresponse()
            body = response.read().decode('utf-8')
            status, vary, etag = response.status, response.getheader('Vary'), response.getheader('ETag')
        finally:
            conn.close()
        if vary != 'Accept-Language' or status not in (200, 304):
            raise RuntimeError('Respuesta fuera del contrato del experimento')
        if status == 304:
            if old is None or body:
                raise RuntimeError('304 sin copia previa o con cuerpo')
            body = old['body']
        self.entries[key] = {'body': body, 'etag': etag, 'at': now}
        return {'body': body, 'source': 'revalidated' if status == 304 else 'origin', 'status': status}


def run():
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    server.requests = []
    thread = Thread(target=server.serve_forever, kwargs={'poll_interval': 0.01}, daemon=True)
    thread.start()
    try:
        bad = TeachingCache(server.server_port, use_language=False)
        good = TeachingCache(server.server_port, use_language=True)
        bad_results = [bad.get('es', 0), bad.get('en', 1)]
        good_results = [good.get('es', 0), good.get('en', 1), good.get('es', 61), good.get('en', 62)]
        return {'bad': bad_results, 'good': good_results, 'origin_requests': server.requests}
    finally:
        server.shutdown()
        thread.join(timeout=2)
        server.server_close()
