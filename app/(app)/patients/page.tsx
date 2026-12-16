import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PatientList } from "@/components/patients/patient-list";
import { RequirePermission } from "@/components/require-permission";

export const metadata: Metadata = { title: "Patients" };

export default function PatientsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["patients:read_demographics"]}>
        <PatientList />
      </RequirePermission>
    </Suspense>
  );
}
