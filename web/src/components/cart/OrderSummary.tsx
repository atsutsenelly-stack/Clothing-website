import { formatCedis } from "@/lib/format";
import type { Quote } from "@/lib/types";

export function SummaryRows({ quote }: { quote: Quote }) {
  return (
    <dl className="space-y-3 text-sm">
      <div className="flex justify-between">
        <dt>Subtotal</dt>
        <dd>{formatCedis(quote.subtotal_pesewas)}</dd>
      </div>
      {quote.discount_pesewas > 0 && (
        <div className="flex justify-between text-forest">
          <dt>Discount{quote.coupon_code ? ` (${quote.coupon_code})` : ""}</dt>
          <dd>−{formatCedis(quote.discount_pesewas)}</dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt>Delivery</dt>
        <dd>{quote.delivery_fee_pesewas === 0 ? "Free" : formatCedis(quote.delivery_fee_pesewas)}</dd>
      </div>
      <div className="flex justify-between border-t border-stone pt-4 text-base font-semibold">
        <dt>Total</dt>
        <dd>{formatCedis(quote.total_pesewas)}</dd>
      </div>
    </dl>
  );
}

export function CouponField({ value, onApply, error, applied }: {
  value: string;
  onApply: (code: string) => void;
  error: string | null;
  applied: string | null;
}) {
  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("coupon") ?? "").trim();
        onApply(code);
      }}
    >
      <label htmlFor="coupon" className="label">Discount code</label>
      <div className="flex gap-2">
        <input id="coupon" name="coupon" defaultValue={value} maxLength={40} className="field uppercase" aria-invalid={!!error} aria-describedby="coupon-msg" />
        <button type="submit" className="btn-outline px-4 py-2">Apply</button>
      </div>
      <p id="coupon-msg" className={`mt-1 min-h-4 text-xs ${error ? "text-danger" : "text-forest"}`} role="status">
        {error ?? (applied ? `Code ${applied} applied.` : "")}
      </p>
    </form>
  );
}
