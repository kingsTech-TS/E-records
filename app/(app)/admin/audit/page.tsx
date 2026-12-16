import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { AuditAdmin } from "@/components/admin";

export const metadata: Metadata = { title: "Audit log" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["audit:read"]}>
        <AuditAdmin />
      </RequirePermission>
    </Suspense>
  );
}
