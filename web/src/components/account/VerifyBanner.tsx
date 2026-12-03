"use client";

import { useState } from "react";

import { api, ApiClientError } from "@/lib/client";

export function VerifyBanner() {
  const [msg, setMsg] = useState("");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-gold bg-gold/10 px-4 py-3 text-sm">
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

