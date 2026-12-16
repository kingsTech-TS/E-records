// Server-safe (ui.tsx is a client module, so its cx() cannot be called here).
const cx = (...c: Array<string | false | undefined>) => c.filter(Boolean).join(" ");

/**
 * The SEMRMS mark: a white medical cross on a rounded teal tile with an amber status dot.
 * app/icon.svg draws the same mark for the favicon; keep the two in step.
 */
export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span
      className={cx(
        "relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl",
        inverted ? "bg-white text-teal" : "bg-teal text-white",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[55%]" aria-hidden>
        <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" fill="currentColor" />
      </svg>
      <span
        className={cx(
          "absolute -top-1 -right-1 size-3 rounded-full border-2 bg-amber",
          inverted ? "border-teal-800" : "border-white",
        )}
      />
    </span>
  );
}
