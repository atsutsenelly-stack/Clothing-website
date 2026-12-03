"use client";

import { BadgeCheck, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { formatDate } from "@/components/account/OrderList";
import { FormAlert } from "@/components/auth/forms";
import { useAuth } from "@/context/auth";
import { api, ApiClientError } from "@/lib/client";
import type { Review } from "@/lib/types";

type ReviewPage = { items: Review[]; average: number | null; count: number; distribution: Record<string, number> };

export function Stars({ value, size = "size-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex text-gold" aria-label={`${value.toFixed(1)} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= Math.round(value) ? "fill-gold" : "fill-none"}`} aria-hidden />
      ))}
    </span>
  );
}

export function Reviews({ slug, productName }: { slug: string; productName: string }) {
  const { user } = useAuth();
  const [data, setData] = useState<ReviewPage | null>(null);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    api<ReviewPage>(`/products/${encodeURIComponent(slug)}/reviews`)
      .then(setData)
      .catch(() => setData({ items: [], average: null, count: 0, distribution: {} }));
  }, [slug]);

  return (
    <section className="container-page border-t border-stone py-14" aria-labelledby="reviews-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews-heading" className="text-3xl font-semibold">Customer reviews</h2>
          {data && data.count > 0 && data.average !== null && (
            <p className="mt-2 flex items-center gap-2 text-sm">
              <Stars value={data.average} /> {data.average.toFixed(1)} · {data.count} review{data.count === 1 ? "" : "s"}
            </p>
          )}
        </div>
        {!writing &&
          (user ? (
            <button type="button" className="btn-outline py-2" onClick={() => setWriting(true)}>Write a review</button>
          ) : (
            <Link href={`/login?next=/product/${slug}`} className="text-sm underline underline-offset-4">Sign in to write a review</Link>
          ))}
      </div>

      {writing && <ReviewForm slug={slug} productName={productName} onDone={() => setWriting(false)} />}

      {data === null ? (
        <div className="mt-8 h-24 animate-pulse bg-stone/40" />
      ) : data.items.length === 0 ? (
        <p className="mt-6 text-ink-soft">No reviews yet. Bought this piece? Tell others what you think.</p>
      ) : (
        <ul className="mt-8 grid gap-6 md:grid-cols-2">
          {data.items.map((r) => (
            <li key={r.id} className="bg-white p-6">
              <Stars value={r.rating} />
              {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
              {r.body && <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{r.body}</p>}
              <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
                {r.author} · {formatDate(r.created_at)}
                {r.verified_purchase && <span className="inline-flex items-center gap-1 text-forest"><BadgeCheck className="size-3.5" /> Verified purchase</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewForm({ slug, productName, onDone }: { slug: string; productName: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (sent) {
    return (
      <div className="mt-6">
        <FormAlert tone="success" message="Thank you! Your review will appear once our team has checked it." />
        <button type="button" className="mt-3 text-sm underline" onClick={onDone}>Close</button>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setError("Please choose a star rating.");
    setBusy(true);
    setError("");
    try {
      await api(`/products/${encodeURIComponent(slug)}/reviews`, { method: "POST", body: { rating, title, body } });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not send your review. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 max-w-xl space-y-4 bg-white p-6">
      <p className="font-semibold">Your review of {productName}</p>
      <FormAlert message={error} />
      <fieldset>
        <legend className="label">Rating</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => setRating(i)} className="p-1 text-gold">
              <Star className={`size-6 ${i <= rating ? "fill-gold" : ""}`} />
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="review-title" className="label">Title (optional)</label>
        <input id="review-title" className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label htmlFor="review-body" className="label">Review (optional)</label>
        <textarea id="review-body" className="field min-h-28" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="flex gap-3">
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Sending…" : "Submit review"}</button>
        <button type="button" className="btn-outline" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
