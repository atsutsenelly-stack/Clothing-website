/** Format an amount held in pesewas (integer) as Ghana cedis, e.g. 25000 → "GH₵250.00". */
export function formatCedis(pesewas: number): string {
  const cedis = (pesewas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `GH₵${cedis}`;
}

/** Keep only allowed keys, dropping empty values and trimming long input. */
export function cleanParams(
  params: Record<string, string | string[] | undefined>,
  allowed: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of allowed) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value !== undefined && value !== "") out[key] = value.slice(0, 80);
  }
  return out;
}
