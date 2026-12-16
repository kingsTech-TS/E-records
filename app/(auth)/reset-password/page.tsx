"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Input } from "@/components/ui";
import { confirmResetAction, requestResetAction, type FormState } from "@/lib/auth-actions";

export default function ResetPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [reqState, requestAction, requesting] = useActionState<FormState, FormData>(requestResetAction, {});
  const [conState, confirmAction, confirming] = useActionState<FormState, FormData>(confirmResetAction, {});

  return (
    <div className="mx-auto w-full max-w-sm">
      <h2 className="text-2xl font-bold tracking-tight">Reset password</h2>
      <p className="mt-1 mb-8 text-sm text-ink-muted">
        {step === "request" ? "Request a one-time reset token for your account." : "Enter the reset token and choose a new password."}
      </p>

      {step === "request" ? (
        <form action={requestAction} className="flex flex-col gap-4">
          {reqState.error && <p className="rounded-xl bg-danger-100 px-4 py-3 text-sm text-danger">{reqState.error}</p>}
          {reqState.ok && <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-800">{reqState.message}</p>}
          <Input label="Username" name="username" required autoComplete="username" error={reqState.fieldErrors?.username} />
          <Button type="submit" variant="primary" loading={requesting} className="h-11">
            Request reset token
          </Button>
          <button type="button" onClick={() => setStep("confirm")} className="text-sm text-teal hover:underline">
            I already have a token
          </button>
        </form>
      ) : (
        <form action={confirmAction} className="flex flex-col gap-4">
          {conState.error && <p className="rounded-xl bg-danger-100 px-4 py-3 text-sm text-danger">{conState.error}</p>}
          <Input label="Reset token" name="token" required autoComplete="one-time-code" error={conState.fieldErrors?.token} />
          <Input
            label="New password"
            name="new_password"
            type="password"
            required
            autoComplete="new-password"
            hint="At least 12 characters, mixing letters, numbers and symbols."
            error={conState.fieldErrors?.new_password}
          />
          <Input label="Confirm new password" name="confirm_password" type="password" required autoComplete="new-password" error={conState.fieldErrors?.confirm_password} />
          <Button type="submit" variant="primary" loading={confirming} className="h-11">
            Set new password
          </Button>
          <button type="button" onClick={() => setStep("request")} className="text-sm text-teal hover:underline">
            Back
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-ink-muted hover:text-teal">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
