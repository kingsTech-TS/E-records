"use client";

import { LoaderCircle, X, CircleAlert, ChevronLeft, ChevronRight } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { ApiError } from "@/lib/api/envelope";
import { humanize, initials } from "@/lib/format";
import type { PageMeta } from "@/lib/api/envelope";

export function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ Button

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "teal";
  size?: "sm" | "md";
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-amber text-ink shadow-sm hover:bg-amber-600",
        variant === "teal" && "bg-teal text-white hover:bg-teal-700",
        variant === "secondary" && "border border-teal/30 bg-surface text-teal hover:bg-teal-50",
        variant === "ghost" && "text-ink-muted hover:bg-teal-50 hover:text-teal",
        variant === "danger" && "border border-danger/30 bg-surface text-danger hover:bg-danger-100",
        className,
      )}
      {...rest}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

// ------------------------------------------------------------------ Card

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-card)]", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, action, subtitle }: { title: ReactNode; action?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ------------------------------------------------------------------ Page header

export function PageHeader({ title, crumbs, actions }: { title: string; crumbs?: string[]; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {crumbs && crumbs.length > 0 && (
          <p className="mt-1 text-xs text-ink-muted">
            {crumbs.map((c, i) => (
              <span key={i}>
                {i > 0 && <span className="mx-1.5 text-ink-faint">/</span>}
                {c}
              </span>
            ))}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Form fields

/** Callers can pass their own width (e.g. "w-48"); otherwise inputs fill their container. */
const hasWidth = (c?: string) => !!c && /(^|\s)(w-|min-w-|max-w-)/.test(c.replace(/\b\w+:w-/g, ""));
const inputBase =
  "rounded-xl border border-line bg-mist/60 px-3 text-sm text-ink placeholder:text-ink-faint transition-colors focus:border-teal focus:bg-surface focus:outline-none focus:ring-2 focus:ring-teal/15 disabled:opacity-60";

export function Field({
  label,
  error,
  hint,
  children,
  required,
  className,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  required?: boolean;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-muted">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-faint">{hint}</p>
      ) : null}
    </div>
  );
}

type WithLabel = { label?: string; error?: string; hint?: string };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & WithLabel>(function Input(
  { label, error, hint, className, id, required, ...rest },
  ref,
) {
  const auto = useId();
  const el = (
    <input
      ref={ref}
      id={id ?? auto}
      required={required}
      aria-invalid={!!error || undefined}
      className={cx(inputBase, !hasWidth(className) && "w-full", "h-10", error && "border-danger", className)}
      {...rest}
    />
  );
  if (!label) return el;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id ?? auto}>
      {el}
    </Field>
  );
});

export function Select({
  label,
  error,
  hint,
  className,
  id,
  required,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & WithLabel) {
  const auto = useId();
  const el = (
    <select
      id={id ?? auto}
      required={required}
      aria-invalid={!!error || undefined}
      className={cx(inputBase, !hasWidth(className) && "w-full", "h-10 pr-8", error && "border-danger", className)}
      {...rest}
    >
      {children}
    </select>
  );
  if (!label) return el;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id ?? auto}>
      {el}
    </Field>
  );
}

export function Textarea({ label, error, hint, className, id, required, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & WithLabel) {
  const auto = useId();
  const el = (
    <textarea
      id={id ?? auto}
      required={required}
      aria-invalid={!!error || undefined}
      className={cx(inputBase, !hasWidth(className) && "w-full", "min-h-20 py-2", error && "border-danger", className)}
      {...rest}
    />
  );
  if (!label) return el;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id ?? auto}>
      {el}
    </Field>
  );
}

export function EnumOptions({ values, placeholder }: { values: readonly string[]; placeholder?: string }) {
  return (
    <>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {values.map((v) => (
        <option key={v} value={v}>
          {humanize(v)}
        </option>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ Dialog (native <dialog>: focus trap + Esc for free)

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={cx(
        "m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-hidden rounded-[var(--radius-card)] bg-surface p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]",
        // Phones: a bottom sheet, full width, so forms get the whole screen width.
        "max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none",
        wide ? "max-w-3xl" : "max-w-lg",
      )}
    >
      {open && (
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-base font-semibold">{title}</h2>
            <button onClick={onClose} className="rounded-full p-1.5 text-ink-muted hover:bg-mist" aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
          <div className="scroll-thin overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-mist/50 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

// ------------------------------------------------------------------ Status

type Tone = "teal" | "tealSoft" | "amber" | "muted" | "danger" | "outline";

const toneClass: Record<Tone, string> = {
  teal: "bg-teal text-white",
  tealSoft: "bg-teal-100 text-teal-800",
  amber: "bg-amber text-ink",
  muted: "bg-mist-200 text-ink-muted",
  danger: "bg-danger text-white",
  outline: "border border-teal/40 text-teal bg-surface",
};

export function Badge({ tone = "tealSoft", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", toneClass[tone], className)}>
      {children}
    </span>
  );
}

/** One status → color mapping for the whole app. Always rendered with its label (never color alone). */
export const STATUS_TONE: Record<string, Tone> = {
  scheduled: "outline",
  checked_in: "amber",
  completed: "teal",
  cancelled: "muted",
  no_show: "muted",
  requested: "outline",
  in_progress: "amber",
  active: "teal",
  archived: "muted",
  deceased: "muted",
  discontinued: "muted",
  final: "tealSoft",
  entered_in_error: "danger",
  success: "tealSoft",
  failure: "danger",
  stat: "danger",
  urgent: "amber",
  routine: "muted",
  normal: "tealSoft",
  low: "amber",
  high: "amber",
  abnormal: "amber",
  critical: "danger",
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? "muted"} className={className}>
      {humanize(status)}
    </Badge>
  );
}

// ------------------------------------------------------------------ Avatar

const AVATAR_TINTS = ["bg-teal text-white", "bg-amber text-ink", "bg-teal-100 text-teal-800", "bg-teal-700 text-white"];

export function Avatar({ name, size = "md", className }: { name: string | null | undefined; size?: "sm" | "md" | "lg"; className?: string }) {
  const n = name ?? "?";
  const tint = AVATAR_TINTS[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TINTS.length];
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        size === "sm" && "size-7 text-[10px]",
        size === "md" && "size-9 text-xs",
        size === "lg" && "size-16 text-lg",
        tint,
        className,
      )}
    >
      {initials(n)}
    </span>
  );
}

// ------------------------------------------------------------------ States

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cx("relative overflow-hidden rounded-lg bg-mist-200", className)}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  );
}

export function EmptyState({ title, hint, icon, action }: { title: string; hint?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {icon && <div className="mb-1 rounded-full bg-teal-50 p-3 text-teal">{icon}</div>}
      <p className="text-sm font-medium text-ink">{title}</p>
      {hint && <p className="max-w-sm text-xs text-ink-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const e = error instanceof ApiError ? error : null;
  const msg = e?.message ?? (error instanceof Error ? error.message : "Something went wrong.");
  return (
    <div className={cx("flex items-start gap-3 rounded-xl bg-danger-100/70 text-sm text-danger", compact ? "p-3" : "m-5 p-4")} role="alert">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{e?.status === 403 ? "You don't have access to this." : msg}</p>
        {e?.requestId && <p className="mt-0.5 font-mono text-[11px] opacity-80">Request ID: {e.requestId}</p>}
      </div>
      {onRetry && (
        <button onClick={onRetry} className="shrink-0 text-xs font-semibold underline">
          Retry
        </button>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx("size-5 animate-spin text-teal", className)} aria-label="Loading" />;
}

// ------------------------------------------------------------------ Pagination

export function Pagination({ meta, onPage }: { meta: PageMeta | null | undefined; onPage: (p: number) => void }) {
  if (!meta || meta.pages <= 1) {
    return meta ? <p className="px-5 py-3 text-xs text-ink-muted">{meta.total} result{meta.total === 1 ? "" : "s"}</p> : null;
  }
  return (
    <div className="flex items-center justify-between px-5 py-3 text-xs text-ink-muted">
      <span>
        Page {meta.page} of {meta.pages} · {meta.total} results
      </span>
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Tabs

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string }>; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="scroll-thin flex gap-1 overflow-x-auto rounded-full bg-surface p-1 shadow-[var(--shadow-card)]">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
            value === t.id ? "bg-teal text-white" : "text-ink-muted hover:text-teal",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Table helpers

/** Below `md`, rows stack into cards (see `.table-stack` in globals.css); give each Td a `label`. */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="table-stack w-full text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cx("border-b border-line px-5 py-2.5 text-[11px] font-semibold tracking-wide text-ink-muted uppercase", className)}>{children}</th>;
}

/**
 * `label` is the column name shown beside the value when rows stack on small screens.
 * Leave it out for the cell that identifies the row (it becomes the card's title) and for action cells.
 */
export function Td({ children, className, label }: { children?: ReactNode; className?: string; label?: string }) {
  return (
    <td data-label={label} className={cx("border-b border-line/70 px-5 py-3 align-middle", className)}>
      {children}
    </td>
  );
}

export function DefList({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-medium tracking-wide text-ink-faint uppercase">{k}</dt>
          <dd className="mt-0.5 text-sm break-words text-ink">{v || <span className="text-ink-faint">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
