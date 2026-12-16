import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div>
      <p className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold tracking-wide text-teal uppercase">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-amber" />
        </span>
        Staff portal
      </p>
      <h2 className="mt-4 text-3xl font-bold tracking-tight">Welcome back</h2>
      <p className="mt-1.5 mb-8 text-sm text-ink-muted">Sign in with your staff account to open today&apos;s workspace.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
