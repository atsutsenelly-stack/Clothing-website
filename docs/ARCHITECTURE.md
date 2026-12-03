# NellyShop — Architecture & Design (Phase 2)

## 1. System overview

```
 ┌──────────────┐   HTTPS + httpOnly cookies    ┌────────────────────────┐      ┌────────────┐
 │  web/        │ ────────────────────────────▶ │  backend/ (FastAPI)    │ ───▶ │ PostgreSQL │
 │  Next.js     │                               │  /api/v1/...           │      └────────────┘
 │  storefront  │   HTTPS + Bearer tokens       │                        │      ┌────────────┐
 │  + /admin    │                               │  services: pricing,    │ ───▶ │ Paystack   │
 └──────────────┘                               │  paystack, email,      │ ◀─── │ (webhook)  │
 ┌──────────────┐ ────────────────────────────▶ │  orders, audit         │      └────────────┘
 │  mobile/     │                               └────────────────────────┘
 │  Expo (RN)   │
 └──────────────┘
```

* The backend is the **only** source of truth for prices, stock, totals, order and payment state.
* Web and mobile are separate clients of the same versioned REST API (`/api/v1`).
* API types for the clients are generated from FastAPI's OpenAPI schema (`shared/`).

## 2. Repository layout

```
assets/            original product photos (source of truth, unchanged)
legacy/            the original static site + Express server (kept for reference)
backend/           FastAPI application
  app/
    core/          config, security (hashing, tokens), rate limiting, middleware
    db/            engine/session, declarative base
    models/        SQLAlchemy models (one module per domain)
    schemas/       Pydantic request/response models
    api/v1/        routers (auth, account, catalog, cart, wishlist, checkout,
                   orders, payments, reviews, newsletter, admin/*)
    services/      business logic (pricing, paystack, email, orders, audit)
  alembic/         migrations
  scripts/         seed_catalog.py (imports the 84 legacy products)
  tests/
web/               Next.js App Router + TypeScript + Tailwind
mobile/            Expo + React Native + TypeScript
docs/              architecture, API, security, deployment
```

## 3. Key technical decisions

| Concern | Decision | Why |
|---|---|---|
| Money | Integer **pesewas** everywhere (`price_pesewas`), GHS only | No floating-point rounding errors; Paystack uses minor units |
| ORM style | SQLAlchemy 2.0 typed, **sync** sessions | Simpler, well-tested; FastAPI runs sync routes in a thread pool |
| Passwords | **Argon2id** (`argon2-cffi`, library defaults, rehash on login when params change) | OWASP-recommended |
| Web auth | Access JWT (15 min) + opaque refresh token (30 days, rotated, reuse detection) in **httpOnly, Secure, SameSite=Lax** cookies; **double-submit CSRF** token for unsafe methods | Tokens never readable by JavaScript |
| Mobile auth | Same tokens returned in the body when `X-Client-Type: mobile`; stored in `expo-secure-store`; sent as `Authorization: Bearer` | No cookies on native |
| Refresh tokens | Stored **hashed** (SHA-256) with a family id; reuse of a rotated token revokes the whole family | Limits stolen-token damage |
| Email/reset tokens | Random 32-byte tokens, stored hashed, single-use, short expiry | DB leak doesn't leak usable tokens |
| Brute force | Per-IP and per-email sliding-window limits + account lockout after repeated failures | Credential stuffing & guessing |
| Access control | Role on user (`customer`, `admin`); every owned resource is queried **by id AND user_id** | Prevents IDOR |
| Payments | Server re-prices cart → pending order → Paystack initialize → verify via Paystack API (amount, currency, reference, status) → webhook with HMAC-SHA512 signature check and idempotent event log | Browser redirect is never trusted |
| Stock | Decremented in the same transaction that marks the order paid, with row locks (`SELECT … FOR UPDATE`) | No overselling under concurrency |
| Uploads | Size limit, Pillow decode + re-encode to WebP, random filenames, never trust the client MIME type | Malicious file uploads |
| Recently viewed | Client-side only (localStorage / AsyncStorage) | Not worth storing personal browsing history server-side |

## 4. Database design

All tables have `id` (integer PK unless stated), `created_at`, `updated_at`.

| Table | Key columns | Notes |
|---|---|---|
| `roles` | `name` (unique) | `customer`, `admin` |
| `users` | `email` (unique, lower-case), `password_hash`, `first_name`, `last_name`, `phone`, `role_id`, `is_active`, `email_verified_at`, `failed_login_count`, `locked_until`, `marketing_opt_in` | |
| `refresh_tokens` | `user_id`, `token_hash` (unique), `family_id`, `expires_at`, `revoked_at`, `replaced_by_id`, `user_agent`, `ip` | Sessions |
| `user_tokens` | `user_id`, `purpose` (`verify_email`/`reset_password`), `token_hash` (unique), `expires_at`, `used_at` | |
| `categories` | `slug` (unique), `name`, `parent_id`, `sort_order`, `is_active` | Two levels: Women → Basic Tops / Dresses / African Prints, etc. |
| `products` | `sku` (unique, legacy id e.g. `men-016`), `slug` (unique), `name`, `description`, `category_id`, `price_pesewas`, `compare_at_pesewas`, `status` (`draft`/`active`/`archived`), `is_featured`, `is_bestseller`, `popularity` | |
| `product_images` | `product_id`, `url`, `alt`, `sort_order` | |
| `sizes` | `code` (unique), `label`, `sort_order`, `group` (`adult`/`kids`) | Admin-managed |
| `colours` | `name` (unique), `hex` | Admin-managed |
| `product_variants` | `product_id`, `size_id`, `colour_id` (nullable), `sku` (unique), `stock`, `is_active`; unique(`product_id`,`size_id`,`colour_id`) | **= product sizes + inventory** |
| `carts` | `user_id` (unique) | Guest carts live client-side and merge on login |
| `cart_items` | `cart_id`, `variant_id`, `quantity`; unique(`cart_id`,`variant_id`) | |
| `wishlists` / `wishlist_items` | `user_id` / `wishlist_id`, `product_id` | |
| `addresses` | `user_id`, `full_name`, `phone`, `line1`, `line2`, `city`, `region`, `digital_address` (GhanaPost GPS), `is_default` | |
| `coupons` | `code` (unique, upper-case), `kind` (`percent`/`fixed`), `value`, `min_subtotal_pesewas`, `max_uses`, `used_count`, `starts_at`, `ends_at`, `is_active` | |
| `orders` | `number` (unique, human-readable), `user_id`, `status`, `payment_status`, `subtotal`, `discount`, `delivery_fee`, `total` (pesewas), `currency`, `coupon_id`, shipping address **snapshot** columns, `tracking_number` | |
| `order_items` | `order_id`, `product_id`, `variant_id`, `product_name`, `size_label`, `unit_price_pesewas`, `quantity`, `line_total_pesewas` | Snapshot so later price edits don't change history |
| `order_status_history` | `order_id`, `status`, `note`, `created_by_id` | Shipping updates / tracking timeline |
| `payments` | `order_id`, `reference` (unique), `amount_pesewas`, `currency`, `status`, `channel`, `paystack_transaction_id`, `paid_at`, `gateway_response`, `raw` (JSON) | |
| `payment_events` | `event_key` (unique), `event_type`, `reference`, `payload`, `processed_at` | Webhook idempotency |
| `reviews` | `product_id`, `user_id`, `rating` (1–5, check constraint), `title`, `body`, `status` (`pending`/`approved`/`rejected`), `verified_purchase`; unique(`product_id`,`user_id`) | Moderated |
| `newsletter_subscribers` | `email` (unique), `confirmed_at`, `unsubscribed_at`, `token_hash` | |
| `promotions` | `title`, `subtitle`, `image_url`, `link_url`, `placement`, `starts_at`, `ends_at`, `is_active`, `sort_order` | Homepage banners |
| `audit_logs` | `actor_id`, `action`, `entity_type`, `entity_id`, `changes` (JSON), `ip` | Admin & security events |

Indexes: every FK; `products(status, category_id)`, `products(price_pesewas)`, `products(created_at)`, `orders(user_id, created_at)`, `payments(reference)`, `audit_logs(created_at)`.

### Order state machine

```
pending_payment ──paid──▶ paid ──▶ processing ──▶ shipped ──▶ delivered
       │                    │            │
       └──▶ cancelled        └────────────┴──▶ refunded / cancelled (admin, audited)
```

`payment_status`: `unpaid`, `paid`, `failed`, `refunded`. An order becomes `paid` **only** inside the payment-verification service.

## 5. API surface (v1)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `GET /auth/csrf` |
| Account | `GET/PATCH /me`, `POST /me/change-password`, `GET/POST /me/addresses`, `PATCH/DELETE /me/addresses/{id}` |
| Catalog | `GET /categories`, `GET /products?q=&category=&min_price=&max_price=&sort=&page=`, `GET /products/{slug}`, `GET /products/{slug}/related`, `GET /promotions` |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/{id}`, `POST /cart/merge`, `POST /cart/quote` (price a guest cart) |
| Wishlist | `GET /wishlist`, `POST /wishlist/{product_id}`, `DELETE /wishlist/{product_id}` |
| Checkout | `POST /checkout` (creates order + initializes Paystack), `GET /payments/verify/{reference}`, `POST /payments/paystack/webhook` |
| Orders | `GET /orders`, `GET /orders/{number}` |
| Reviews | `GET /products/{slug}/reviews`, `POST /products/{slug}/reviews` |
| Newsletter | `POST /newsletter/subscribe`, `POST /newsletter/unsubscribe` |
| Admin | `/admin/stats`, `/admin/products` (CRUD + images + variants), `/admin/categories`, `/admin/sizes`, `/admin/colours`, `/admin/orders` (+status), `/admin/payments`, `/admin/customers`, `/admin/coupons`, `/admin/promotions`, `/admin/reviews`, `/admin/audit-logs` |

Interactive docs: `/api/docs` (disabled in production unless enabled explicitly).

## 6. Brand & UI direction

Built from the strongest ideas in the reference projects (Haru Fashion's lean header, wishlist-first cards,
pagination, keyboard accessibility and PWA; the multi-page category structure of Merlin Fashion;
the wishlist/cart flows of "Modimal"), with an original NellyShop identity:

* **Palette** — Ivory `#FAF7F2` background · Ink `#1C1917` text · Terracotta `#B4532A` primary
  (an evolution of the legacy orange `#E75608`) · Kente Gold `#C8A165` accent · Forest `#2F5D50` for success/African-print highlights · Stone `#E7E1D8` borders.
* **Type** — *Cormorant Garamond* (display headings) + *Inter* (UI/body).
* **Patterns** — slim announcement bar · lean header (logo, Women/Men/Kids/African Prints, search, account, wishlist, bag) ·
  slide-in cart drawer + full cart page · 3:4 product cards with wishlist heart and hover zoom ·
  product page with gallery, size chips, stock indicator, accordions (details, delivery, returns) ·
  filter sidebar (drawer on mobile) with sort and pagination · subtle fade/slide animations honouring `prefers-reduced-motion`.
* **Honesty rules** — testimonials come only from real approved reviews; no fake scarcity, no invented discounts.
