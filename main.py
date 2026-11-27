from fastapi.responses import FileResponse
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from database import get_connection, create_tables, insert_books
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
@app.get("/")
def home():
    return FileResponse("index.html")

@app.get("/style.css")
def stylesheet():
    return FileResponse("style.css")

@app.get("/script.js")
def javascript():
    return FileResponse("script.js")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
class BorrowerRequest(BaseModel):
    book_id: str
    borrower_alias: str
    checkout_day: int

class BookRequest(BaseModel):
    id: str
    title: str
    copies: int

create_tables()
insert_books()

@app.get("/health")
def read_health():
    return {"status": "healthy"}

@app.get("/books")
def read_books():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM books")
    books = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return {"books": books}

@app.post("/books")
def add_book(request: BookRequest):
    if request.copies <= 0:
        raise HTTPException(status_code=400, detail="Copies must be greater than zero")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM books WHERE id = ?", (request.id,))
    existing_book = cursor.fetchone()
    if existing_book:
        conn.close()
        raise HTTPException(status_code=400, detail="Book ID already exists")
    cursor.execute(
        "INSERT INTO books (id, title, copies) VALUES (?, ?, ?)",
        (request.id, request.title, request.copies)
    )
    conn.commit()
    conn.close()
    return {
        "message": "Book added successfully",
        "book": {
            "id": request.id,
            "title": request.title,
            "copies": request.copies
        }
    }

@app.delete("/books/{book_id}")
def delete_book(book_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM books WHERE id = ?", (book_id,))
    book = cursor.fetchone()
    if book is None:
        conn.close()
        raise HTTPException(status_code=404, detail="Book not found")
    cursor.execute("SELECT * FROM loans WHERE book_id = ?", (book_id,))
    related_loans = cursor.fetchall()
    if related_loans:
        conn.close()
        raise HTTPException(
            status_code=400,
            detail="Cannot delete book because loan records exist. Delete loan records first."
        )
    cursor.execute("DELETE FROM books WHERE id = ?", (book_id,))
    conn.commit()
    conn.close()
    return {
        "message": "Book deleted successfully",
        "book_id": book_id
    }

@app.get("/books/{book_id}")
def read_book(book_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM books WHERE id = ?", (book_id,))
    book = cursor.fetchone()
    conn.close()
    if book is None:
        raise HTTPException(status_code=404, detail="Book not found")
    return dict(book)

def count_active_loans(book_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT COUNT(*) FROM loans WHERE book_id = ? AND returned = 0",
        (book_id,)
    )
    count = cursor.fetchone()[0]
    conn.close()
    return count

def get_book_availability(book_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT copies FROM books WHERE id = ?", (book_id,))
    book = cursor.fetchone()
    conn.close()
    if book is None:
        raise HTTPException(status_code=404, detail="Book not found")
    active_loans = count_active_loans(book_id)
    return book["copies"] - active_loans

@app.get("/books/{book_id}/availability")
def check_availability(book_id: str):
    available = get_book_availability(book_id)
    return {"book_id": book_id, "available_copies": available}

@app.post("/borrow")
def borrow_book(request: BorrowerRequest):
    available = get_book_availability(request.book_id)
    if available <= 0:
        raise HTTPException(status_code=400, detail="Books are not available")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM loans")
    existing_ids = [int(row["id"][1:]) for row in cursor.fetchall() if row["id"].startswith("L") and row["id"][1:].isdigit()]
    next_id = max(existing_ids, default=0) + 1
    loan_id = f"L{next_id}"
    due_day = request.checkout_day + 7
    cursor.execute("""
        INSERT INTO loans (id, book_id, borrower_alias, checkout_day, due_day, returned)
        VALUES (?, ?, ?, ?, ?, 0)
    """, (
        loan_id,
        request.book_id,
        request.borrower_alias,
        request.checkout_day,
        due_day
    ))
    conn.commit()
    conn.close()
    return {
        "id": loan_id,
        "book_id": request.book_id,
        "borrower_alias": request.borrower_alias,
        "checkout_day": request.checkout_day,
        "due_day": due_day,
        "returned": False
    }

@app.post("/return/{loan_id}")
def return_book(loan_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM loans WHERE id = ?", (loan_id,))
    loan = cursor.fetchone()
    if loan is None:
        conn.close()
        raise HTTPException(status_code=404, detail="Loan not found")
    if loan["returned"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Book already returned")
    cursor.execute(
        "UPDATE loans SET returned = 1 WHERE id = ?",
        (loan_id,)
    )
    conn.commit()
    conn.close()
    updated_loan = dict(loan)
    updated_loan["returned"] = True
    return updated_loan

@app.get("/loans")
def read_loans():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM loans")
    loans = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return {"loans": loans}

@app.delete("/loans/{loan_id}")
def delete_loan(loan_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM loans WHERE id = ?", (loan_id,))
    loan = cursor.fetchone()
    if loan is None:
        conn.close()
        raise HTTPException(status_code=404, detail="Loan not found")
    cursor.execute("DELETE FROM loans WHERE id = ?", (loan_id,))
    conn.commit()
    conn.close()
    return {
        "message": "Loan record deleted successfully",
        "loan_id": loan_id
    }

@app.get("/search-books")
def search_books(q: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT * FROM books WHERE title LIKE ?",
        (f"%{q}%",)
    )
    results = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return {"results": results}

@app.get("/overdue")
def get_overdue(current_day: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM loans
        WHERE returned = 0 AND due_day < ?
    """, (current_day,))
    overdue_loans = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return {"overdue_loans": overdue_loans}

