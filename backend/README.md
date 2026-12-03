# NellyShop API (FastAPI)

## Requirements
* Python 3.12+ (tested on 3.15)
* PostgreSQL 15+ for development/production. The automated tests can also run on SQLite (default) or on Postgres via `TEST_DATABASE_URL`.

## Setup (Windows PowerShell)

```powershell
cd backend
# Keep the virtual environment OUTSIDE OneDrive so it isn't synced:
python -m venv $env:LOCALAPPDATA\nellyshop\venv
& $env:LOCALAPPDATA\nellyshop\venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt

Copy-Item .env.example .env      # then edit .env — never commit it
alembic upgrade head              # create / update the database schema
python scripts/seed_catalog.py    # import the 84 NellyShop products + images
python scripts/create_admin.py you@example.com   # prompts for a password
uvicorn app.main:app --reload --port 8000
```

API docs (development only): http://localhost:8000/api/docs

## Catalogue data
`data/catalog.json` is generated from the original site by `scripts/extract_legacy_catalog.py`,
which cross-checks every product's name and price between `legacy/backend-express/products.js`
and the legacy HTML pages, and aborts on any mismatch. Product SKUs keep the legacy IDs
(`women-001` … `kids-024`), so `men-016` and `men-019` (both "Gray trousers") stay separate products.

Product photos are converted from `../assets` into `media/products/<sku>.webp` (1200 px) and
`<sku>-thumb.webp` (480 px). `media/` is generated: re-run the seed script to rebuild it.

## Tests

```powershell
pytest -q                                   # SQLite, fast
$env:TEST_DATABASE_URL="postgresql+psycopg://user:pass@localhost:5432/nellyshop_test"; pytest -q
ruff check app scripts
pip-audit -r requirements.txt               # known-vulnerability check
```

## Migrations
After changing models: `alembic revision --autogenerate -m "describe change"`, review the file, then `alembic upgrade head`.

## Layout
```
app/core      settings, password hashing, tokens, rate limiting, security middleware
app/db        engine, session, declarative base
app/models    SQLAlchemy models (users, catalog, commerce, content)
app/schemas   Pydantic request/response models
app/services  business logic (sessions, catalog, email, audit, …)
app/api/v1    HTTP routes
```
