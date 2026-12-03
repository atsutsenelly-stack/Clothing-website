"use client";

import { LogOut, MapPin, Package, ShieldCheck, User as UserIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

import { Field, FormAlert, PasswordField, passwordProblem } from "@/components/auth/forms";
import { useAuth } from "@/context/auth";
import { api, ApiClientError } from "@/lib/client";
import type { Address, User } from "@/lib/types";

const TABS = [
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "orders", label: "Orders", icon: Package },
  { id: "addresses", label: "Addresses", icon: MapPin },
  { id: "security", label: "Password", icon: ShieldCheck },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <Account />
    </Suspense>
  );
}

function Account() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>("profile");

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/account");
  }, [loading, user, router]);

  if (loading || !user) return <AccountSkeleton />;

  return (
    <div className="container-page py-10">
      <p className="eyebrow">My account</p>
      <h1 className="mt-2 text-4xl font-semibold">Hello, {user.first_name}</h1>
      {params.get("welcome") && <div className="mt-6"><FormAlert tone="success" message="Welcome to NellyShop! Your account has been created." /></div>}
      {!user.email_verified && <VerifyBanner />}

      <div className="mt-8 grid gap-10 md:grid-cols-[220px_1fr]">
        <nav aria-label="Account sections">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {TABS.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? "page" : undefined}
                  className={`flex w-full items-center gap-2 whitespace-nowrap px-4 py-2.5 text-left text-sm ${tab === id ? "bg-ink text-ivory" : "hover:bg-stone/60"}`}
                >
                  <Icon className="size-4" /> {label}
                </button>
              </li>
            ))}
            {user.role === "admin" && (
              <li>
                <Link href="/admin" className="flex items-center gap-2 px-4 py-2.5 text-sm text-terracotta hover:bg-stone/60">Admin dashboard</Link>
              </li>
            )}
            <li>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  router.push("/");
                }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-muted hover:bg-stone/60"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </li>
          </ul>
        </nav>
        <section className="min-w-0">
          {tab === "profile" && <ProfileForm user={user} />}
          {tab === "orders" && <Orders />}
          {tab === "addresses" && <Addresses />}
          {tab === "security" && <ChangePassword />}
        </section>
      </div>
    </div>
  );
}

function VerifyBanner() {
  const [msg, setMsg] = useState("");
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-gold bg-gold/10 px-4 py-3 text-sm">
      <span>{msg || "Please confirm your email address — we sent you a link when you registered."}</span>
      {!msg && (
        <button
          type="button"
          className="font-semibold underline underline-offset-4"
          onClick={async () => {
            try {
              setMsg((await api<{ message: string }>("/auth/resend-verification", { method: "POST" })).message);
            } catch (e) {
              setMsg(e instanceof ApiClientError ? e.message : "Could not send the email. Try again later.");
            }
          }}
        >
          Resend link
        </button>
      )}
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [form, setForm] = useState({ first_name: user.first_name, last_name: user.last_name, phone: user.phone ?? "", marketing_opt_in: user.marketing_opt_in });
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    setErrors({});
    try {
      const updated = await api<User>("/me", { method: "PATCH", body: { ...form, phone: form.phone.trim() || null } });
      setUser(updated);
      setStatus({ tone: "success", message: "Your details have been saved." });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(Object.fromEntries(err.errors.filter((x) => x.field).map((x) => [x.field!, x.message])));
        setStatus({ tone: "error", message: err.message });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-5">
      <h2 className="text-2xl font-semibold">Personal details</h2>
      {status && <FormAlert tone={status.tone} message={status.message} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="first_name" label="First name" required maxLength={80} value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} error={errors.first_name} />
        <Field id="last_name" label="Last name" required maxLength={80} value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} error={errors.last_name} />
      </div>
      <Field id="email" label="Email" value={user.email} disabled hint="Contact us to change the email on your account." />
      <Field id="phone" label="Phone" type="tel" maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-terracotta" checked={form.marketing_opt_in} onChange={(e) => setForm({ ...form, marketing_opt_in: e.target.checked })} />
        Email me about new arrivals and offers
      </label>
      <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

function Orders() {
  return (
    <div>
      <h2 className="text-2xl font-semibold">Order history</h2>
      <div className="mt-6 border border-dashed border-stone px-6 py-12 text-center">
        <Package className="mx-auto size-10 text-muted" aria-hidden />
        <p className="mt-4 text-ink-soft">You haven&apos;t placed any orders yet.</p>
        <Link href="/shop" className="btn-primary mt-6">Start shopping</Link>
      </div>
    </div>
  );
}

const EMPTY_ADDRESS = { full_name: "", phone: "", line1: "", line2: "", city: "", region: "", digital_address: "", is_default: false };
const REGIONS = [
  "Greater Accra", "Ashanti", "Central", "Eastern", "Western", "Western North", "Volta", "Oti",
  "Northern", "Savannah", "North East", "Upper East", "Upper West", "Bono", "Bono East", "Ahafo",
];

function Addresses() {
  const [items, setItems] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<{ id: number | null; data: typeof EMPTY_ADDRESS } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(() => api<Address[]>("/me/addresses").then(setItems), []);
  useEffect(() => {
    api<Address[]>("/me/addresses").then(setItems).catch(() => setItems([]));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setErrors({});
    setMessage("");
    const body = { ...editing.data, line2: editing.data.line2 || null, digital_address: editing.data.digital_address || null };
    try {
      if (editing.id) await api(`/me/addresses/${editing.id}`, { method: "PATCH", body });
      else await api("/me/addresses", { method: "POST", body });
      setEditing(null);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(Object.fromEntries(err.errors.filter((x) => x.field).map((x) => [x.field!, x.message])));
        setMessage(err.message);
      }
    }
  }

  async function remove(id: number) {
    if (!window.confirm("Delete this address?")) return;
    await api(`/me/addresses/${id}`, { method: "DELETE" });
    await load();
  }

  if (editing) {
    const d = editing.data;
    const set = (k: keyof typeof EMPTY_ADDRESS) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setEditing({ ...editing, data: { ...d, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value } });
    return (
      <form onSubmit={save} className="max-w-xl space-y-5">
        <h2 className="text-2xl font-semibold">{editing.id ? "Edit address" : "New address"}</h2>
        <FormAlert message={message} />
        <Field id="full_name" label="Full name" required maxLength={160} value={d.full_name} onChange={set("full_name")} error={errors.full_name} autoComplete="name" />
        <Field id="phone" label="Phone" type="tel" required maxLength={20} value={d.phone} onChange={set("phone")} error={errors.phone} autoComplete="tel" />
        <Field id="line1" label="Address" required maxLength={200} value={d.line1} onChange={set("line1")} error={errors.line1} autoComplete="address-line1" placeholder="House number and street" />
        <Field id="line2" label="Landmark / apartment (optional)" maxLength={200} value={d.line2} onChange={set("line2")} error={errors.line2} autoComplete="address-line2" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="city" label="Town / city" required maxLength={100} value={d.city} onChange={set("city")} error={errors.city} autoComplete="address-level2" />
          <div>
            <label htmlFor="region" className="label">Region</label>
            <select id="region" required className="field" value={d.region} onChange={set("region")} aria-invalid={!!errors.region}>
              <option value="">Select region</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {errors.region && <p className="mt-1 text-xs text-danger">{errors.region}</p>}
          </div>
        </div>
        <Field id="digital_address" label="GhanaPost GPS (optional)" maxLength={20} placeholder="e.g. GA-123-4567" value={d.digital_address} onChange={set("digital_address")} error={errors.digital_address} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-terracotta" checked={d.is_default} onChange={set("is_default")} /> Make this my default address
        </label>
        <div className="flex gap-3">
          <button type="submit" className="btn-primary">Save address</button>
          <button type="button" className="btn-outline" onClick={() => setEditing(null)}>Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Saved addresses</h2>
        <button type="button" className="btn-outline py-2" onClick={() => setEditing({ id: null, data: EMPTY_ADDRESS })}>Add address</button>
      </div>
      {items === null ? (
        <div className="mt-6 h-32 animate-pulse bg-stone/40" />
      ) : items.length === 0 ? (
        <p className="mt-6 text-ink-soft">You have no saved addresses yet.</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((a) => (
            <li key={a.id} className="border border-stone bg-white p-5 text-sm">
              {a.is_default && <p className="eyebrow mb-2">Default</p>}
              <p className="font-semibold">{a.full_name}</p>
              <p className="mt-1 text-ink-soft">{a.line1}{a.line2 ? `, ${a.line2}` : ""}</p>
              <p className="text-ink-soft">{a.city}, {a.region}</p>
              {a.digital_address && <p className="text-ink-soft">{a.digital_address}</p>}
              <p className="text-ink-soft">{a.phone}</p>
              <div className="mt-4 flex gap-4">
                <button type="button" className="underline underline-offset-4" onClick={() => setEditing({ id: a.id, data: { ...EMPTY_ADDRESS, ...a, line2: a.line2 ?? "", digital_address: a.digital_address ?? "" } })}>Edit</button>
                <button type="button" className="text-danger underline underline-offset-4" onClick={() => remove(a.id)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ChangePassword() {
  const { setUser } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (problem) return setErrors({ new_password: problem });
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      await api("/me/change-password", { method: "POST", body: { current_password: current, new_password: next } });
      setUser(null); // the server signed out every session
      router.push("/login?next=/account");
    } catch (err) {
      if (err instanceof ApiClientError) setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-5">
      <h2 className="text-2xl font-semibold">Change password</h2>
      <p className="text-sm text-ink-soft">For your security you will be signed out of all devices afterwards.</p>
      <FormAlert message={message} />
      <PasswordField id="current_password" label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} />
      <PasswordField id="new_password" label="New password" autoComplete="new-password" value={next} onChange={setNext} error={errors.new_password} hint="At least 10 characters, with letters and numbers or symbols." />
      <button type="submit" className="btn-primary" disabled={busy || !current || !next}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}

function AccountSkeleton() {
  return (
    <div className="container-page py-10" aria-busy="true">
      <div className="h-4 w-24 animate-pulse bg-stone/70" />
      <div className="mt-3 h-10 w-64 animate-pulse bg-stone/70" />
      <div className="mt-10 h-64 animate-pulse bg-stone/40" />
    </div>
  );
}
