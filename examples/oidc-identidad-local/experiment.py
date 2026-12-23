"""Mapea claims ficticios ya verificados; no implementa OIDC ni login."""
import sqlite3


class Store:
    def __init__(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute('PRAGMA foreign_keys = ON')
        self.db.execute('CREATE TABLE accounts (id INTEGER PRIMARY KEY)')
        self.db.execute('''CREATE TABLE identities (
            issuer TEXT NOT NULL COLLATE BINARY,
            subject TEXT NOT NULL COLLATE BINARY,
            email TEXT,
            account_id INTEGER NOT NULL REFERENCES accounts(id),
            PRIMARY KEY (issuer, subject)
        )''')

    def resolve(self, issuer, subject, email):
        if not isinstance(issuer, str) or not issuer or not isinstance(subject, str) or not subject:
            raise ValueError('issuer and subject required')
        if email is not None and not isinstance(email, str):
            raise ValueError('email must be text or None')
        with self.db:
            row = self.db.execute('SELECT account_id FROM identities WHERE issuer = ? AND subject = ?',
                                  (issuer, subject)).fetchone()
            if row is not None:
                self.db.execute('UPDATE identities SET email = ? WHERE issuer = ? AND subject = ?',
                                (email, issuer, subject))
                return row[0]
            account = self.db.execute('INSERT INTO accounts DEFAULT VALUES').lastrowid
            self.db.execute('INSERT INTO identities VALUES (?, ?, ?, ?)', (issuer, subject, email, account))
            return account

    def counts(self):
        return (self.db.execute('SELECT count(*) FROM accounts').fetchone()[0],
                self.db.execute('SELECT count(*) FROM identities').fetchone()[0])

    def close(self):
        self.db.close()


def scenario():
    store = Store()
    try:
        inputs = [
            ('https://id-a.example', 'user-7', 'old@example.test'),
            ('https://id-a.example', 'user-7', 'new@example.test'),
            ('https://id-b.example', 'user-7', 'new@example.test'),
            ('https://id-a.example', 'user-8', 'new@example.test'),
        ]
        return [dict(issuer=issuer, subject=subject, email=email,
                     account=store.resolve(issuer, subject, email))
                for issuer, subject, email in inputs]
    finally:
        store.close()
