"""Flask application for the Personal Expense Tracker."""

from __future__ import annotations

import math
import os
from datetime import date, datetime
from typing import Any

from flask import Flask, jsonify, render_template, request

from database import (
    ALLOWED_CATEGORIES,
    ALLOWED_TYPES,
    check_db_health,
    create_transaction,
    delete_transaction,
    get_summary,
    init_db,
    list_transactions,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "expenses.db")


def _validate_transaction_payload(payload: Any) -> tuple[dict[str, Any] | None, str | None]:
    """Validate and normalize incoming transaction JSON data."""
    if not isinstance(payload, dict):
        return None, "Request body must be a JSON object."

    title = str(payload.get("title", "")).strip()
    if not title:
        return None, "Please enter a description for the transaction."
    if len(title) > 120:
        return None, "Description must be 120 characters or fewer."

    transaction_type = str(payload.get("transaction_type", "")).strip().lower()
    if transaction_type not in ALLOWED_TYPES:
        return None, "Transaction type must be 'income' or 'expense'."

    category = str(payload.get("category", "")).strip()
    if category not in ALLOWED_CATEGORIES:
        return None, f"Category must be one of: {', '.join(ALLOWED_CATEGORIES)}."

    raw_amount = payload.get("amount")
    try:
        amount = float(raw_amount)
    except (TypeError, ValueError):
        return None, "Please enter a valid numeric amount."

    if not math.isfinite(amount) or amount <= 0:
        return None, "Amount must be greater than zero."
    if amount > 1_000_000_000:
        return None, "Amount is too large."

    raw_date = str(payload.get("transaction_date", "")).strip()
    if not raw_date:
        raw_date = date.today().isoformat()
    else:
        try:
            datetime.strptime(raw_date, "%Y-%m-%d")
        except ValueError:
            return None, "Date must be in YYYY-MM-DD format."

    return {
        "title": title,
        "amount": round(amount, 2),
        "transaction_type": transaction_type,
        "category": category,
        "transaction_date": raw_date,
    }, None


def create_app(test_config: dict[str, Any] | None = None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_mapping(
        DATABASE=os.environ.get("EXPENSE_DB_PATH", DEFAULT_DB_PATH),
    )

    if test_config is not None:
        app.config.update(test_config)

    init_db(app.config["DATABASE"])

    @app.get("/")
    def index():
        db_path = app.config["DATABASE"]
        transactions = list_transactions(db_path)
        summary = get_summary(db_path)
        return render_template(
            "index.html",
            categories=ALLOWED_CATEGORIES,
            initial_transactions=transactions,
            initial_summary=summary,
            today=date.today().isoformat(),
        )

    @app.get("/health")
    def health():
        try:
            check_db_health(app.config["DATABASE"])
            return jsonify({"status": "healthy", "database": "connected"}), 200
        except Exception as exc:  # pragma: no cover - defensive error handler
            return jsonify({"status": "unhealthy", "error": str(exc)}), 503

    @app.get("/api/transactions")
    def api_list_transactions():
        db_path = app.config["DATABASE"]
        transaction_type = request.args.get("type")
        category = request.args.get("category")
        search = request.args.get("search")

        transactions = list_transactions(
            db_path,
            transaction_type=transaction_type,
            category=category,
            search=search,
        )
        summary = get_summary(db_path)
        return jsonify({"transactions": transactions, "summary": summary}), 200

    @app.post("/api/transactions")
    def api_create_transaction():
        payload = request.get_json(silent=True)
        cleaned, error = _validate_transaction_payload(payload)
        if error or cleaned is None:
            return jsonify({"error": error}), 400

        db_path = app.config["DATABASE"]
        transaction = create_transaction(
            db_path=db_path,
            title=cleaned["title"],
            amount=cleaned["amount"],
            transaction_type=cleaned["transaction_type"],
            category=cleaned["category"],
            transaction_date=cleaned["transaction_date"],
        )
        summary = get_summary(db_path)
        return jsonify({"transaction": transaction, "summary": summary}), 201

    @app.delete("/api/transactions/<int:transaction_id>")
    def api_delete_transaction(transaction_id: int):
        db_path = app.config["DATABASE"]
        deleted = delete_transaction(db_path, transaction_id)
        if not deleted:
            return jsonify({"error": "Transaction not found."}), 404

        summary = get_summary(db_path)
        return jsonify({"deleted_id": transaction_id, "summary": summary}), 200

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
