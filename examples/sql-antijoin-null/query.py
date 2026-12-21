"""Comparaciones SQL reales en SQLite en memoria; no accede a bases de datos externas."""
import json
import sqlite3


def evaluate(order_keys):
    with sqlite3.connect(':memory:') as db:
        db.executescript('''
            CREATE TABLE candidates (name TEXT NOT NULL, customer_key INTEGER);
            CREATE TABLE orders (customer_key INTEGER);
            INSERT INTO candidates VALUES ('Ana', 1), ('Beto', 2), ('Sin clave', NULL);
        ''')
        db.executemany('INSERT INTO orders VALUES (?)', [(key,) for key in order_keys])
        sql = '''
        SELECT c.name, c.customer_key,
          c.customer_key NOT IN (SELECT o.customer_key FROM orders o) AS not_in,
          NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_key = c.customer_key) AS not_exists,
          c.customer_key NOT IN (SELECT o.customer_key FROM orders o WHERE o.customer_key IS NOT NULL) AS filtered_not_in,
          c.customer_key IS NOT NULL AND NOT EXISTS
            (SELECT 1 FROM orders o WHERE o.customer_key = c.customer_key) AS known_key_not_exists
        FROM candidates c ORDER BY c.name
        '''
        columns = ('name', 'customer_key', 'not_in', 'not_exists', 'filtered_not_in', 'known_key_not_exists')
        return [dict(zip(columns, row)) for row in db.execute(sql)]


def examples():
    return {'sqlite_version': sqlite3.sqlite_version,
            'scenarios': {'null_on_right': evaluate([1, None]),
                          'no_null_on_right': evaluate([1]),
                          'empty_right': evaluate([])}}


if __name__ == '__main__':
    print(json.dumps(examples(), ensure_ascii=False, indent=2))
