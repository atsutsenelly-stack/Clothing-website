import { REFERENCE_RE } from "./format";

/** Same rule the server enforces; checked here only to give faster feedback. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters.";
  if (!/[A-Za-z]/.test(pw) || !/[^A-Za-z]/.test(pw)) return "Mix letters with numbers or symbols.";
  return null;
}

/** Only ever open Paystack's own hosted checkout. */
export function isPaystackUrl(url: string): boolean {
  const m = /^https:\/\/([^/?#:]+)(?:[/?#]|$)/i.exec(url);
  if (!m) return false;
  const host = m[1].toLowerCase();
  return host === "paystack.com" || host.endsWith(".paystack.com");
}

export function isValidReference(ref: unknown): ref is string {
  return typeof ref === "string" && REFERENCE_RE.test(ref);
}

export const GHANA_REGIONS = [
  "Greater Accra", "Ashanti", "Central", "Eastern", "Western", "Western North", "Volta", "Oti",
  "Northern", "Savannah", "North East", "Upper East", "Upper West", "Bono", "Bono East", "Ahafo",
] as const;
