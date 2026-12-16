"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Plus, Stethoscope, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { fieldErrors } from "@/lib/api/envelope";
import { fmtDateTime, humanize } from "@/lib/format";
import { useCan, useMe, useStaff } from "@/lib/hooks";
import { DIAGNOSIS_TYPES, ENCOUNTER_TYPES, type ClinicalRecord, type Diagnosis } from "@/lib/types";
import { ReasonDialog } from "../reason-dialog";
import { useToast } from "../toast";
import { Badge, Button, Card, cx, DefList, Dialog, EmptyState, EnumOptions, ErrorState, Input, Select, Skeleton, StatusPill, Textarea } from "../ui";

function useInvalidate(patientId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["clinical", patientId] });
    qc.invalidateQueries({ queryKey: ["patient-history", patientId] });
  };
}

export function ClinicalTab({ patientId }: { patientId: string }) {
  const can = useCan();
  const staff = useStaff();
  const [creating, setCreating] = useState(false);
  const [amending, setAmending] = useState<ClinicalRecord | null>(null);
  const records = useQuery({
    queryKey: ["clinical", patientId],
    queryFn: () => api<ClinicalRecord[]>("/clinical-records", { query: { patient_id: patientId, page_size: 50 } }),
  });
  return (
    <div className="space-y-4">
      {can("clinical:create") && (
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New clinical record
          </Button>
        </div>
      )}
      {records.error && <ErrorState error={records.error} onRetry={() => records.refetch()} />}
      {records.isLoading && <Skeleton className="h-40 rounded-[var(--radius-card)]" />}
      {records.data?.length === 0 && (
        <Card>
          <EmptyState title="No clinical records yet" icon={<Stethoscope className="size-5" />} />
        </Card>
      )}
      {records.data?.map((r) => (
        <RecordCard key={r.id} record={r} authorName={staff.name(r.author_id)} onAmend={() => setAmending(r)} patientId={patientId} />
      ))}
      <RecordDialog patientId={patientId} open={creating} onClose={() => setCreating(false)} />
      <RecordDialog patientId={patientId} open={!!amending} existing={amending} onClose={() => setAmending(null)} />
    </div>
  );
}

function RecordCard({ record: r, authorName, onAmend, patientId }: { record: ClinicalRecord; authorName?: string; onAmend: () => void; patientId: string }) {
  const can = useCan();
  const { data: me } = useMe();
  const toast = useToast();
  const invalidate = useInvalidate(patientId);
  const [showHistory, setShowHistory] = useState(false);
  const [errorOpen, setErrorOpen] = useState(false);
  const history = useQuery({
    queryKey: ["clinical", patientId, r.record_group_id, "history"],
    queryFn: () => api<ClinicalRecord[]>(`/clinical-records/${r.record_group_id}/history`),
    enabled: showHistory,
  });
  const markError = useMutation({
    mutationFn: (reason: string) => api(`/clinical-records/${r.record_group_id}/entered-in-error`, { body: { reason } }),
    onSuccess: () => {
      toast.success("Record marked as entered in error.");
      setErrorOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const mine = me?.id === r.author_id;
  const inError = r.status === "entered_in_error";
  return (
    <Card className={cx("p-5", inError && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal">{humanize(r.encounter_type)}</Badge>
            {r.version > 1 && <Badge tone="tealSoft">Amended · v{r.version}</Badge>}
            {inError && <StatusPill status="entered_in_error" />}
          </div>
          <p className={cx("mt-2 text-base font-semibold", inError && "line-through")}>{r.chief_complaint}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {fmtDateTime(r.created_at)} · {authorName ? `Dr. ${authorName.replace(/^Dr\.?\s*/i, "")}` : "Clinician"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {can("clinical:amend") && mine && !inError && (
            <Button size="sm" variant="secondary" onClick={onAmend}>
              Amend
            </Button>
          )}
          {can("clinical:amend") && mine && !inError && (
            <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setErrorOpen(true)}>
              Entered in error
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setShowHistory((s) => !s)}>
            <History className="size-3.5" /> History
          </Button>
        </div>
      </div>
      {r.diagnoses.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {r.diagnoses.map((d, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3 py-1.5 text-xs">
              {d.code && <span className="font-mono font-semibold text-teal">{d.code}</span>}
              {d.description}
              <span className="text-ink-faint">· {d.type}</span>
            </span>
          ))}
        </div>
      )}
      <div className="mt-4">
        <DefList
          items={[
            ["Symptoms", r.symptoms.join(", ")],
            ["Observations", r.observations],
            ["Treatment plan", r.treatment_plan],
            ["Notes", r.notes],
            ...(r.amendment_reason ? ([["Amendment reason", r.amendment_reason]] as Array<[string, string]>) : []),
          ]}
        />
      </div>
      {showHistory && (
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <p className="text-xs font-semibold text-ink-muted uppercase">Version history</p>
          {history.isLoading && <Skeleton className="h-16" />}
          {history.data?.map((h) => (
            <div key={h.id} className="rounded-xl bg-mist/60 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <Badge tone={h.is_current ? "teal" : "muted"}>v{h.version}</Badge>
                {fmtDateTime(h.created_at)}
                {h.amendment_reason && <span>· {h.amendment_reason}</span>}
                <StatusPill status={h.status} />
              </div>
              <p className="mt-1.5">{h.chief_complaint}</p>
              {h.diagnoses.length > 0 && <p className="text-xs text-ink-muted">{h.diagnoses.map((d) => d.description).join("; ")}</p>}
            </div>
          ))}
        </div>
      )}
      <ReasonDialog
        open={errorOpen}
        onClose={() => setErrorOpen(false)}
        title="Mark as entered in error"
        description="The record stays in the history but is flagged as invalid."
        confirmLabel="Mark entered in error"
        danger
        loading={markError.isPending}
        onConfirm={(reason) => markError.mutate(reason)}
      />
    </Card>
  );
}

const EMPTY_DX: Diagnosis = { code: "", description: "", type: "primary" };

function RecordDialog({ patientId, open, onClose, existing }: { patientId: string; open: boolean; onClose: () => void; existing?: ClinicalRecord | null }) {
  const toast = useToast();
  const invalidate = useInvalidate(patientId);
  const [dx, setDx] = useState<Diagnosis[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seeded, setSeeded] = useState<string | null>(null);
  if (open && existing && seeded !== existing.id) {
    setSeeded(existing.id);
    setDx(existing.diagnoses.map((d) => ({ ...d, code: d.code ?? "" })));
  }
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      existing ? api(`/clinical-records/${existing.record_group_id}/amend`, { body }) : api("/clinical-records", { body }),
    onSuccess: () => {
      toast.success(existing ? "Record amended (new version created)." : "Clinical record saved.");
      invalidate();
      close();
    },
    onError: (e) => {
      const fe = fieldErrors(e);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(e);
    },
  });
  function close() {
    setDx([]);
    setErrors({});
    setSeeded(null);
    onClose();
  }
  function submit(f: FormData) {
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const body: Record<string, unknown> = {
      encounter_type: s("encounter_type"),
      chief_complaint: s("chief_complaint"),
      symptoms: s("symptoms")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      diagnoses: dx
        .filter((d) => d.description.trim())
        .map((d) => ({ description: d.description.trim(), type: d.type, ...(d.code?.trim() ? { code: d.code.trim() } : {}) })),
    };
    for (const k of ["observations", "treatment_plan", "notes"]) if (s(k)) body[k] = s(k);
    if (existing) {
      if (s("amendment_reason").length < 5) return setErrors({ amendment_reason: "Give a reason of at least 5 characters." });
      body.amendment_reason = s("amendment_reason");
    } else body.patient_id = patientId;
    save.mutate(body);
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      wide
      title={existing ? "Amend clinical record" : "New clinical record"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="clinical-form" loading={save.isPending}>
            {existing ? "Save amendment" : "Save record"}
          </Button>
        </>
      }
    >
      <form
        id="clinical-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <Select label="Encounter" name="encounter_type" defaultValue={existing?.encounter_type ?? "outpatient"}>
            <EnumOptions values={ENCOUNTER_TYPES} />
          </Select>
          <Input label="Chief complaint" name="chief_complaint" required maxLength={1000} defaultValue={existing?.chief_complaint} error={errors.chief_complaint} />
        </div>
        <Input label="Symptoms" name="symptoms" hint="Separate with commas" defaultValue={existing?.symptoms.join(", ")} error={errors.symptoms} />
        <Textarea label="Observations" name="observations" maxLength={5000} defaultValue={existing?.observations ?? ""} />
        <div>
          <p className="mb-2 text-xs font-medium text-ink-muted">Diagnoses</p>
          <div className="space-y-2">
            {dx.map((d, i) => (
              <div key={i} className="grid grid-cols-[110px_1fr_140px_32px] gap-2">
                <Input aria-label="ICD code" placeholder="ICD-10" maxLength={20} value={d.code ?? ""} onChange={(e) => setDx(dx.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} />
                <Input aria-label="Description" placeholder="Description" maxLength={1000} value={d.description} onChange={(e) => setDx(dx.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <Select aria-label="Type" value={d.type} onChange={(e) => setDx(dx.map((x, j) => (j === i ? { ...x, type: e.target.value as Diagnosis["type"] } : x)))}>
                  <EnumOptions values={DIAGNOSIS_TYPES} />
                </Select>
                <button type="button" onClick={() => setDx(dx.filter((_, j) => j !== i))} className="text-ink-faint hover:text-danger" aria-label="Remove diagnosis">
                  <Trash2 className="mx-auto size-4" />
                </button>
              </div>
            ))}
            {errors.diagnoses && <p className="text-xs text-danger">{errors.diagnoses}</p>}
            <Button type="button" size="sm" variant="ghost" onClick={() => setDx([...dx, { ...EMPTY_DX, type: dx.length ? "secondary" : "primary" }])}>
              <Plus className="size-3.5" /> Add diagnosis
            </Button>
          </div>
        </div>
        <Textarea label="Treatment plan" name="treatment_plan" maxLength={5000} defaultValue={existing?.treatment_plan ?? ""} />
        <Textarea label="Notes" name="notes" maxLength={5000} defaultValue={existing?.notes ?? ""} />
        {existing && <Textarea label="Amendment reason" name="amendment_reason" required maxLength={500} error={errors.amendment_reason} hint="Required. Version 1 stays unchanged." />}
      </form>
    </Dialog>
  );
}
