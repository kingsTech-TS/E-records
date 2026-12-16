import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { AppointmentsPage } from "@/components/appointments-page";

export const metadata: Metadata = { title: "Appointments" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["appointments:read"]}>
        <AppointmentsPage />
      </RequirePermission>
    </Suspense>
  );
}
