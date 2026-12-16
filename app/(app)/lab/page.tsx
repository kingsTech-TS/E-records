import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { LabPage } from "@/components/lab-page";
import { LAB_QUEUE_ROLES } from "@/lib/permissions";

export const metadata: Metadata = { title: "Laboratory" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["lab_orders:read"]} roles={LAB_QUEUE_ROLES}>
        <LabPage />
      </RequirePermission>
    </Suspense>
  );
}
