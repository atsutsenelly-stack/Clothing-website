# Testing

## Automated checks

| App | Command (from the app folder) | What it covers |
|---|---|---|
| Backend | `pytest -q` | 76 tests (2 of them run only on Postgres: simultaneous payment confirmations and the last item bought twice at once): auth, sessions and CSRF, catalogue, cart pricing, coupons, checkout, Paystack verification and webhooks (signature, idempotency, amount mismatch), stock, orders, reviews, newsletter, the admin API (permissions, uploads, audit log). |
| Backend | `ruff check app scripts tests` | Lint, including bug-pattern (B) and security (S, from bandit) rules; settings in `ruff.toml`. |
| Backend | `pip-audit -r requirements.txt` | Known vulnerabilities in dependencies. |
| Website | `npm test` | 28 Vitest tests: store data validation, cart and payment-URL checks, components, admin helpers. |
| Website | `npm run typecheck`, `npm run lint`, `npm run build` | TypeScript, ESLint, production build. |
| Website | `npm audit --omit=dev` | Known vulnerabilities in shipped packages. |
| Mobile | `npm test` | 8 jest-expo tests: token storage and refresh, validation, payment-URL checks. |
| Mobile | `npm run typecheck`, `npm run lint`, `npx expo-doctor` | TypeScript, ESLint, Expo dependency health. |

### Testing on Postgres

The backend tests use SQLite by default. Before going live, run them against a disposable Neon branch:

```powershell
$env:TEST_DATABASE_URL = "<connection string of a Neon *test* branch>"
pytest -q
```

The suite creates and drops its tables, so never point it at production data. Over the internet it is slow
(about 20 minutes from Ghana to a Frankfurt database, against about 2 minutes on SQLite), but it is the only
run that exercises Postgres row locking, which SQLite ignores.

## Paying in test mode

1. Put a Paystack **test** secret key (`sk_test_…`) in `backend/.env`.
2. Start the backend and the website. Register, then verify your email: with
   `EMAIL_BACKEND=console` the link is printed in the backend log.
3. Add items, go to checkout, and pay with one of Paystack's published test cards or test
   mobile-money numbers.
4. Check the order is **paid** under *My account → Orders* and in the admin dashboard.

Webhooks cannot reach `localhost`. Locally, orders are confirmed by the callback page asking the
server to verify. To try webhooks, expose the API with a tunnel (for example `cloudflared` or
`ngrok`) and set that HTTPS URL in the Paystack test dashboard.

## Manual checks before release

- [ ] Register, verify email, sign in and out, reset password; sessions survive a refresh
- [ ] Browse, filter, search and sort; product pages show the right photos and prices
      (both "Gray trousers" listings, `men-016` and `men-019`, appear separately)
- [ ] The guest bag merges into the account at sign-in; an out-of-stock size cannot be ordered
- [ ] A test payment succeeds and takes the stock; an abandoned payment leaves the order unpaid and the stock untouched
- [ ] Admin: change stock and price, upload a photo, change order status (the customer gets an
      email), create a coupon, moderate a review, export the newsletter; each appears in the audit log
- [ ] A non-admin account gets "Administrators only" at `/admin` and `403` from `/api/v1/admin/*`
- [ ] Keyboard-only navigation works; the pages read correctly in a screen reader
- [ ] Mobile app on a real Android and iOS device: sign in, bag, checkout through Paystack and back to the app
