/**
 * Public configuration. EXPO_PUBLIC_* values are compiled into the app and readable by anyone
 * who has it — never put secrets here (the Paystack secret key lives only on the server).
 */
const raw = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";

export const API_URL = raw.replace(/\/$/, "");
export const WEBSITE_URL = (process.env.EXPO_PUBLIC_WEBSITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
/** Paystack sends the shopper back to the website, which hands over to the app on this URL. */
export const PAYMENT_RETURN_URL = "nellyshop://payment";

if (!__DEV__ && !API_URL.startsWith("https://")) {
  // Tokens and personal data must never travel over plain HTTP in a release build.
  throw new Error("EXPO_PUBLIC_API_URL must use https:// in production builds.");
}
