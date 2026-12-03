# Deploying NellyShop

The pieces are a Postgres database (Neon), the FastAPI backend, the Next.js website, and the
Expo mobile app. Read [SECURITY.md](SECURITY.md) first, and see [ENVIRONMENT.md](ENVIRONMENT.md)
for every setting.

```
Browser ──HTTPS──▶ Next.js (website) ──/api/v1/*, /media/*──▶ FastAPI ──▶ Neon Postgres
Phone app ──HTTPS──────────────────────────────────────────▶ FastAPI
Paystack ──webhook (HTTPS)─────────────────────────────────▶ FastAPI
```

## 1. Database (Neon)

1. Create a Neon project and a database. Copy the **pooled** connection string.
2. Create a second branch, for example `test`, for running the test suite. Never point tests at
   the production branch: they create and drop tables.
3. Turn on Neon's backups / point-in-time restore for the production branch.

## 2. Backend (FastAPI)

Any host that runs Python 3.12+ with a persistent disk for `MEDIA_DIR` will do, such as a VPS,
Render, Railway or Fly.io. (Without a persistent disk, uploaded images disappear on redeploy.
Moving media to object storage is a later improvement.)

```bash
cd backend
pip install -r requirements.txt
# set the production environment variables (ENVIRONMENT=production, DATABASE_URL, JWT_SECRET,
# COOKIE_SECURE=true, CORS_ORIGINS, FRONTEND_URL, PUBLIC_API_URL, PAYSTACK_SECRET_KEY, SMTP_*)
alembic upgrade head
python scripts/seed_catalog.py          # first deploy only: imports the 84 products and photos
python scripts/create_admin.py owner@yourdomain   # prompts for a password
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2 \
  --proxy-headers --forwarded-allow-ips="<your proxy's IP>"
```

* Put the API behind HTTPS (the host's TLS, or Caddy/nginx).
* `--forwarded-allow-ips` must list only your proxy. `*` lets anyone fake their IP and dodge the rate limits.
* With more than one instance, move the rate limiter to Redis first (see SECURITY.md).
* Run `alembic upgrade head` on every deploy before starting the new version.

## 3. Website (Next.js)

Deploy to Vercel or any Node 20+ host.

```bash
cd web
npm ci
npm run build
npm start               # or the host's own start command
```

Set `API_URL` (the backend's address, reachable from the Next.js server) and
`NEXT_PUBLIC_SITE_URL` (the public site URL). The website forwards `/api/v1/*` and `/media/*` to the
backend, so browsers only ever talk to the website's domain. That keeps the auth cookies
first-party. On the backend, set `FRONTEND_URL` and `CORS_ORIGINS` to the website URL. Set
`PUBLIC_API_URL` to the website URL too, so image links go through the same domain.

## 4. Paystack

1. Complete the business verification in the Paystack dashboard to receive live keys.
2. While testing, keep `sk_test_…` and use Paystack's test cards and mobile-money numbers.
3. In **Settings → API Keys & Webhooks**, set the webhook URL to
   `https://<website or API domain>/api/v1/payments/paystack/webhook`.
4. Make one small test-mode purchase end to end and check that:
   * the order turns **paid** in the admin dashboard;
   * the stock goes down once;
   * the confirmation email arrives.
5. Switch to `sk_live_…` only after that, and only in the production environment.

The callback URL is set per payment by the server (`FRONTEND_URL/checkout/callback`), so no
callback URL needs to be configured in the dashboard.

## 5. Email

Set `EMAIL_BACKEND=smtp` and the `SMTP_*` values for a transactional provider (for example
Brevo, Mailgun, Postmark or Amazon SES). Verify the sending domain (SPF/DKIM), or verification
and reset emails will land in spam.

## 6. Mobile app (Expo / EAS)

```bash
cd mobile
npm install
npx eas-cli login
npx eas-cli build:configure
# put EXPO_PUBLIC_API_URL=https://… and EXPO_PUBLIC_WEBSITE_URL=https://… in the EAS environment
npx eas-cli build --platform android    # and/or ios
```

Release builds refuse to start with a non-HTTPS API URL. Test on real Android and iOS devices
before submitting to the stores. Store listings need a privacy policy URL (the website's `/privacy` page).

## 7. Go-live checklist

- [ ] `ENVIRONMENT=production`, strong `JWT_SECRET`, `COOKIE_SECURE=true`
- [ ] HTTPS everywhere; HSTS headers present
- [ ] `pytest` passes against a Neon test branch (`TEST_DATABASE_URL`)
- [ ] Paystack webhook URL set and a test-mode payment confirmed
- [ ] SMTP sending verified (verification + password reset)
- [ ] Delivery fee, contact email and product descriptions confirmed by the owner
- [ ] Admin account created with a strong, unique password
- [ ] Database backups on; `MEDIA_DIR` on persistent storage and backed up
- [ ] `/api/docs` disabled (the production default)
