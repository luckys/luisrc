"""Cola y efecto locales en SQLite para estudiar una interrupción entre commit y ACK."""
import time
import sqlite3
import sys

MESSAGE_ID = 'msg-1'


def initialize(path):
    with sqlite3.connect(path) as db:
        db.executescript('''
            CREATE TABLE queue (message_id TEXT PRIMARY KEY, state TEXT NOT NULL);
            CREATE TABLE totals (id INTEGER PRIMARY KEY, total INTEGER NOT NULL);
            CREATE TABLE inbox (consumer TEXT NOT NULL, message_id TEXT NOT NULL,
                                PRIMARY KEY (consumer, message_id));
            INSERT INTO queue VALUES ('msg-1', 'pending');
            INSERT INTO totals VALUES (1, 0);
        ''')


def snapshot(path):
    with sqlite3.connect(path) as db:
        return {'total': db.execute('SELECT total FROM totals WHERE id=1').fetchone()[0],
                'state': db.execute('SELECT state FROM queue WHERE message_id=?', (MESSAGE_ID,)).fetchone()[0],
                'inbox_count': db.execute('SELECT count(*) FROM inbox').fetchone()[0]}


def apply_effect(path, mode, fail_before_commit=False):
    if mode not in ('naive', 'inbox'):
        raise ValueError('modo desconocido')
    with sqlite3.connect(path) as db:
        db.execute('BEGIN IMMEDIATE')
        if mode == 'inbox':
            inserted = db.execute('INSERT INTO inbox VALUES (?, ?) ON CONFLICT DO NOTHING', ('projection', MESSAGE_ID)).rowcount
        else:
            inserted = 1
        if inserted:
            db.execute('UPDATE totals SET total = total + 1 WHERE id = 1')
        if fail_before_commit:
            raise RuntimeError('fallo antes del commit')
        # La salida del context manager confirma la transacción antes de regresar.


def acknowledge(path):
    with sqlite3.connect(path) as db:
        db.execute("UPDATE queue SET state='acked' WHERE message_id=?", (MESSAGE_ID,))


def process(path, mode, pause_after_effect=False):
    apply_effect(path, mode)
    if pause_after_effect:
        print('COMMIT_OK', flush=True)
        time.sleep(60)  # El controlador terminará el proceso antes del ACK.
    acknowledge(path)


if __name__ == '__main__':
    process(sys.argv[1], sys.argv[2], pause_after_effect=(sys.argv[3] == 'pause'))
