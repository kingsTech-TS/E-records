import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { FacilitiesAdmin } from "@/components/admin";

export const metadata: Metadata = { title: "Facilities" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["facilities:manage"]}>
        <FacilitiesAdmin />
      </RequirePermission>
    </Suspense>
  );
}
