"use client";

import { useRouter } from "next/navigation";
import { PatientForm } from "@/components/patients/patient-form";
import { PageHeader } from "@/components/ui";

export function NewPatient() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Register patient" crumbs={["Patients", "New registration"]} />
      <PatientForm onDone={(p) => router.push(`/patients/${p.id}`)} />
    </div>
  );
}
