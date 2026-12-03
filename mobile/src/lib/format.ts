const fmt = new Intl.NumberFormat("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Money is handled in pesewas (integers) everywhere; this is display only. */
export function formatCedis(pesewas: number): string {
  return `GH₵${fmt.format(pesewas / 100)}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const REFERENCE_RE = /^[A-Za-z0-9._-]{6,100}$/;
