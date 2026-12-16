"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, TriangleAlert, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { Button, cx } from "@/components/ui";
import { loginAction, type FormState } from "@/lib/auth-actions";

const NOTICES: Record<string, string> = {
  all: "You have been signed out of all sessions.",
  password: "Password changed. Please sign in with your new password.",
  reset: "Password reset. You can now sign in.",
};

function IconField({
  id,
  label,
  icon: Icon,
  trailing,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; icon: LucideIcon; trailing?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      <div className="group relative">
        <Icon
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-faint transition-colors group-focus-within:text-teal"
          aria-hidden
        />
        <input
          id={id}
          className={cx(
            "h-12 w-full rounded-2xl border border-line bg-mist/60 pl-11 text-sm text-ink transition-colors outline-none",
            "placeholder:text-ink-faint focus:border-teal focus:bg-surface focus:ring-4 focus:ring-teal/10",
            trailing ? "pr-12" : "pr-4",
          )}
          {...rest}
        />
        {trailing}
      </div>
    </div>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  // Controlled so a failed attempt (React resets the form after the action) keeps the username.
  const [username, setUsername] = useState("");
  const notice = NOTICES[params.get("signedOut") ?? ""];
  const trackCaps = (e: KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState("CapsLock"));

  return (
    <form action={action} className="flex flex-col gap-5">
      {notice && <p className="rounded-2xl bg-teal-50 px-4 py-3 text-sm text-teal-800">{notice}</p>}
      {state.error && (
        <p className="rounded-2xl bg-danger-100 px-4 py-3 text-sm text-danger" role="alert">
          {state.error}
        </p>
      )}
      <input type="hidden" name="next" value={params.get("next") ?? ""} />

      <IconField
        id="username"
        label="Username"
        name="username"
        icon={UserRound}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="e.g. j.smith"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus
        maxLength={50}
      />

      <div className="flex flex-col gap-1.5">
        <IconField
          id="password"
          label="Password"
          name="password"
          icon={KeyRound}
          type={showPassword ? "text" : "password"}
          placeholder="Your password"
          autoComplete="current-password"
          required
          maxLength={128}
          onKeyDown={trackCaps}
          onKeyUp={trackCaps}
          onBlur={() => setCapsLock(false)}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-xl text-ink-faint hover:bg-mist hover:text-teal"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          }
        />
        {capsLock && (
          <p className="flex items-center gap-1.5 text-xs text-amber-600" role="status">
            <TriangleAlert className="size-3.5" aria-hidden /> Caps Lock is on
          </p>
        )}
      </div>

      <div className="-mt-1 flex justify-end">
        <Link href="/reset-password" className="text-xs font-medium text-teal hover:underline">
          Forgot your password?
        </Link>
      </div>

      <Button type="submit" variant="primary" loading={pending} className="group h-12 rounded-2xl text-base">
        Sign in
        {!pending && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />}
      </Button>
    </form>
  );
}
