import sqlite3

DB_NAME = "library.db"

def get_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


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

    cursor.executemany("""
        INSERT OR IGNORE INTO books (id, title, copies)
        VALUES (?, ?, ?)
    """, books)

    conn.commit()
    conn.close()


if __name__ == "__main__":
    create_tables()
    insert_books()
    print("Database and tables created successfully!")