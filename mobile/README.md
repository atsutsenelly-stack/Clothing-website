# NellyShop mobile app

React Native + Expo (SDK 58, TypeScript, Expo Router). It uses the same FastAPI backend as the website.

## What it does

| Tab / screen | |
|---|---|
| Home | New arrivals and popular products, departments |
| Shop | Search, department filters, sort, infinite scroll |
| Product | Photos, sizes (sold-out sizes disabled), add to bag |
| Bag | Server-priced bag — the same bag as on the website |
| Account | Sign in / create account, email-verification reminder, orders |
| Checkout | Saved or new Ghana address, discount code, pay with Paystack |
| Payment | Confirms the payment **with the server** after Paystack |

## Run it

```bash
cd mobile
npm install
cp .env.example .env          # then set EXPO_PUBLIC_API_URL for your device
npx expo start                # press a (Android) / i (iOS), or scan the QR code with Expo Go
```

Start the backend so the phone can reach it, e.g. `uvicorn app.main:app --host 0.0.0.0 --port 8000`.
`expo-secure-store` and `expo-web-browser` are included in Expo Go; for store builds use EAS
(`npx eas-cli@latest build`). `ios/` and `android/` are generated — don't edit them by hand.

## Checks

```bash
npm test            # Jest (jest-expo): API client token handling, validation
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
npx expo-doctor
```

## How sign-in and payment work (security)

- The app sends `X-Client-Type: mobile`; the API then returns tokens in the response instead of cookies.
- The access token (15 min) is kept **in memory only**. The refresh token is kept in the iOS Keychain /
  Android Keystore via `expo-secure-store`, rotated on every use, and deleted when the server rejects it.
- Checkout: the app sends only the address, discount code and `client: "mobile"`. The server re-prices
  the bag, creates the order and returns Paystack's hosted page, which opens in a secure browser session
  (`WebBrowser.openAuthSessionAsync`). The app only opens `https://*.paystack.com` URLs.
- After paying, Paystack redirects to the website's `/checkout/callback?app=1`, which hands over to
  `nellyshop://payment?reference=…`. **Returning to the app does not mark anything as paid** — the
  Payment screen asks the API, which verifies the transaction (reference, amount, currency, status) with
  Paystack. The Paystack webhook confirms it independently.
- The Paystack secret key is never in the app. Anything in `EXPO_PUBLIC_*` is public.
- Release builds refuse to start with a non-HTTPS API URL.

## Known limitations

- Guests can browse, but adding to the bag needs an account (the bag lives on the server).
- Password reset and email verification open the website.
- Not yet tested on physical devices — run through checkout with Paystack **test** keys on an Android
  and an iOS device before publishing.
