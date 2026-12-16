"use client";

import type { CSSProperties, ReactNode } from "react";
import { cx } from "./ui";

/** Series colors drawn only from the brand palette (teal family + amber), in a fixed order. */
export const SERIES = [
  { solid: "var(--color-teal)", soft: "var(--color-teal-100)", text: "text-teal" },
  { solid: "var(--color-amber)", soft: "var(--color-amber-100)", text: "text-amber-600" },
  { solid: "var(--color-teal-700)", soft: "var(--color-teal-300)", text: "text-teal-700" },
  { solid: "var(--color-teal-300)", soft: "var(--color-teal-50)", text: "text-teal-700" },
];

// ------------------------------------------------------------------ Ring gauge (mockup "Efficiency")

export function RingGauge({
  value,
  label,
  caption,
  color = SERIES[0].solid,
  display,
}: {
  value: number | null;
  label: string;
  caption?: string;
  color?: string;
  display?: string;
}) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const v = value == null || Number.isNaN(value) ? 0 : Math.max(0, Math.min(100, value));
  return (
    <figure className="flex flex-col items-center gap-1.5" title={caption}>
      <div className="relative size-14">
        <svg viewBox="0 0 56 56" className="size-14 -rotate-90" aria-hidden>
          <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-mist-200)" strokeWidth="5" />
          <circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${(v / 100) * c} ${c}`}
            className="transition-[stroke-dasharray] duration-700"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-ink">
          {display ?? (value == null ? "—" : Math.round(v))}
        </span>
      </div>
      <figcaption className="text-center text-[11px] leading-tight font-medium text-ink-muted">{label}</figcaption>
    </figure>
  );
}

// ------------------------------------------------------------------ Bar chart (mockup "Completed tasks")

export function BarChart({
  data,
  height = 120,
  ariaLabel,
}: {
  data: Array<{ label: string; value: number; sub?: string; highlight?: boolean }>;
  height?: number;
  ariaLabel: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure aria-label={ariaLabel}>
      <div className="flex items-end justify-between gap-2" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="group flex h-full flex-1 flex-col items-center justify-end" title={`${d.label}: ${d.value}`}>
            <div
              className="w-full max-w-[22px] rounded-full transition-[height] duration-700"
              style={{
                height: `${Math.max(6, (d.value / max) * 100)}%`,
                background: d.highlight
                  ? "var(--color-amber)"
                  : `linear-gradient(180deg, ${SERIES[i % 2 === 0 ? 0 : 2].solid}, ${SERIES[i % 2 === 0 ? 0 : 2].soft})`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between gap-2">
        {data.map((d, i) => (
          <div key={i} className="flex-1 text-center">
            <p className="text-[13px] font-bold text-ink">{d.value}</p>
            <p className="text-[10px] text-ink-faint">{d.label}</p>
          </div>
        ))}
      </div>
    </figure>
  );
}

// ------------------------------------------------------------------ Sparkline / trend (vitals)

export function TrendChart({
  series,
  height = 140,
}: {
  series: Array<{ name: string; color: string; points: Array<{ t: number; v: number | null }> }>;
  height?: number;
}) {
  const all = series.flatMap((s) => s.points.filter((p) => p.v != null));
  if (all.length < 2) return <p className="py-6 text-center text-xs text-ink-muted">Not enough readings for a trend yet.</p>;
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  const v0 = Math.min(...all.map((p) => p.v as number));
  const v1 = Math.max(...all.map((p) => p.v as number));
  const W = 600;
  const pad = 8;
  const x = (t: number) => pad + ((t - t0) / Math.max(1, t1 - t0)) * (W - pad * 2);
  const y = (v: number) => pad + (1 - (v - v0) / Math.max(1, v1 - v0)) * (height - pad * 2);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" aria-hidden>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={W} y1={height * f} y2={height * f} stroke="var(--color-line)" strokeDasharray="4 6" />
        ))}
        {series.map((s) => {
          const pts = s.points.filter((p) => p.v != null).sort((a, b) => a.t - b.t);
          return (
            <g key={s.name}>
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                points={pts.map((p) => `${x(p.t)},${y(p.v as number)}`).join(" ")}
              />
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <span className="size-2 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Timeline (mockup Gantt)

export type TimelineBar = {
  key: string;
  start: number;
  end: number;
  label: string;
  /** 0–100: solid portion, the rest is the soft tint (mockup's progress pills). */
  progress?: number;
  colorIndex?: number;
  /** Overrides colors by status (operational views). */
  tone?: "scheduled" | "checked_in" | "completed" | "muted";
  title?: string;
  onClick?: () => void;
};

export type TimelineRow = { key: string; title: string; subtitle?: string; badge?: ReactNode; bars: TimelineBar[] };

const TONE_BAR: Record<NonNullable<TimelineBar["tone"]>, string> = {
  scheduled: "bg-teal-100 text-teal-800 ring-1 ring-teal/30",
  checked_in: "bg-amber text-ink",
  completed: "bg-teal text-white",
  muted: "bg-mist-200 text-ink-muted line-through",
};

export function Timeline({
  columns,
  domain,
  rows,
  now,
  empty,
}: {
  columns: Array<{ label: string; sub?: string; highlight?: boolean }>;
  domain: [number, number];
  rows: TimelineRow[];
  now?: number;
  empty?: ReactNode;
}) {
  const [d0, d1] = domain;
  const pct = (t: number) => ((Math.min(Math.max(t, d0), d1) - d0) / (d1 - d0)) * 100;
  const nowPct = now != null && now >= d0 && now <= d1 ? pct(now) : null;
  return (
    <div className="scroll-thin overflow-x-auto">
      {/* At least ~3.5rem per column so hour/day labels never collide; narrower name column on phones. */}
      <div
        className="min-w-[calc(8rem+var(--cols)*3.25rem)] sm:min-w-[max(680px,calc(13rem+var(--cols)*3.5rem))]"
        style={{ "--cols": columns.length } as CSSProperties}
      >
        {/* header */}
        <div className="flex">
          <div className="w-32 shrink-0 sm:w-52" />
          <div className="relative flex flex-1">
            {columns.map((c, i) => (
              <div key={i} className="flex-1 pb-3 text-center">
                <span className={cx("text-xs font-semibold", c.highlight ? "rounded-full bg-amber px-2 py-0.5 text-ink" : "text-ink")}>{c.label}</span>
                {c.sub && <span className="block text-[10px] text-ink-faint">{c.sub}</span>}
              </div>
            ))}
          </div>
        </div>
        {/* body */}
        <div className="relative flex flex-col gap-3">
          <div className="pointer-events-none absolute inset-y-0 right-0 left-32 flex sm:left-52">
            {columns.map((_, i) => (
              <div key={i} className="flex-1 border-l border-dashed border-line first:border-l-0" />
            ))}
            {nowPct != null && <div className="absolute inset-y-0 w-0.5 rounded bg-amber/80" style={{ left: `${nowPct}%` }} />}
          </div>
          {rows.length === 0 && empty}
          {rows.map((row, ri) => (
            <div key={row.key} className="flex items-center">
              <div className="w-32 shrink-0 pr-2 sm:w-52 sm:pr-4">
                <div className="flex items-center gap-2.5 rounded-full bg-surface py-1.5 pr-3 pl-1.5 shadow-[var(--shadow-card)]">
                  <span
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ background: SERIES[ri % SERIES.length].solid }}
                  >
                    {row.title.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-[11px] font-semibold tracking-wide text-ink uppercase">{row.title}</p>
                    {row.subtitle && <p className="truncate text-[10px] text-ink-muted">{row.subtitle}</p>}
                  </div>
                  {row.badge && <span className="hidden sm:inline-flex">{row.badge}</span>}
                </div>
              </div>
              <div className="relative h-11 flex-1">
                {row.bars.map((b) => {
                  const left = pct(b.start);
                  // Progress pills need room for the dots and the percentage; shorter bars keep the label in the tooltip.
                  const minWidth = b.tone ? 7 : b.progress != null ? 15 : 2.5;
                  const width = Math.min(Math.max(pct(b.end) - left, minWidth), 100 - left);
                  const left2 = Math.min(left, 100 - width);
                  const showLabel = !!b.tone || width >= 24;
                  const s = SERIES[(b.colorIndex ?? ri) % SERIES.length];
                  const Tag = b.onClick ? "button" : "div";
                  return (
                    <Tag
                      key={b.key}
                      onClick={b.onClick}
                      title={b.title ?? b.label}
                      className={cx(
                        "absolute top-1 bottom-1 flex items-center overflow-hidden rounded-full text-left text-xs font-semibold shadow-sm transition-transform",
                        b.onClick && "cursor-pointer hover:-translate-y-0.5",
                        b.tone && TONE_BAR[b.tone],
                      )}
                      style={{
                        left: `${left2}%`,
                        width: `${width}%`,
                        ...(b.tone
                          ? {}
                          : {
                              background: `linear-gradient(90deg, ${s.solid} 0%, ${s.solid} ${b.progress ?? 100}%, ${s.soft} ${b.progress ?? 100}%, ${s.soft} 100%)`,
                              color: "white",
                            }),
                      }}
                    >
                      {!b.tone && (
                        <span className="ml-1.5 flex shrink-0 items-center gap-0.5 rounded-full bg-white/90 px-1.5 py-1" aria-hidden>
                          <span className="size-2 rounded-full" style={{ background: s.solid }} />
                          <span className="size-2 rounded-full bg-ink/80" />
                        </span>
                      )}
                      {showLabel ? <span className="min-w-0 flex-1 truncate px-2">{b.label}</span> : <span className="flex-1" />}
                      {b.progress != null && !b.tone && (
                        // The percentage sits on the soft tint unless the bar is nearly full.
                        <span className={cx("shrink-0 pr-3 text-[13px] font-bold", b.progress < 85 && "text-ink/75")}>{Math.round(b.progress)}%</span>
                      )}
                    </Tag>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Kanban board (mockup Draft / In progress / Editing / Done)

export function Board({
  columns,
}: {
  columns: Array<{ key: string; title: string; count?: number; children: ReactNode; accent?: string }>;
}) {
  return (
    <div className="scroll-thin grid snap-x snap-mandatory auto-cols-[85%] grid-flow-col gap-4 overflow-x-auto pb-2 sm:snap-none sm:auto-cols-[minmax(250px,1fr)]">
      {columns.map((c) => (
        <section key={c.key} aria-label={c.title} className="flex min-w-0 snap-start flex-col">
          <h3 className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold tracking-[0.14em] text-ink uppercase">
            {c.accent && <span className="size-2 rounded-full" style={{ background: c.accent }} />}
            {c.title}
            {c.count != null && <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] tracking-normal text-ink-muted shadow-sm">{c.count}</span>}
          </h3>
          <div className="flex flex-1 flex-col gap-3">{c.children}</div>
        </section>
      ))}
    </div>
  );
}
