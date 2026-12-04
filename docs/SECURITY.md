# Nellora — Security notes

This file lists the protections that are in place, the assumptions they depend on, and the risks
that remain. These controls reduce risk; they do not make the system completely secure. Review
this list before going live and whenever the deployment changes.

## Protections in place

### Secrets
* No secrets live in the source code. Each app has a `.env.example` with placeholders only;
  `.gitignore` excludes every `.env*` except the examples.
* The Paystack secret key is read only by the backend. The web app never receives it; the mobile
  app's `EXPO_PUBLIC_*` values are public by design and contain only URLs.
* In production the API refuses to start unless `JWT_SECRET` has 32+ characters and
  `COOKIE_SECURE=true`.

### Accounts and sessions
* Passwords are hashed with Argon2id. They need 10–128 characters, a letter plus a digit or symbol, and must not be on a short deny-list of very common passwords. (A larger breached-password check, such as Have I Been Pwned, is not implemented.)
* Access tokens are JWTs that live 15 minutes. Refresh tokens are random opaque values, stored
  only as hashes, and rotated on every use. Reusing an old refresh token revokes that whole login
  family, which cuts off a stolen copy.
* The web app keeps tokens in `httpOnly`, `SameSite=Lax` cookies (`Secure` in production).
  State-changing requests also need a double-submit CSRF token. The mobile app keeps the refresh
  token in the device keychain/keystore (`expo-secure-store`) and the access token in memory only.
* Failed sign-ins lock the account for 15 minutes after 8 attempts. Login, registration, password
  reset, newsletter and review endpoints are rate-limited per IP.
* Password-reset and email-verification links are single-use, expire, and are stored as hashes.
  "Forgot password" answers the same way whether or not the email exists.
* Changing or resetting a password signs out every other session. Deactivating a customer or
  changing their role revokes their sessions.

### Payments
* The server sets every price, discount, delivery fee and total. The browser and app send only
  variant IDs, quantities and a coupon code.
* Returning from Paystack is never treated as proof of payment. An order is marked paid only
  after the server verifies the transaction with Paystack (reference, amount in pesewas, currency
  GHS) or after a signed webhook says so.
* Webhooks are rejected unless the `x-paystack-signature` HMAC-SHA512 matches. They are processed
  idempotently: replaying an event cannot take payment twice or reduce stock twice.
* Stock is checked at checkout but only **taken when the payment is confirmed**, under a row lock
  on Postgres, so it never goes below zero. Unpaid orders hold no stock. If two shoppers pay for
  the last item at the same moment, both payments succeed at Paystack. The second order is marked
  paid and flagged `order.stock_shortfall` in the audit log, and the owner refunds or restocks it.
  Cancelling or refunding a paid order puts its stock back.
* The web and mobile apps only follow payment URLs on `https://*.paystack.com`.
* Use Paystack **test** keys (`sk_test_…`) in development. Never make real charges while testing.

### Admin
* Every `/api/v1/admin/*` route requires an active account with the `admin` role. The admin
  screens in the web app hide themselves from other users, but that is cosmetic; the API enforces access.
* Admins cannot change their own role or deactivate themselves.
* Price, stock, status, role, coupon, promotion, review and export actions are written to an
  append-only audit log, along with sign-ins and payment events.
* Uploaded images are opened with Pillow and must be real JPEG/PNG/WebP files within the size and
  pixel limits. They are re-encoded to WebP under random names, so the original bytes and filename
  are never served.
* The newsletter CSV export neutralises spreadsheet formulas (`=`, `+`, `-`, `@` …).
* Promotion links must be paths on this site, which prevents admin-entered open redirects.

### Web and API hardening
* Security headers on both apps: `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`, HSTS in production, and a Content-Security-Policy on the web app.
* CORS allows only the origins listed in `CORS_ORIGINS`, never a wildcard.
* JSON request bodies are limited to 1 MB and image uploads to 5 MB.
* All database access goes through SQLAlchemy with bound parameters. Search input is escaped
  for `LIKE`.
* Interactive API docs are disabled in production unless `ENABLE_DOCS=true`.
* Data from `localStorage` is validated before use.

## Assumptions

* The API runs behind HTTPS. Behind a reverse proxy, uvicorn is started with `--proxy-headers`
  and `--forwarded-allow-ips` set to the proxy's address only. Otherwise rate limits and audit IPs
  see the proxy's address, or trust a forged `X-Forwarded-For`.
* The web app and API are served so that the browser sees the API as same-origin (the Next.js
  rewrite does this). The cookie and CSRF design relies on it.
* There is one admin team that can be trusted with customer data. There are no finer-grained admin roles.
* Email delivery (SMTP) is trustworthy enough for verification and reset links.
* Paystack's API and webhook signatures are trustworthy.

## Remaining risks and gaps

| Risk | Why it matters | Suggested fix |
|---|---|---|
| Rate limiter is in memory | With several API instances (or after a restart) the limits reset or are split per instance. | Move the limiter storage to Redis before scaling out. |
| Visitor addresses behind proxies | Per-address limits need `TRUSTED_PROXY_HOPS` to match the hosting. Too low, and everyone shares one address. Too high, and visitors can choose their own address. The API is also publicly reachable on Render, so a direct caller has a shorter proxy chain than a website visitor and lands in the shared fallback. | Measure it after each hosting change (DEPLOYMENT.md, section 0). Per-account limits and lockout don't depend on it. |
| Free-hosting trial | On Render's free plan email can't be sent, so checkout doesn't require a verified email, and admin-uploaded photos are lost on redeploy. | Paid plan, SMTP and email verification back on before real customers. |
| CSP allows `'unsafe-inline'` scripts | Next.js inline scripts need it unless nonces are used; it weakens XSS protection. | Move to a nonce-based CSP via Next.js middleware. |
| Postgres behaviour needs re-testing after changes | The everyday test run uses SQLite, which ignores row locks. The first Neon run (3 Dec 2026) caught a bug that would have stopped every payment being confirmed on Postgres; it is fixed, and all 76 tests now pass on Neon, including two that confirm payments simultaneously. | Re-run `pytest` with `TEST_DATABASE_URL` set to the Neon test branch after any change to checkout, payments, stock or the database layer. |
| Webhook needs a public HTTPS URL | Without it, payments are confirmed only when the shopper returns and the page verifies. If they close the tab, the order stays pending until someone checks. | Set the webhook URL in the Paystack dashboard once deployed (see DEPLOYMENT.md). |
| Refunds are manual | There is no refund flow in the app. Marking an order "refunded" only records it. | Issue refunds in the Paystack dashboard, then update the order. |
| No 2FA for admins | A phished admin password gives full store access. | Add TOTP for admin accounts; use strong unique passwords meanwhile. |
| Unknown product URLs return HTTP 200 | The page streams before it knows the product is missing, so it shows a "not found" page with status 200. Search engines may index it. | Acceptable for now (Next.js marks the not-found page `noindex`); revisit if search engines index such pages. |
| Newsletter export link | The CSV export is a plain GET authorised by the session cookie. It is protected by `SameSite=Lax` and admin checks, but it is not CSRF-tokened. | Acceptable (read-only, audited); switch to a POST if exports gain side effects. |
| Mobile app not tested on a device | It builds, type-checks and passes unit tests, but has not been run on a real phone or published. | Test on Android and iOS with Expo Go or a development build before release. |
| Mobile dev dependencies have advisories | `npm audit` reports 20 moderate findings, all in `glob`/`minimatch` pulled in by Expo's build tooling (`@expo/fingerprint`). They are not shipped in the app. The only automatic fix (`--force`) downgrades Expo. | Update Expo when a patched release is out; do not force-fix. |
| Customer data in the database | Names, emails, phone numbers and addresses are stored in plain text (passwords and tokens are hashed). | Keep database credentials secret, restrict Neon access, enable backups, and write a data-retention policy. |
| Emails can be lost | Emails are sent in the background with 3 attempts over about 35 seconds. If the mail server is unreachable for longer, or the API restarts mid-send, the email is dropped and only logged. There is no persistent queue. Gmail also caps sending at about 500 emails a day. | Customers can press Resend for verification and reset emails. For real volume, move to a transactional email service (Brevo, Postmark, SES) and, later, a persistent queue. |
| Email links are bearer tokens | Anyone who can read the inbox can reset the password. | Inherent to email-based reset; keep link lifetimes short (they are). |

## Reporting a problem

If you find a security issue, do not open a public issue. Contact the store owner privately.
Rotate any key that may have leaked: the Paystack secret key, `JWT_SECRET` (this signs everyone
out), the database password and the SMTP password.
