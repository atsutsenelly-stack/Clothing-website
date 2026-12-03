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
* The bag, wishlist and recently-viewed lists live in `localStorage` for now; server sync and checkout come in Phase 6.
