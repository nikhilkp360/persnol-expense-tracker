# LedgerFlow — Personal Expense Tracker

A clean, modern personal finance dashboard built with **Flask**, **SQLite**, **HTML**, **CSS**, and **JavaScript**.

## Features

- **Financial Summary Dashboard**: Live cards for **Current Balance**, **Total Income**, and **Total Expenses**.
- **Add Income & Expenses**: Toggle between income and expense entries with description, amount, date, and category (`Food`, `Travel`, `Shopping`, `Bills`, `Education`, `Salary`, `Other`).
- **Interactive Expense Breakdown Chart**: Visual donut chart and category progress bars showing where spending goes.
- **Transaction History Table**: Search by keyword, filter by type (`All`, `Income`, `Expense`) or category, and delete transactions with instant updates.
- **Friendly Empty States**: Helpful visual states when no transactions exist or when filters return no matches.
- **Health Endpoint**: `GET /health` checks application and SQLite database connectivity.

---

## Project Structure

```text
.
├── app.py                     # Flask application & API routes
├── database.py                # SQLite initialization & query helpers
├── requirements.txt           # Python dependencies
├── Dockerfile                 # Container definition
├── templates/
│   └── index.html             # Dashboard HTML template
├── static/
│   ├── css/
│   │   └── styles.css         # Dashboard styling
│   └── js/
│       └── app.js             # Interactive UI & chart logic
├── tests/
│   └── test_app.py            # Automated Pytest suite
└── .github/
    └── workflows/
        └── tests.yml          # GitHub Actions CI workflow
```

---

## Quick Start (Windows)

Make sure **Python 3.10+** is installed from [python.org](https://www.python.org/downloads/) (check **"Add Python to PATH"** during installation).

### Option 1: PowerShell

```powershell
# 1. Open this project folder in PowerShell
cd "path\to\persnol expense tracker"

# 2. Create and activate a virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1

# 3. Install dependencies
pip install -r requirements.txt

# 4. Run the application
python app.py
```

> **Note:** If PowerShell blocks script execution, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or use Command Prompt below.

### Option 2: Command Prompt (cmd)

```bat
python -m venv venv
venv\Scripts\activate.bat
pip install -r requirements.txt
python app.py
```

Once running, open your browser and go to:

**http://127.0.0.1:5000**

---

## Quick Start (macOS / Linux)

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000** in your browser.

---

## Running Automated Tests

With your virtual environment activated:

```bash
pytest -v
```

---

## Running with Docker

```bash
# Build the Docker image
docker build -t personal-expense-tracker .

# Run the container (persisting SQLite data in a named volume)
docker run -d -p 5000:5000 -v expense_data:/app/data --name expense-tracker personal-expense-tracker
```

Visit **http://127.0.0.1:5000** or check health at **http://127.0.0.1:5000/health**.

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Render the dashboard page |
| `GET` | `/health` | Health check (`200 OK` when SQLite is reachable) |
| `GET` | `/api/transactions` | List transactions and summary (`type`, `category`, `search` query params) |
| `POST` | `/api/transactions` | Create a new transaction |
| `DELETE` | `/api/transactions/<id>` | Delete a transaction by ID |
