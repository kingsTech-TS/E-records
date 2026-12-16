"use client";

import { LogOut, ShieldCheck } from "lucide-react";
import { useActionState } from "react";
import { changePasswordAction, logoutAllAction, type FormState } from "@/lib/auth-actions";
import { fmtDateTime, humanize } from "@/lib/format";
import { useFacility, useMe } from "@/lib/hooks";
import { Avatar, Button, Card, CardHeader, DefList, Input, PageHeader, Skeleton } from "./ui";

export function AccountPage() {
  const { data: me } = useMe();
  const { data: facility } = useFacility(me?.facility_id);
  const [state, action, pending] = useActionState<FormState, FormData>(changePasswordAction, {});
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Account & security" crumbs={["Your profile, password and sessions"]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Profile" />
          <div className="px-5 pb-5">
            {!me ? (
              <Skeleton className="h-40" />
            ) : (
              <>
                <div className="mb-5 flex items-center gap-4">
                  <Avatar name={me.full_name} size="lg" />
                  <div>
                    <p className="text-lg font-bold">{me.full_name}</p>
                    <p className="text-sm text-ink-muted">{humanize(me.role)}</p>
                  </div>
                </div>
                <DefList
                  items={[
                    ["Username", <span key="u" className="font-mono">{me.username}</span>],
                    ["Facility", facility?.name ?? (me.facility_id ? "…" : "All facilities")],
                    ["Email", me.email],
                    ["Phone", me.phone],
                    ["Last sign-in", fmtDateTime(me.last_login_at)],
                    ["Permissions", `${me.permissions.length} granted`],
                  ]}
                />
                <p className="mt-4 text-xs text-ink-faint">Profile details are managed by an administrator.</p>
              </>
            )}
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Change password" subtitle="You'll be signed out everywhere afterwards." />
            <form action={action} className="space-y-4 px-5 pb-5">
              {state.error && <p className="rounded-xl bg-danger-100 px-3 py-2 text-sm text-danger">{state.error}</p>}
              <Input label="Current password" name="current_password" type="password" required autoComplete="current-password" error={state.fieldErrors?.current_password} />
              <Input
                label="New password"
                name="new_password"
                type="password"
                required
                autoComplete="new-password"
                hint="At least 12 characters, mixing letters, numbers and symbols."
                error={state.fieldErrors?.new_password}
              />
              <Input label="Confirm new password" name="confirm_password" type="password" required autoComplete="new-password" error={state.fieldErrors?.confirm_password} />
              <Button type="submit" variant="primary" loading={pending}>
                <ShieldCheck className="size-4" /> Update password
              </Button>
            </form>
          </Card>
          <Card>
            <CardHeader title="Sessions" subtitle="Sign out on every device, for example after losing a phone." />
            <form action={logoutAllAction} className="px-5 pb-5">
              <Button type="submit" variant="danger">
                <LogOut className="size-4" /> Sign out of all sessions
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
