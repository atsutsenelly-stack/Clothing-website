"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

/*
 * Charts for the admin dashboard. One series per chart, so one hue: brand terracotta
 * (#b4532a — validated: lightness band, chroma floor, ≥3:1 contrast on the white card).
 * Text always uses text tokens, never the series colour. Hover is an enhancement only:
 * every value is also available in the table view or printed beside the mark.
 */
const VIZ = {
  series: "#b4532a",
  wash: "rgba(180, 83, 42, 0.10)",
  grid: "#e7e1d8", // one step off the white surface
  axis: "#78716c", // text-secondary
  text: "#1c1917",
  surface: "#ffffff",
};

const compactCedis = (pesewas: number) => {
  const v = pesewas / 100;
  if (v >= 1_000_000) return `GH₵${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1)}M`;
  if (v >= 10_000) return `GH₵${(v / 1000).toFixed(0)}K`;
  return `GH₵${v.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
};
const fullCedis = (pesewas: number) => `GH₵${(pesewas / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Clean tick values from 0 to a rounded maximum. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v));
  return ticks;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// ---------------------------------------------------------------- stat tile
export function StatTile({ label, value, current, previous, period, hint }: {
  label: string;
  value: string;
  current?: number;
  previous?: number;
  period?: string;
  hint?: string;
}) {
  let delta: React.ReactNode = null;
  if (current !== undefined && previous !== undefined && period) {
    if (previous === 0) {
      delta = <span className="text-muted">{current > 0 ? "New this period" : `No change vs ${period}`}</span>;
    } else {
      const pct = ((current - previous) / previous) * 100;
      const up = pct > 0.5;
      const down = pct < -0.5;
      const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
      delta = (
        <span className={up ? "text-forest" : down ? "text-danger" : "text-muted"}>
          <Icon className="mr-0.5 inline size-3.5 align-[-2px]" aria-hidden />
          {up ? "+" : ""}{pct.toFixed(0)}% <span className="text-muted">vs {period}</span>
        </span>
      );
    }
  }
  return (
    <div className="bg-white p-5">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 font-sans text-3xl font-semibold tabular-nums">{value}</p>
      {(delta || hint) && <p className="mt-1 text-xs">{delta ?? <span className="text-muted">{hint}</span>}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- revenue over time
export type DayPoint = { date: string; revenue_pesewas: number; orders: number };

export function RevenueChart({ data, busy }: { data: DayPoint[]; busy?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const titleId = useId();

  const height = 260;
  const m = { top: 28, right: 16, bottom: 28, left: 64 }; // top room for the peak label
  const w = Math.max(0, width - m.left - m.right);
  const h = height - m.top - m.bottom;
  const max = Math.max(0, ...data.map((d) => d.revenue_pesewas));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const x = (i: number) => (data.length <= 1 ? w / 2 : (i / (data.length - 1)) * w);
  const y = (v: number) => h - (v / top) * h;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.revenue_pesewas).toFixed(1)}`).join("");
  const area = data.length ? `${line}L${x(data.length - 1).toFixed(1)},${h}L0,${h}Z` : "";
  const xTickEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(w / 90))));
  const last = data.length - 1;
  const peak = data.reduce((best, d, i) => (d.revenue_pesewas > (data[best]?.revenue_pesewas ?? -1) ? i : best), 0);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    setHover(Math.max(0, Math.min(last, Math.round((px / Math.max(1, w)) * last))));
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowRight") setHover((hv) => Math.min(last, (hv ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((hv) => Math.max(0, (hv ?? last + 1) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  }

  const hv = hover !== null ? data[hover] : null;
  const total = data.reduce((s, d) => s + d.revenue_pesewas, 0);

  return (
    <figure className="bg-white p-5" aria-labelledby={titleId}>
      <div className="mb-3 flex items-start justify-between gap-4">
        <figcaption id={titleId}>
          <p className="font-semibold">Revenue per day</p>
          <p className="text-xs text-muted">Verified payments only · total {fullCedis(total)}</p>
        </figcaption>
        <button type="button" className="text-xs underline underline-offset-4" onClick={() => setShowTable((s) => !s)} aria-expanded={showTable}>
          {showTable ? "Show chart" : "View as table"}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-[260px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs text-muted">
              <tr><th className="py-1.5 font-medium">Date</th><th className="py-1.5 text-right font-medium">Revenue</th><th className="py-1.5 text-right font-medium">Orders</th></tr>
            </thead>
            <tbody className="tabular-nums">
              {data.map((d) => (
                <tr key={d.date} className="border-t border-stone">
                  <td className="py-1.5">{shortDate(d.date)}</td>
                  <td className="py-1.5 text-right">{fullCedis(d.revenue_pesewas)}</td>
                  <td className="py-1.5 text-right">{d.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className={`relative transition-opacity ${busy ? "opacity-50" : ""}`}>
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label={`Daily revenue over ${data.length} days, total ${fullCedis(total)}. Use the table view for exact values.`}>
              <g transform={`translate(${m.left},${m.top})`}>
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke={VIZ.grid} strokeWidth={1} shapeRendering="crispEdges" />
                    <text x={-10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={VIZ.axis}>{compactCedis(t)}</text>
                  </g>
                ))}
                {data.map((d, i) =>
                  i % xTickEvery === 0 || i === last ? (
                    <text key={d.date} x={x(i)} y={h + 18} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"} fontSize={11} fill={VIZ.axis}>
                      {shortDate(d.date)}
                    </text>
                  ) : null,
                )}
                <path d={area} fill={VIZ.wash} />
                <path d={line} fill="none" stroke={VIZ.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {/* Selective direct labels: the peak and the latest day. */}
                {max > 0 && [peak, last].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
                  <g key={i}>
                    <circle cx={x(i)} cy={y(data[i].revenue_pesewas)} r={4.5} fill={VIZ.series} stroke={VIZ.surface} strokeWidth={2} />
                    <text x={x(i)} y={y(data[i].revenue_pesewas) - 10} textAnchor={i === last ? "end" : "middle"} fontSize={11} fontWeight={600} fill={VIZ.text}>
                      {compactCedis(data[i].revenue_pesewas)}
                    </text>
                  </g>
                ))}
                {hv && hover !== null && (
                  <g pointerEvents="none">
                    <line x1={x(hover)} x2={x(hover)} y1={0} y2={h} stroke={VIZ.axis} strokeWidth={1} shapeRendering="crispEdges" />
                    <circle cx={x(hover)} cy={y(hv.revenue_pesewas)} r={4.5} fill={VIZ.series} stroke={VIZ.surface} strokeWidth={2} />
                  </g>
                )}
                <rect
                  x={-8} y={0} width={w + 16} height={h} fill="transparent" tabIndex={0}
                  aria-label="Chart area. Use left and right arrow keys to read each day."
                  className="cursor-crosshair outline-none focus-visible:outline-2 focus-visible:outline-terracotta"
                  onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}
                />
              </g>
            </svg>
          )}
          {hv && hover !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-2 z-10 min-w-36 border border-stone bg-white px-3 py-2 text-xs shadow-md"
              style={{ left: Math.min(Math.max(0, m.left + x(hover) + 12), Math.max(0, width - 160)) }}
            >
              <p className="text-muted">{shortDate(hv.date)}</p>
              <p className="mt-1 flex items-center gap-2">
                <span className="inline-block h-0.5 w-3" style={{ background: VIZ.series }} aria-hidden />
                <span className="text-sm font-semibold tabular-nums">{fullCedis(hv.revenue_pesewas)}</span>
              </p>
              <p className="mt-0.5 text-muted">{hv.orders} order{hv.orders === 1 ? "" : "s"}</p>
            </div>
          )}
          {width === 0 && <div style={{ height }} />}
        </div>
      )}
    </figure>
  );
}

// ---------------------------------------------------------------- ranked bars
export type BarItem = { key: string; label: string; value: number; display: string; detail?: string };

/** Ranked horizontal bars, one hue, value at the tip. */
export function BarList({ title, subtitle, items, empty }: { title: string; subtitle?: string; items: BarItem[]; empty: string }) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure className="bg-white p-5">
      <figcaption className="mb-4">
        <p className="font-semibold">{title}</p>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </figcaption>
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((it) => (
            <li
              key={it.key}
              tabIndex={0}
              className="group relative outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
              onPointerEnter={() => setActive(it.key)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(it.key)}
              onBlur={() => setActive(null)}
              aria-label={`${it.label}: ${it.display}${it.detail ? `, ${it.detail}` : ""}`}
            >
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span className="truncate">{it.label}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 flex-1">
                  <div
                    className="h-full rounded-r transition-opacity"
                    style={{ width: `${Math.max(1.5, (it.value / max) * 100)}%`, background: VIZ.series, opacity: active && active !== it.key ? 0.55 : 1 }}
                  />
                </div>
                <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums">{it.display}</span>
              </div>
              {active === it.key && it.detail && (
                <div role="status" className="pointer-events-none absolute right-0 top-full z-10 mt-1 border border-stone bg-white px-3 py-1.5 text-xs shadow-md">
                  <span className="font-semibold">{it.display}</span> <span className="text-muted">· {it.detail}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
