import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { NewPatient } from "./new-patient";

export const metadata: Metadata = { title: "Register patient" };

export default function NewPatientPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["patients:create"]}>
        <NewPatient />
      </RequirePermission>
    </Suspense>
  );
}
