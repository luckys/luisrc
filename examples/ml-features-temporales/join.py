"""Ejemplo local SQLite: selección histórica con dos tiempos, sin dependencias externas."""
import json
import sqlite3
from pathlib import Path

HERE = Path(__file__).resolve().parent


def build_rows(data, require_available=True):
    db = sqlite3.connect(':memory:')
    try:
        db.executescript('''
            CREATE TABLE decisions (id TEXT PRIMARY KEY, entity TEXT NOT NULL, decision_min INTEGER NOT NULL);
            CREATE TABLE features (id INTEGER PRIMARY KEY, entity TEXT NOT NULL, event_min INTEGER NOT NULL,
                                   available_min INTEGER NOT NULL, value INTEGER NOT NULL);
        ''')
        db.executemany('INSERT INTO decisions VALUES (:id,:entity,:decision_min)', data['decisions'])
        db.executemany('INSERT INTO features VALUES (:id,:entity,:event_min,:available_min,:value)', data['features'])
        query = '''
        SELECT d.id, (
            SELECT f.id FROM features f
            WHERE f.entity = d.entity
              AND f.event_min <= d.decision_min
              AND f.event_min >= d.decision_min - :ttl
              AND (:require_available = 0 OR f.available_min <= d.decision_min)
            ORDER BY f.event_min DESC, f.available_min DESC, f.id DESC
            LIMIT 1
        ) AS feature_id
        FROM decisions d ORDER BY d.id
        '''
        return dict(db.execute(query, {'ttl': data['ttl_minutes'], 'require_available': int(require_available)}))
    finally:
        db.close()


if __name__ == '__main__':
    fixture = json.loads((HERE / 'cases.json').read_text(encoding='utf-8'))
    print(json.dumps({'event_only': build_rows(fixture, False), 'available': build_rows(fixture, True)}, ensure_ascii=False, indent=2))
