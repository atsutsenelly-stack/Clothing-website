# NellyShop storefront (Next.js 16)

```powershell
cd web
npm install
Copy-Item .env.example .env.local
npm run dev          # http://localhost:3000 (the backend must be running on :8000)
```

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Unit & component tests (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |

* Browser calls go to `/api/v1/*` on this origin and are rewritten to the backend, so auth cookies stay first-party and httpOnly.
* Cache Components is enabled: catalogue data is fetched per request inside `<Suspense>`; static pages are prerendered.
* Guests keep the bag and wishlist in `localStorage`. At sign-in they are merged into the account on the server, and the server prices every line itself. The recently-viewed list stays local.
* Checkout sends the shopper to Paystack. The callback page asks the server to verify the payment; arriving back from Paystack proves nothing.
* `/admin` is the store dashboard. Its client-side guard only hides the screens; every admin API call is checked on the server.
* `/media/*` is rewritten to the backend too, so product photos load from this origin.
