"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/context/auth";
import { api, ApiClientError } from "@/lib/client";

/** Only allow same-site relative redirects (prevents open-redirect abuse of ?next=). */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/account";
  return next;
}

/** Client-side mirror of the backend password rules (the server still enforces them). */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters.";
  if (pw.length > 128) return "Use at most 128 characters.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9\W_]/.test(pw)) return "Mix letters with numbers or symbols.";
  return null;
}

type Errors = Record<string, string | undefined>;

function useFormErrors() {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const fromApi = (err: unknown) => {
    if (err instanceof ApiClientError) {
      const fieldErrors: Errors = {};
      for (const e of err.errors) if (e.field) fieldErrors[e.field] = e.message;
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? "" : err.message);
    } else {
      setFormError("We couldn't reach NellyShop. Check your connection and try again.");
    }
  };
  return { errors, setErrors, formError, setFormError, fromApi };
}

export function Field({
  id, label, error, hint, ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} name={id} className="field" aria-invalid={!!error} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} {...props} />
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function PasswordField(props: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={props.id} className="label">{props.label}</label>
      <div className="relative">
        <input
          id={props.id}
          name={props.id}
          type={show ? "text" : "password"}
          className="field pr-11"
          required
          maxLength={128}
          autoComplete={props.autoComplete}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          aria-invalid={!!props.error}
          aria-describedby={props.error ? `${props.id}-error` : props.hint ? `${props.id}-hint` : undefined}
        />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 px-3 text-muted" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {props.hint && !props.error && <p id={`${props.id}-hint`} className="mt-1 text-xs text-muted">{props.hint}</p>}
      {props.error && <p id={`${props.id}-error`} className="mt-1 text-xs text-danger">{props.error}</p>}
    </div>
  );
}

export function FormAlert({ message, tone = "error" }: { message: string; tone?: "error" | "success" }) {
  if (!message) return null;
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`border px-4 py-3 text-sm ${tone === "error" ? "border-danger/30 bg-red-50 text-danger" : "border-forest/30 bg-emerald-50 text-forest"}`}>
      {message}
    </p>
  );
}

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { errors, formError, setFormError, fromApi } = useFormErrors();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const user = await login(email.trim(), password);
      router.push(user.role === "admin" && next === "/account" ? "/admin" : next);
      router.refresh();
    } catch (err) {
      fromApi(err);
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert message={formError} />
      <Field id="email" label="Email address" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
      <PasswordField id="password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} error={errors.password} />
      <div className="text-right">
        <Link href="/forgot-password" className="text-sm underline underline-offset-4 hover:text-terracotta">Forgot your password?</Link>
      </div>
      <button type="submit" className="btn-primary w-full" disabled={busy || !email || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", password: "", confirm: "", marketing_opt_in: false });
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, formError, setFormError, fromApi } = useFormErrors();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  function validate(): boolean {
    const v: Errors = {};
    if (!form.first_name.trim()) v.first_name = "Please enter your first name.";
    if (!form.last_name.trim()) v.last_name = "Please enter your last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) v.email = "Please enter a valid email address.";
    const pw = passwordProblem(form.password);
    if (pw) v.password = pw;
    if (form.confirm !== form.password) v.confirm = "Passwords do not match.";
    setErrors(v);
    return Object.keys(v).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!validate()) return;
    setBusy(true);
    try {
      await register({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        marketing_opt_in: form.marketing_opt_in,
      });
      router.push("/account?welcome=1");
    } catch (err) {
      fromApi(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert message={formError} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="first_name" label="First name" autoComplete="given-name" required maxLength={80} value={form.first_name} onChange={set("first_name")} error={errors.first_name} />
        <Field id="last_name" label="Last name" autoComplete="family-name" required maxLength={80} value={form.last_name} onChange={set("last_name")} error={errors.last_name} />
      </div>
      <Field id="email" label="Email address" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={set("email")} error={errors.email} />
      <Field id="phone" label="Phone (optional)" type="tel" autoComplete="tel" maxLength={20} placeholder="+233 …" value={form.phone} onChange={set("phone")} error={errors.phone} />
      <PasswordField id="password" label="Password" autoComplete="new-password" value={form.password} onChange={(v) => setForm((f) => ({ ...f, password: v }))} error={errors.password} hint="At least 10 characters, with letters and numbers or symbols." />
      <PasswordField id="confirm" label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={(v) => setForm((f) => ({ ...f, confirm: v }))} error={errors.confirm} />
      <label className="flex items-start gap-2 text-sm text-ink-soft">
        <input type="checkbox" className="mt-0.5 size-4 accent-terracotta" checked={form.marketing_opt_in} onChange={set("marketing_opt_in")} />
        Send me news about new arrivals and offers.
      </label>
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "Creating your account…" : "Create account"}
      </button>
      <p className="text-center text-xs text-muted">
        By creating an account you agree to our <Link href="/terms" className="underline">Terms</Link> and{" "}
        <Link href="/privacy" className="underline">Privacy policy</Link>.
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const { formError, setFormError, fromApi } = useFormErrors();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const res = await api<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
      setDone(res.message);
    } catch (err) {
      fromApi(err);
    } finally {
      setBusy(false);
    }
  }

  if (done) return <FormAlert tone="success" message={done} />;
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert message={formError} />
      <Field id="email" label="Email address" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" className="btn-primary w-full" disabled={busy || !email}>
        {busy ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { errors, setErrors, formError, setFormError, fromApi } = useFormErrors();

  if (!token) return <FormAlert message="This reset link is incomplete. Please request a new one." />;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem || password !== confirm) {
      setErrors({ new_password: problem ?? undefined, confirm: password !== confirm ? "Passwords do not match." : undefined });
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, new_password: password } });
      setDone(true);
    } catch (err) {
      fromApi(err);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-5">
        <FormAlert tone="success" message="Your password has been reset." />
        <Link href="/login" className="btn-primary w-full">Sign in</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert message={formError} />
      <PasswordField id="new_password" label="New password" autoComplete="new-password" value={password} onChange={setPassword} error={errors.new_password} hint="At least 10 characters, with letters and numbers or symbols." />
      <PasswordField id="confirm" label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} error={errors.confirm} />
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "Saving…" : "Reset password"}
      </button>
    </form>
  );
}

export function VerifyEmail() {
  const token = useSearchParams().get("token") ?? "";
  const { refreshUser } = useAuth();
  const [state, setState] = useState<{ kind: "busy" | "ok" | "error"; message: string }>({ kind: "busy", message: "Confirming your email…" });
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    if (!token) return;
    sent.current = true;
    api<{ message: string }>("/auth/verify-email", { method: "POST", body: { token } })
      .then((r) => {
        setState({ kind: "ok", message: r.message });
        void refreshUser();
      })
      .catch((e) => setState({ kind: "error", message: e instanceof ApiClientError ? e.message : "Could not confirm your email." }));
  }, [token, refreshUser]);

  if (!token) return <FormAlert message="This confirmation link is incomplete." />;
  return (
    <div className="space-y-5" aria-live="polite">
      {state.kind === "busy" ? <p className="text-ink-soft">{state.message}</p> : <FormAlert tone={state.kind === "ok" ? "success" : "error"} message={state.message} />}
      {state.kind !== "busy" && (
        <Link href="/account" className="btn-primary w-full">Go to my account</Link>
      )}
    </div>
  );
}
