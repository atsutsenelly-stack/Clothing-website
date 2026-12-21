# Environment variables

Each app reads its settings from the environment. Copy each app's `.env.example`, fill in the
values, and **never commit the real file**: `.gitignore` excludes `.env*` except the examples.

## Backend (`backend/.env`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `ENVIRONMENT` | yes | `development` | `development`, `test` or `production`. Production enforces the secret checks below. |
| `DATABASE_URL` | yes | local Postgres | Paste the Neon connection string as given; `postgres://` / `postgresql://` are converted to the psycopg driver automatically. Keep `sslmode=require`. |
| `JWT_SECRET` | production | random per process in dev | 32+ random characters: `python -c "import secrets; print(secrets.token_urlsafe(64))"`. Changing it signs everyone out. |
| `ACCESS_TOKEN_MINUTES` | no | `15` | Access-token lifetime. |
| `REFRESH_TOKEN_DAYS` | no | `30` | How long a sign-in lasts without activity. |
| `CORS_ORIGINS` | no | `FRONTEND_URL` | Comma-separated exact origins of the website. No wildcards. |
| `FRONTEND_URL` | yes | `http://localhost:3000` | Public website URL, used in emails and as the Paystack return address. |
| `PUBLIC_API_URL` | no | `FRONTEND_URL` | Public base for image URLs. The website forwards `/media`, so its own address works. |
| `COOKIE_SECURE` | production | `false` | Must be `true` in production (HTTPS only). |
| `COOKIE_DOMAIN` | no | empty | Leave empty unless the cookies must be shared across subdomains. |
| `PAYSTACK_SECRET_KEY` | for payments | empty | Server only. `sk_test_…` while developing, `sk_live_…` only in production. |
| `PAYSTACK_PUBLIC_KEY` | no | empty | Not needed by the current redirect checkout; kept for completeness. |
| `PAYSTACK_BASE_URL` | no | `https://api.paystack.co` | Only change it for local testing against a fake Paystack. |
| `EMAIL_BACKEND` | yes | `console` | `console` prints emails to the log; `smtp` sends them; `memory` is for tests. |
| `EMAIL_FROM` | for smtp | `Nellora <no-reply@example.com>` | Sender address. Must be allowed by your SMTP provider. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS` | for smtp | – / `587` / – / – / `true` | Mail provider settings. |
| `DELIVERY_FEE_GHS` | no | `0` | Flat delivery fee in cedis. The store charges **25**. If you change it, also change `delivery` in `web/src/lib/site.ts`, which the policy pages quote. |
| `FREE_DELIVERY_THRESHOLD_GHS` | no | `0` | Orders at or above this subtotal (after discounts) get free delivery; `0` turns the rule off. The store uses **500**. Keep `web/src/lib/site.ts` in step. |
| `REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT` | no | `true` | Customers must verify their email before paying. |
| `MEDIA_DIR` | no | `media` | Folder for product and banner images. It must persist across deploys. |
| `MAX_REQUEST_BYTES` | no | `1000000` | Largest JSON body accepted. |
| `MAX_UPLOAD_BYTES` | no | `5000000` | Largest image upload accepted. |
| `ENABLE_DOCS` | no | on except in production | Serves `/api/docs`. |
| `LOGIN_MAX_FAILURES`, `LOGIN_LOCKOUT_MINUTES` | no | `8`, `15` | Account lockout after repeated failed sign-ins. |
| `TRUSTED_PROXY_HOPS` | behind a proxy | `0` | How many trusted proxies add to `X-Forwarded-For` in front of the API; the visitor's address is that many entries from the right. `0` uses the direct connection. See DEPLOYMENT.md, section 0. |
| `LOG_FORWARDED_FOR` | no | `false` | Temporary: records the raw `X-Forwarded-For` of sign-ins in the audit log, to work out `TRUSTED_PROXY_HOPS`. |
| `ADMIN_EMAIL` | no | empty | Optional default for `scripts/create_admin.py`. |
| `TEST_DATABASE_URL` | tests only | SQLite | Run the test suite against Postgres (use a disposable Neon branch, never production). |

## Website (`web/.env.local`)

| Variable | Required | Notes |
|---|---|---|
| `API_URL` | yes | Where the FastAPI backend runs, as seen **from the Next.js server**. Never sent to browsers. |
| `NEXT_PUBLIC_SITE_URL` | yes | Public website URL for SEO metadata, sitemap and links. |
| `HIDE_FROM_SEARCH` | no | `true` asks search engines not to list any page (a `noindex` tag and header), while products and prices are not final. Set in `render.yaml`. Read at build time. To open: set it to `false`, rebuild, then request indexing in Google Search Console. |
| `GOOGLE_SITE_VERIFICATION` | no | Google Search Console's ownership code (the `content` value of its HTML-tag method). Not secret. Read at build time: rebuild the website after changing it. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | no | Shown on the contact page and footer. Defaults to `nellora124@gmail.com`. |
| `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_TIKTOK_URL` | no | Social links; hidden when empty. |

`NEXT_PUBLIC_*` values are built into the browser bundle. Never put secrets in them.

## Mobile app (`mobile/.env`)

| Variable | Required | Notes |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | yes | The backend **as reached from the phone**. Android emulator: `http://10.0.2.2:8000`; iOS simulator: `http://localhost:8000`; a real phone: your computer's LAN IP; release builds: must be `https://`. |
| `EXPO_PUBLIC_WEBSITE_URL` | yes | The website, used for password reset, terms and privacy pages. |

`EXPO_PUBLIC_*` values are built into the app and anyone who installs it can read them. Only URLs belong here.
