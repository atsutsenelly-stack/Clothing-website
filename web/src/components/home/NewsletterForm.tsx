"use client";

import { useState } from "react";

import { api, ApiClientError } from "@/lib/client";

export function NewsletterForm({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; message?: string }>({ kind: "idle" });
  const dark = tone === "dark";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "busy" });
    try {
      const res = await api<{ message: string }>("/newsletter/subscribe", { method: "POST", body: { email } });
      setState({ kind: "ok", message: res.message });
      setEmail("");
    } catch (err) {
      const message =
        err instanceof ApiClientError && err.status === 422
          ? "Please enter a valid email address."
          : err instanceof ApiClientError
            ? err.message
            : "Could not subscribe right now. Please try again.";
      setState({ kind: "error", message });
    }
  }

  const id = `newsletter-email-${tone}`;
  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Email address
        </label>
        <input
          id={id}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address"
          aria-invalid={state.kind === "error"}
          aria-describedby={`${id}-status`}
          className={
            dark
              ? "w-full rounded-sm border border-white/20 bg-white/5 px-3 py-2.5 text-sm text-ivory placeholder:text-stone/50 focus:border-gold focus:outline-none"
              : "field"
          }
        />
        <button type="submit" disabled={state.kind === "busy"} className={dark ? "btn bg-gold text-ink hover:bg-ivory" : "btn-primary"}>
          {state.kind === "busy" ? "Joining…" : "Subscribe"}
        </button>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        className={`mt-2 min-h-5 text-sm ${state.kind === "error" ? (dark ? "text-red-300" : "text-danger") : dark ? "text-gold" : "text-forest"}`}
      >
        {state.message}
      </p>
    </form>
  );
}
