"""SQLite database helpers for the Personal Expense Tracker."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from typing import Any, Iterator

ALLOWED_TYPES = ("income", "expense")
ALLOWED_CATEGORIES = (
    "Food",
    "Travel",
    "Shopping",
    "Bills",
    "Education",
    "Salary",
    "Other",
)


@contextmanager
def get_connection(db_path: str) -> Iterator[sqlite3.Connection]:
    """Yield a configured SQLite connection and close it cleanly."""
    parent_dir = os.path.dirname(os.path.abspath(db_path))
    if parent_dir:
        os.makedirs(parent_dir, exist_ok=True)

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def init_db(db_path: str) -> None:
    """Create the transactions table and indexes if they do not exist."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                amount REAL NOT NULL CHECK(amount > 0),
                transaction_type TEXT NOT NULL CHECK(transaction_type IN ('income', 'expense')),
                category TEXT NOT NULL,
                transaction_date TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_transactions_date
            ON transactions (transaction_date DESC, id DESC)
            """
        )
        conn.commit()


def check_db_health(db_path: str) -> bool:
    """Verify that the SQLite database is reachable and responsive."""
    with get_connection(db_path) as conn:
        conn.execute("SELECT 1").fetchone()
    return True


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite Row into a JSON-serializable dictionary."""
    return {
        "id": row["id"],
        "title": row["title"],
        "amount": round(float(row["amount"]), 2),
        "transaction_type": row["transaction_type"],
        "category": row["category"],
        "transaction_date": row["transaction_date"],
        "created_at": row["created_at"],
    }


def list_transactions(
    db_path: str,
    transaction_type: str | None = None,
    category: str | None = None,
    search: str | None = None,
) -> list[dict[str, Any]]:
    """Return transactions ordered newest-first, optionally filtered."""
    query = (
        "SELECT id, title, amount, transaction_type, category, "
        "transaction_date, created_at FROM transactions WHERE 1=1"
    )
    params: list[Any] = []

    if transaction_type in ALLOWED_TYPES:
        query += " AND transaction_type = ?"
        params.append(transaction_type)

    if category and category in ALLOWED_CATEGORIES:
        query += " AND category = ?"
        params.append(category)

    if search:
        query += " AND (LOWER(title) LIKE ? OR LOWER(category) LIKE ?)"
        term = f"%{search.strip().lower()}%"
        params.extend([term, term])

    query += " ORDER BY transaction_date DESC, id DESC"

    with get_connection(db_path) as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_dict(row) for row in rows]


def create_transaction(
    db_path: str,
    title: str,
    amount: float,
    transaction_type: str,
    category: str,
    transaction_date: str,
) -> dict[str, Any]:
    """Insert a new transaction and return the created record."""
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO transactions (title, amount, transaction_type, category, transaction_date)
            VALUES (?, ?, ?, ?, ?)
            """,
            (title, round(float(amount), 2), transaction_type, category, transaction_date),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT id, title, amount, transaction_type, category, transaction_date, created_at
            FROM transactions
            WHERE id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()
    return _row_to_dict(row)


def delete_transaction(db_path: str, transaction_id: int) -> bool:
    """Delete a transaction by ID. Returns True if a row was removed."""
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            "DELETE FROM transactions WHERE id = ?",
            (transaction_id,),
        )
        conn.commit()
        return cursor.rowcount > 0


def get_summary(db_path: str) -> dict[str, Any]:
    """Calculate total income, total expenses, balance, and expense breakdown."""
    with get_connection(db_path) as conn:
        totals_row = conn.execute(
            """
            SELECT
                COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
                COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses,
                COUNT(*) AS transaction_count
            FROM transactions
            """
        ).fetchone()

        category_rows = conn.execute(
            """
            SELECT
                category,
                COALESCE(SUM(amount), 0) AS total,
                COUNT(*) AS count
            FROM transactions
            WHERE transaction_type = 'expense'
            GROUP BY category
            ORDER BY total DESC, category ASC
            """
        ).fetchall()

    total_income = round(float(totals_row["total_income"]), 2)
    total_expenses = round(float(totals_row["total_expenses"]), 2)
    current_balance = round(total_income - total_expenses, 2)

    expense_by_category = []
    for row in category_rows:
        cat_total = round(float(row["total"]), 2)
        percentage = round((cat_total / total_expenses) * 100, 1) if total_expenses > 0 else 0.0
        expense_by_category.append(
            {
                "category": row["category"],
                "total": cat_total,
                "percentage": percentage,
                "count": int(row["count"]),
            }
        )

    return {
        "total_income": total_income,
        "total_expenses": total_expenses,
        "current_balance": current_balance,
        "transaction_count": int(totals_row["transaction_count"]),
        "expense_by_category": expense_by_category,
    }
