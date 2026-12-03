# NellyShop

An online fashion store for women, men and kids in Ghana, with prices in Ghana cedis (GH₵) and
payment through Paystack.

| Folder | What it is |
|---|---|
| [`backend/`](backend/README.md) | API: FastAPI, SQLAlchemy, Alembic, PostgreSQL (Neon) |
| [`web/`](web/README.md) | Storefront and admin dashboard: Next.js 16, TypeScript, Tailwind CSS |
| [`mobile/`](mobile/README.md) | Shopping app for Android and iOS: React Native, Expo Router |
| `assets/` | The original product photos (the source of the catalogue images) |
| `legacy/` | The original static site and Express prototype, kept for reference |
| [`docs/`](docs) | Architecture, security, deployment, testing and environment notes, plus the OpenAPI spec |

## Features

* Catalogue of the store's 84 products with sizes, stock, search, filters and sorting
* Customer accounts with email verification, password reset and saved addresses
* Bag and wishlist that follow the customer between devices
* Checkout with coupons and delivery fees, priced by the server and paid via Paystack (cards and
  mobile money). Payments are confirmed by server-side verification and signed webhooks.
* Order history and order tracking; status-change emails
* Product reviews (moderated), newsletter sign-up
* Admin dashboard: sales overview, orders, products, photos, stock, categories, customers,
  payments, coupons, promotions, reviews, newsletter export, and an audit log
* SEO metadata, sitemap, installable web app, keyboard and screen-reader support

## Run it locally (Windows PowerShell)

Requirements: Python 3.12+, Node.js 20+, and a PostgreSQL database. A free Neon project works, or
use SQLite for a quick look (`DATABASE_URL=sqlite:///./dev.sqlite3`).

```powershell
# 1. API — http://localhost:8000
cd backend
python -m venv $env:LOCALAPPDATA\nellyshop\venv
& $env:LOCALAPPDATA\nellyshop\venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env          # fill in DATABASE_URL and a Paystack TEST key
alembic upgrade head
python scripts/seed_catalog.py
python scripts/create_admin.py you@example.com
uvicorn app.main:app --reload --port 8000

# 2. Website — http://localhost:3000   (new terminal)
cd web
npm install
Copy-Item .env.example .env.local
npm run dev

# 3. Mobile app   (new terminal; needs Expo Go on your phone, or an emulator)
cd mobile
npm install
Copy-Item .env.example .env          # set EXPO_PUBLIC_API_URL for your device
npx expo start
```

Sign in at http://localhost:3000/login with the admin account to open `/admin`.

## Documentation

* [Architecture](docs/ARCHITECTURE.md): structure, data model, order states
* [Security](docs/SECURITY.md): protections, assumptions and **remaining risks**
* [Deployment](docs/DEPLOYMENT.md): Neon, hosting, Paystack webhook, email, app builds, go-live checklist
* [Testing](docs/TESTING.md): automated suites, test payments, manual release checks
* [Environment variables](docs/ENVIRONMENT.md)
* [OpenAPI spec](docs/openapi.json); interactive docs at http://localhost:8000/api/docs in development

## Secrets

Never commit `.env` files or keys. Only the `.env.example` files, which hold placeholders, are
tracked. The Paystack secret key belongs to the backend alone.
