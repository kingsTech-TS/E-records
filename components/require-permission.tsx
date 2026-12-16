"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMe } from "@/lib/hooks";
import { navAllowed, type Permission } from "@/lib/permissions";
import { Card, EmptyState } from "./ui";
import { PageSkeleton } from "./page-skeleton";

/** UI-level guard for direct URL access. The backend still enforces every permission. */
export function RequirePermission({
  anyOf,
  roles,
  children,
}: {
  anyOf: Permission[];
  roles?: readonly string[];
  children: ReactNode;
}) {
  const { data: me, isLoading } = useMe();
  if (isLoading || !me) return <PageSkeleton />;
  if (!navAllowed(me, { anyOf, roles })) return <Forbidden />;
  return <>{children}</>;
}

export function Forbidden() {
  return (
    <Card className="mx-auto max-w-lg">
      <EmptyState
        icon={<ShieldCheck className="size-5" />}
        title="You don't have access to this page"
        hint="Your role doesn't include this permission. Ask an administrator if you need it."
        action={
          <Link href="/dashboard" className="text-sm font-medium text-teal hover:underline">
            Back to dashboard
          </Link>
        }
      />
    </Card>
  );
}
