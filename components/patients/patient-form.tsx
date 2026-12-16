"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError, fieldErrors } from "@/lib/api/envelope";
import { formObject } from "@/lib/format";
import { nestPatient, patientSchema, zodErrors } from "@/lib/schemas";
import { GENDERS, type Patient, type PatientDemographics, type PatientDetail } from "@/lib/types";
import { ReasonDialog } from "../reason-dialog";
import { useToast } from "../toast";
import { Button, Card, CardHeader, EnumOptions, Input, Select } from "../ui";

type Editable = PatientDemographics | PatientDetail;

/** Register (POST /patients) or edit demographics (PATCH /patients/{id}). */
export function PatientForm({ existing, onDone }: { existing?: Editable; onDone: (p: Patient) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [duplicate, setDuplicate] = useState<{ body: Record<string, unknown>; candidates: string[] } | null>(null);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      existing ? api<Patient>(`/patients/${existing.id}`, { method: "PATCH", body }) : api<Patient>("/patients", { body }),
    onSuccess: (p) => {
      toast.success(existing ? "Patient details updated." : `Patient registered as ${p.patient_number}.`);
      qc.invalidateQueries({ queryKey: ["patients"] });
      qc.invalidateQueries({ queryKey: ["patient", p.id] });
      setDuplicate(null);
      onDone(p);
    },
    onError: (err, body) => {
      if (err instanceof ApiError && err.code === "POSSIBLE_DUPLICATE_PATIENT") {
        const candidates = ((err.details as { candidates?: string[] } | null)?.candidates ?? []) as string[];
        setDuplicate({ body, candidates });
        return;
      }
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(err);
    },
  });

  function submit(form: FormData) {
    setErrors({});
    const parsed = patientSchema.safeParse(formObject(form));
    if (!parsed.success) return setErrors(zodErrors(parsed.error));
    let body = nestPatient(parsed.data);
    if (existing) body = diff(existing, body);
    if (existing && Object.keys(body).length === 0) {
      toast.success("No changes to save.");
      return onDone(existing);
    }
    save.mutate(body);
  }

  const e = (k: string) => errors[k];
  const v = existing;
  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        submit(new FormData(ev.currentTarget));
      }}
      className="space-y-6"
    >
      <Card>
        <CardHeader title="Identity" subtitle="Required fields are marked *" />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
          <Input label="First name" name="first_name" required defaultValue={v?.first_name} error={e("first_name")} autoComplete="off" />
          <Input label="Middle name" name="middle_name" defaultValue={v?.middle_name ?? ""} error={e("middle_name")} autoComplete="off" />
          <Input label="Last name" name="last_name" required defaultValue={v?.last_name} error={e("last_name")} autoComplete="off" />
          <Input label="Date of birth" name="date_of_birth" type="date" required defaultValue={v?.date_of_birth} error={e("date_of_birth")} />
          <Select label="Gender" name="gender" required defaultValue={v?.gender ?? ""} error={e("gender")}>
            <EnumOptions values={GENDERS} placeholder="Choose…" />
          </Select>
          <Input label="National ID" name="national_id" defaultValue={v?.national_id ?? ""} error={e("national_id")} autoComplete="off" />
        </div>
      </Card>
      <Card>
        <CardHeader title="Contact" />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
          <Input label="Phone" name="phone" type="tel" defaultValue={v?.phone ?? ""} error={e("phone")} placeholder="+1 555 0100" />
          <Input label="Email" name="email" type="email" defaultValue={v?.email ?? ""} error={e("email")} />
          <Input label="Insurance number" name="insurance_number" defaultValue={v?.insurance_number ?? ""} error={e("insurance_number")} />
          <Input label="Address line 1" name="address.line1" defaultValue={v?.address?.line1 ?? ""} error={e("address.line1")} className="" />
          <Input label="Address line 2" name="address.line2" defaultValue={v?.address?.line2 ?? ""} error={e("address.line2")} />
          <Input label="City" name="address.city" defaultValue={v?.address?.city ?? ""} error={e("address.city")} />
          <Input label="Region" name="address.region" defaultValue={v?.address?.region ?? ""} error={e("address.region")} />
          <Input label="Postal code" name="address.postal_code" defaultValue={v?.address?.postal_code ?? ""} error={e("address.postal_code")} />
          <Input label="Country" name="address.country" defaultValue={v?.address?.country ?? ""} error={e("address.country")} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Next of kin" />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
          <Input label="Name" name="next_of_kin.name" defaultValue={v?.next_of_kin?.name ?? ""} error={e("next_of_kin.name")} />
          <Input label="Relationship" name="next_of_kin.relationship" defaultValue={v?.next_of_kin?.relationship ?? ""} error={e("next_of_kin.relationship")} />
          <Input label="Phone" name="next_of_kin.phone" type="tel" defaultValue={v?.next_of_kin?.phone ?? ""} error={e("next_of_kin.phone")} />
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => history.back()}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {existing ? "Save changes" : "Register patient"}
        </Button>
      </div>

      <ReasonDialog
        open={!!duplicate}
        onClose={() => setDuplicate(null)}
        title="Possible duplicate patient"
        description={`A patient with the same name, date of birth and gender already exists (${duplicate?.candidates.join(", ") || "existing record"}). Check the existing record first. To register anyway, give a reason; the override is audited.`}
        confirmLabel="Register anyway"
        loading={save.isPending}
        onConfirm={(reason) => duplicate && save.mutate({ ...duplicate.body, force_duplicate: true, duplicate_override_reason: reason })}
      />
    </form>
  );
}

/** Only send changed fields on PATCH. */
function diff(existing: Editable, next: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    const before = (existing as Record<string, unknown>)[k];
    if (JSON.stringify(normalize(before)) !== JSON.stringify(normalize(v))) out[k] = v;
  }
  return out;
}

function normalize(v: unknown): unknown {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([, x]) => x !== null && x !== undefined && x !== "")
        .sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  return v ?? null;
}
