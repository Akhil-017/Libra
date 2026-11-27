import os
import psycopg
from psycopg.rows import dict_row

DATABASE_URL = os.getenv("DATABASE_URL")

def get_connection():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL environment variable is missing")

    url = DATABASE_URL.replace("postgres://", "postgresql://", 1)

    return psycopg.connect(
        url,
        row_factory=dict_row
    )


def create_tables():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS books (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            copies INTEGER NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS loans (
            id TEXT PRIMARY KEY,
            book_id TEXT NOT NULL,
            borrower_alias TEXT NOT NULL,
            checkout_day INTEGER NOT NULL,
            due_day INTEGER NOT NULL,
            returned INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (book_id) REFERENCES books(id)
        )
    """)

    conn.commit()
    conn.close()


def insert_books():
    conn = get_connection()
    cursor = conn.cursor()

    books = [
        ("B1", "Python Basics", 2),
        ("B2", "Design Notes", 1),
        ("B3", "Data Stories", 3)
    ]

    for book in books:
        cursor.execute("""
            INSERT INTO books (id, title, copies)
            VALUES (%s, %s, %s)
            ON CONFLICT (id) DO NOTHING
        """, book)

    conn.commit()
    conn.close()


if __name__ == "__main__":
    create_tables()
    insert_books()
    print("Database and tables created successfully!")
