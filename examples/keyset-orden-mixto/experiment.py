"""Recorridos SQL deterministas en SQLite, sin escrituras entre páginas."""
import sqlite3
from contextlib import closing

ROWS = [(1, 3, 10), (2, 3, 10), (3, 3, 20), (4, 2, 5),
        (5, 2, 5), (6, 2, 20), (7, 1, 10)]
ORDER = 'ORDER BY priority DESC, created ASC, id ASC'
CORRECT = '''priority < ?
          OR (priority = ? AND created > ?)
          OR (priority = ? AND created = ? AND id > ?)'''
WRONG = '(priority, created, id) < (?, ?, ?)'


def database():
    db = sqlite3.connect(':memory:')
    db.execute('CREATE TABLE jobs (id INTEGER PRIMARY KEY, priority INTEGER NOT NULL, created INTEGER NOT NULL)')
    db.executemany('INSERT INTO jobs VALUES (?, ?, ?)', ROWS)
    return db


def following(db, cursor, size, wrong=False):
    priority, created, row_id = cursor
    predicate = WRONG if wrong else CORRECT
    parameters = ((priority, created, row_id) if wrong else
                  (priority, priority, created, priority, created, row_id))
    return db.execute(f'SELECT id, priority, created FROM jobs WHERE {predicate} {ORDER} LIMIT ?',
                      (*parameters, size)).fetchall()


def paginate(db, size, wrong=False):
    rows = db.execute(f'SELECT id, priority, created FROM jobs {ORDER} LIMIT ?', (size,)).fetchall()
    pages = []
    while rows:
        pages.append([row[0] for row in rows])
        last_id, priority, created = rows[-1]
        rows = following(db, (priority, created, last_id), size, wrong)
    return pages


def run(size=2):
    if not isinstance(size, int) or isinstance(size, bool) or size < 1:
        raise ValueError('size must be a positive integer')
    with closing(database()) as db:
        all_ids = [row[0] for row in db.execute(f'SELECT id FROM jobs {ORDER}')]
        pages = paginate(db, size)
        wrong_pages = paginate(db, size, wrong=True)
        return {'size': size, 'all_ids': all_ids, 'pages': pages,
                'correct_ids': [item for page in pages for item in page],
                'wrong_pages': wrong_pages, 'wrong_ids': [item for page in wrong_pages for item in page]}


def compare_all_cursors():
    with closing(database()) as db:
        rows = db.execute(f'SELECT id, priority, created FROM jobs {ORDER}').fetchall()
        for index, (row_id, priority, created) in enumerate(rows):
            if following(db, (priority, created, row_id), len(rows)) != rows[index + 1:]:
                return False
        return True
