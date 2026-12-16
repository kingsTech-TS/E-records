"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ApiError, errorMessage } from "@/lib/api/envelope";
import { cx } from "./ui";

type Toast = { id: number; kind: "success" | "error"; text: string; requestId?: string | null };
type Ctx = { success: (text: string) => void; error: (err: unknown, prefix?: string) => void };

const ToastCtx = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-3), { ...t, id }]);
      setTimeout(() => dismiss(id), t.kind === "error" ? 8000 : 4000);
    },
    [dismiss],
  );
  const value: Ctx = {
    success: (text) => push({ kind: "success", text }),
    error: (err, prefix) =>
      push({
        kind: "error",
        text: prefix ? `${prefix}: ${errorMessage(err)}` : errorMessage(err),
        requestId: err instanceof ApiError ? err.requestId : null,
      }),
  };
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100%-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              "pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 text-sm shadow-[var(--shadow-pop)]",
              t.kind === "success" ? "bg-teal text-white" : "bg-surface text-ink ring-1 ring-danger/30",
            )}
          >
            {t.kind === "success" ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" />}
            <div className="min-w-0 flex-1">
              <p>{t.text}</p>
              {t.requestId && <p className="mt-0.5 font-mono text-[10px] text-ink-muted">Request ID: {t.requestId}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast(): Ctx {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("useToast outside ToastProvider");
  return c;
}
