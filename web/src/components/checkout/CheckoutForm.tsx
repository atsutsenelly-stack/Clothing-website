"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { VerifyBanner } from "@/components/account/VerifyBanner";
import { Field, FormAlert } from "@/components/auth/forms";
import { CouponField, SummaryRows } from "@/components/cart/OrderSummary";
import { useAuth } from "@/context/auth";
import { useStore } from "@/context/store";
import { api, ApiClientError } from "@/lib/client";
import { formatCedis } from "@/lib/format";
import { GHANA_REGIONS } from "@/lib/site";
import type { Address, CheckoutSummary } from "@/lib/types";

type CheckoutOut = { order_number: string; reference: string; authorization_url: string; total_pesewas: number };

const EMPTY = { full_name: "", phone: "", line1: "", line2: "", city: "", region: "", digital_address: "" };

/** Only ever send the shopper to Paystack's own hosted checkout. */
export function isPaystackUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "paystack.com" || u.hostname.endsWith(".paystack.com"));
  } catch {
    return false;
  }
}

export async function startPaystack(path: string, body?: unknown): Promise<CheckoutOut> {
  const out = await api<CheckoutOut>(path, { method: "POST", body });
  if (!isPaystackUrl(out.authorization_url)) throw new Error("Unexpected payment page address.");
  window.location.assign(out.authorization_url);
  return out;
}

export function CheckoutForm() {
  const { user, loading } = useAuth();
  const { ready, cart } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const [coupon, setCoupon] = useState(params.get("coupon") ?? "");
  const [quote, setQuote] = useState<CheckoutSummary | null>(null);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<number | "new" | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saveAddress, setSaveAddress] = useState(true);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/checkout");
  }, [loading, user, router]);

  // Saved addresses: pre-select the default one.
  useEffect(() => {
    if (!user) return;
    api<Address[]>("/me/addresses")
      .then((list) => {
        setAddresses(list);
        setAddressId((list.find((a) => a.is_default) ?? list[0])?.id ?? "new");
      })
      .catch(() => {
        setAddresses([]);
        setAddressId("new");
      });
  }, [user]);

  // Server-priced summary of the account bag.
  const bagSignature = cart.map((l) => `${l.variant_id}:${l.quantity}`).join(",");
  useEffect(() => {
    if (!user || !ready) return;
    const qs = coupon ? `?coupon_code=${encodeURIComponent(coupon)}` : "";
    let active = true;
    api<CheckoutSummary>(`/checkout/summary${qs}`)
      .then((q) => active && setQuote(q))
      .catch(() => active && setMessage("We couldn't load your order summary. Please refresh the page."));
    return () => {
      active = false;
    };
  }, [user, ready, coupon, bagSignature]);

  if (loading || !user || !ready || addresses === null) {
    return <div className="container-page min-h-[60vh] py-12" aria-busy="true" />;
  }

  if (cart.length === 0 && quote && quote.lines.length === 0) {
    return (
      <div className="container-page flex min-h-[50vh] flex-col items-center justify-center py-16 text-center">
        <h1 className="text-4xl font-semibold">Your bag is empty</h1>
        <Link href="/shop" className="btn-primary mt-8">Start shopping</Link>
      </div>
    );
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErrors({});
    setMessage("");
    setBusy(true);
    const body =
      addressId === "new"
        ? {
            address: { ...form, line2: form.line2 || null, digital_address: form.digital_address || null, is_default: addresses!.length === 0 },
            save_address: saveAddress,
          }
        : { address_id: addressId };
    try {
      // The server re-prices the bag, creates the order and returns Paystack's hosted checkout page.
      await startPaystack("/checkout", { ...body, coupon_code: quote?.coupon_code ?? null, notes: notes || null, client: "web" });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(Object.fromEntries(err.errors.filter((x) => x.field).map((x) => [x.field!.replace(/^address\./, ""), x.message])));
        setMessage(err.message);
      } else {
        setMessage("We couldn't start the payment. Please try again.");
      }
      setBusy(false);
    }
  }

  // Until the summary says otherwise, assume a confirmed email is needed (the server checks again).
  const needsVerifying = !user.email_verified && (quote?.email_verification_required ?? true);
  const canPay = !!quote && quote.ok && !needsVerifying && !busy;

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">Checkout</h1>
      {needsVerifying && (
        <div className="mt-6 space-y-2">
          <VerifyBanner />
          <p className="text-sm text-ink-soft">Please verify your email before paying, so we can send your order confirmation.</p>
        </div>
      )}
      <form onSubmit={submit} className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]" noValidate={false}>
        <div className="space-y-8">
          <FormAlert message={message} />
          <fieldset className="space-y-4">
            <legend className="mb-4 text-2xl font-semibold">Delivery address</legend>
            {addresses.map((a) => (
              <label key={a.id} className={`flex cursor-pointer gap-3 border p-4 text-sm ${addressId === a.id ? "border-ink bg-white" : "border-stone"}`}>
                <input type="radio" name="address" className="mt-1 accent-terracotta" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                <span>
                  <span className="font-semibold">{a.full_name}</span> · {a.phone}
                  <br />
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.region}
                  {a.digital_address ? ` (${a.digital_address})` : ""}
                </span>
              </label>
            ))}
            {addresses.length > 0 && (
              <label className={`flex cursor-pointer items-center gap-3 border p-4 text-sm ${addressId === "new" ? "border-ink bg-white" : "border-stone"}`}>
                <input type="radio" name="address" className="accent-terracotta" checked={addressId === "new"} onChange={() => setAddressId("new")} />
                Use a new address
              </label>
            )}
            {addressId === "new" && (
              <div className="space-y-5 pt-2">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id="full_name" label="Full name" required maxLength={160} value={form.full_name} onChange={set("full_name")} error={errors.full_name} autoComplete="name" />
                  <Field id="phone" label="Phone" type="tel" required maxLength={20} value={form.phone} onChange={set("phone")} error={errors.phone} autoComplete="tel" />
                </div>
                <Field id="line1" label="Address" required maxLength={200} value={form.line1} onChange={set("line1")} error={errors.line1} autoComplete="address-line1" placeholder="House number and street" />
                <Field id="line2" label="Landmark / apartment (optional)" maxLength={200} value={form.line2} onChange={set("line2")} error={errors.line2} autoComplete="address-line2" />
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field id="city" label="Town / city" required maxLength={100} value={form.city} onChange={set("city")} error={errors.city} autoComplete="address-level2" />
                  <div>
                    <label htmlFor="region" className="label">Region</label>
                    <select id="region" required className="field" value={form.region} onChange={set("region")} aria-invalid={!!errors.region}>
                      <option value="">Select region</option>
                      {GHANA_REGIONS.map((r) => <option key={r}>{r}</option>)}
                    </select>
                    {errors.region && <p className="mt-1 text-xs text-danger">{errors.region}</p>}
                  </div>
                  <Field id="digital_address" label="GhanaPost GPS" maxLength={20} placeholder="GA-123-4567" value={form.digital_address} onChange={set("digital_address")} error={errors.digital_address} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-terracotta" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                  Save this address to my account
                </label>
              </div>
            )}
          </fieldset>
          <div>
            <label htmlFor="notes" className="label">Delivery notes (optional)</label>
            <textarea id="notes" className="field min-h-24" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Call when you arrive" />
          </div>
        </div>

        <aside className="h-fit bg-white p-6 shadow-sm" aria-label="Order summary">
          <h2 className="mb-5 text-2xl font-semibold">Your order</h2>
          {quote ? (
            <>
              <ul className="mb-5 space-y-3 border-b border-stone pb-5 text-sm">
                {quote.lines.map((l) => (
                  <li key={l.variant_id} className="flex justify-between gap-3">
                    <span>
                      {l.name} <span className="text-muted">· {l.size} × {l.quantity}</span>
                      {l.problem && <span className="block text-xs text-danger">{l.problem}</span>}
                    </span>
                    <span className="shrink-0">{formatCedis(l.line_total_pesewas)}</span>
                  </li>
                ))}
              </ul>
              <SummaryRows quote={quote} />
              {quote.problems.map((p) => <p key={p} className="mt-3 text-sm text-danger">{p}</p>)}
            </>
          ) : (
            <div className="h-40 animate-pulse bg-stone/40" />
          )}
        </aside>
        {/* Rendered outside the form above so the coupon form is not nested. */}
        <div className="lg:col-start-2">
          <button type="submit" className="btn-primary w-full" disabled={!canPay}>
            <Lock className="size-4" /> {busy ? "Opening secure payment…" : quote ? `Pay ${formatCedis(quote.total_pesewas)}` : "Pay"}
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            You&apos;ll pay on Paystack&apos;s secure page with Mobile Money or card. We never see your card details.
          </p>
          {quote && !quote.ok && (
            <p className="mt-2 text-center text-xs text-danger">
              Some items need attention. <Link href="/cart" className="underline">Review your bag</Link>
            </p>
          )}
        </div>
      </form>
      <div className="mt-6 max-w-[380px] lg:ml-auto">
        <CouponField value={coupon} onApply={setCoupon} error={quote?.coupon_error ?? null} applied={quote?.coupon_code ?? null} />
      </div>
    </div>
  );
}
