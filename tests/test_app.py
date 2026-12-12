"""Automated test suite for the Personal Expense Tracker."""

from __future__ import annotations

import pytest

from app import create_app


@pytest.fixture()
def client(tmp_path):
    """Create a Flask test client backed by an isolated temporary SQLite DB."""
    db_file = tmp_path / "test_expenses.db"
    flask_app = create_app({"TESTING": True, "DATABASE": str(db_file)})
    with flask_app.test_client() as test_client:
        yield test_client


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.get_json()
    assert data == {"status": "healthy", "database": "connected"}


def test_index_page_renders(client):
    response = client.get("/")
    assert response.status_code == 200
    html = response.get_data(as_text=True)
    assert "LedgerFlow" in html
    assert "Current Balance" in html
    assert "Total Income" in html
    assert "Total Expenses" in html
    assert "No transactions yet" in html


def test_create_transactions_and_summary_calculation(client):
    income_res = client.post(
        "/api/transactions",
        json={
            "title": "Monthly Salary",
            "amount": 3200.00,
            "transaction_type": "income",
            "category": "Salary",
            "transaction_date": "2026-12-01",
        },
    )
    assert income_res.status_code == 201
    income_data = income_res.get_json()
    assert income_data["transaction"]["title"] == "Monthly Salary"
    assert income_data["summary"]["total_income"] == 3200.0
    assert income_data["summary"]["current_balance"] == 3200.0

    expense_food = client.post(
        "/api/transactions",
        json={
            "title": "Grocery Market",
            "amount": 75.50,
            "transaction_type": "expense",
            "category": "Food",
            "transaction_date": "2026-12-02",
        },
    )
    assert expense_food.status_code == 201

    expense_travel = client.post(
        "/api/transactions",
        json={
            "title": "Train Pass",
            "amount": 124.50,
            "transaction_type": "expense",
            "category": "Travel",
            "transaction_date": "2026-12-03",
        },
    )
    assert expense_travel.status_code == 201

    summary = expense_travel.get_json()["summary"]
    assert summary["total_income"] == 3200.0
    assert summary["total_expenses"] == 200.0
    assert summary["current_balance"] == 3000.0
    assert summary["transaction_count"] == 3

    breakdown = {item["category"]: item for item in summary["expense_by_category"]}
    assert breakdown["Travel"]["total"] == 124.5
    assert breakdown["Travel"]["percentage"] == 62.3
    assert breakdown["Food"]["total"] == 75.5
    assert breakdown["Food"]["percentage"] == 37.8


def test_list_and_filter_transactions(client):
    client.post(
        "/api/transactions",
        json={
            "title": "Coffee Shop",
            "amount": 6.50,
            "transaction_type": "expense",
            "category": "Food",
            "transaction_date": "2026-12-04",
        },
    )
    client.post(
        "/api/transactions",
        json={
            "title": "Freelance Design",
            "amount": 500.00,
            "transaction_type": "income",
            "category": "Other",
            "transaction_date": "2026-12-05",
        },
    )

    all_res = client.get("/api/transactions")
    assert all_res.status_code == 200
    assert len(all_res.get_json()["transactions"]) == 2

    expense_res = client.get("/api/transactions?type=expense")
    assert len(expense_res.get_json()["transactions"]) == 1
    assert expense_res.get_json()["transactions"][0]["title"] == "Coffee Shop"

    search_res = client.get("/api/transactions?search=freelance")
    assert len(search_res.get_json()["transactions"]) == 1
    assert search_res.get_json()["transactions"][0]["category"] == "Other"


def test_delete_transaction(client):
    create_res = client.post(
        "/api/transactions",
        json={
            "title": "Electricity Bill",
            "amount": 90.00,
            "transaction_type": "expense",
            "category": "Bills",
            "transaction_date": "2026-12-06",
        },
    )
    tx_id = create_res.get_json()["transaction"]["id"]

    delete_res = client.delete(f"/api/transactions/{tx_id}")
    assert delete_res.status_code == 200
    delete_data = delete_res.get_json()
    assert delete_data["deleted_id"] == tx_id
    assert delete_data["summary"]["total_expenses"] == 0.0
    assert delete_data["summary"]["transaction_count"] == 0

    missing_res = client.delete(f"/api/transactions/{tx_id}")
    assert missing_res.status_code == 404


@pytest.mark.parametrize(
    "payload",
    [
        {"title": "", "amount": 10, "transaction_type": "expense", "category": "Food"},
        {"title": "Valid", "amount": 0, "transaction_type": "expense", "category": "Food"},
        {"title": "Valid", "amount": -25, "transaction_type": "expense", "category": "Food"},
        {"title": "Valid", "amount": "abc", "transaction_type": "expense", "category": "Food"},
        {"title": "Valid", "amount": 20, "transaction_type": "transfer", "category": "Food"},
        {"title": "Valid", "amount": 20, "transaction_type": "expense", "category": "InvalidCat"},
        {
            "title": "Valid",
            "amount": 20,
            "transaction_type": "expense",
            "category": "Food",
            "transaction_date": "12-06-2026",
        },
    ],
)
def test_validation_rejects_invalid_payloads(client, payload):
    response = client.post("/api/transactions", json=payload)
    assert response.status_code == 400
    assert "error" in response.get_json()
