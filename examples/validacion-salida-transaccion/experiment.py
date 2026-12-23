"""SQLite real en memoria; los errores de salida y transporte se inyectan."""
import sqlite3

CASES = {'validate_after_commit', 'validate_before_commit', 'lost_response', 'success'}


def validate_output(value):
    if not isinstance(value['reserved'], int) or value['reserved'] < 1:
        raise ValueError('invalid_output')


def run(case):
    if case not in CASES:
        raise ValueError('unknown_case')
    db = sqlite3.connect(':memory:', isolation_level=None)
    events = []
    try:
        db.execute('CREATE TABLE inventory (sku TEXT PRIMARY KEY, stock INTEGER NOT NULL)')
        db.execute('INSERT INTO inventory VALUES (?, ?)', ('BOOK', 3))
        db.execute('BEGIN')
        events.append('begin')
        try:
            db.execute('UPDATE inventory SET stock = stock - 1 WHERE sku = ?', ('BOOK',))
            events.append('update')
            # Un fallo inyectado simula un bug al construir el DTO de salida.
            output = {'reserved': 0 if case.startswith('validate_') else 1}
            if case == 'validate_after_commit':
                db.execute('COMMIT')
                events.append('commit')
            validate_output(output)
            events.append('output_validado')
            if db.in_transaction:
                db.execute('COMMIT')
                events.append('commit')
            outcome = 'sin_respuesta' if case == 'lost_response' else 'respuesta_correcta'
        except ValueError:
            events.append('error_salida')
            if db.in_transaction:
                db.execute('ROLLBACK')
                events.append('rollback')
            outcome = 'error_salida'
        stock = db.execute('SELECT stock FROM inventory WHERE sku = ?', ('BOOK',)).fetchone()[0]
        return {'events': events, 'outcome': outcome, 'stock': stock}
    finally:
        db.close()
