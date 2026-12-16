import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PatientDetailView } from "@/components/patients/patient-detail";

export const metadata: Metadata = { title: "Patient" };

export default function PatientPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PatientDetailView />
    </Suspense>
  );
}
