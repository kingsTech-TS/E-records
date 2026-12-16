"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, History, Plus, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { fieldErrors } from "@/lib/api/envelope";
import { fmtDateTime, patientName } from "@/lib/format";
import { useCan, useMe } from "@/lib/hooks";
import { LAB_PRIORITIES, RESULT_FLAGS, type LabOrder, type LabResult, type LabResultValue, type Patient } from "@/lib/types";
import { AttachmentList } from "./uploads";
import { PatientPicker } from "./patient-picker";
import { ReasonDialog } from "./reason-dialog";
import { useToast } from "./toast";
import { Badge, Button, Card, cx, DefList, Dialog, EnumOptions, ErrorState, Input, Select, Spinner, StatusPill, Table, Td, Textarea, Th } from "./ui";

function useInvalidateLab() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["lab-orders"] });
    qc.invalidateQueries({ queryKey: ["lab-results"] });
    qc.invalidateQueries({ queryKey: ["patient-history"] });
  };
}

// ------------------------------------------------------------------ New order (doctor)

export function NewLabOrderDialog({ open, onClose, defaultPatient }: { open: boolean; onClose: () => void; defaultPatient?: Patient | null }) {
  const toast = useToast();
  const invalidate = useInvalidateLab();
  const [patient, setPatient] = useState<Patient | null>(defaultPatient ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<LabOrder>("/lab-orders", { body }),
    onSuccess: () => {
      toast.success("Lab order created.");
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
    setErrors({});
    setPatient(defaultPatient ?? null);
    onClose();
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title="New lab order"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="new-lab-order" loading={create.isPending}>
            Create order
          </Button>
        </>
      }
    >
      <form
        id="new-lab-order"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!patient) return setErrors({ patient_id: "Choose a patient." });
          const f = new FormData(e.currentTarget);
          const body: Record<string, unknown> = {
            patient_id: patient.id,
            test_code: String(f.get("test_code")).trim(),
            test_name: String(f.get("test_name")).trim(),
            priority: f.get("priority"),
          };
          const specimen = String(f.get("specimen_type") ?? "").trim();
          const notes = String(f.get("clinical_notes") ?? "").trim();
          if (specimen) body.specimen_type = specimen;
          if (notes) body.clinical_notes = notes;
          create.mutate(body);
        }}
      >
        <PatientPicker value={patient} onChange={setPatient} required error={errors.patient_id} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
          <Input label="Test code" name="test_code" required maxLength={30} pattern="[A-Za-z0-9._\-]+" placeholder="CBC" error={errors.test_code} />
          <Input label="Test name" name="test_name" required maxLength={200} placeholder="Complete blood count" error={errors.test_name} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Priority" name="priority" defaultValue="routine">
            <EnumOptions values={LAB_PRIORITIES} />
          </Select>
          <Input label="Specimen" name="specimen_type" maxLength={50} placeholder="blood, urine…" error={errors.specimen_type} />
        </div>
        <Textarea label="Clinical notes" name="clinical_notes" maxLength={1000} error={errors.clinical_notes} />
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Result values editor (submit + correct)

const EMPTY_VALUE: LabResultValue = { analyte: "", value: "", unit: "", reference_range: "", flag: null };

function ValuesEditor({ values, onChange }: { values: LabResultValue[]; onChange: (v: LabResultValue[]) => void }) {
  const set = (i: number, patch: Partial<LabResultValue>) => onChange(values.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1.4fr_1fr_0.8fr_1fr_1fr_32px] gap-2 px-1 text-[11px] font-medium text-ink-muted sm:grid">
        <span>Analyte *</span>
        <span>Value *</span>
        <span>Unit</span>
        <span>Reference</span>
        <span>Flag</span>
        <span />
      </div>
      {values.map((v, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 rounded-xl bg-mist/50 p-2 sm:grid-cols-[1.4fr_1fr_0.8fr_1fr_1fr_32px] sm:bg-transparent sm:p-0">
          <Input aria-label="Analyte" required maxLength={200} value={v.analyte} onChange={(e) => set(i, { analyte: e.target.value })} placeholder="Haemoglobin" />
          <Input aria-label="Value" required maxLength={100} value={v.value} onChange={(e) => set(i, { value: e.target.value })} placeholder="13.5" />
          <Input aria-label="Unit" maxLength={30} value={v.unit ?? ""} onChange={(e) => set(i, { unit: e.target.value })} placeholder="g/dL" />
          <Input aria-label="Reference range" maxLength={60} value={v.reference_range ?? ""} onChange={(e) => set(i, { reference_range: e.target.value })} placeholder="12–16" />
          <Select aria-label="Flag" value={v.flag ?? ""} onChange={(e) => set(i, { flag: (e.target.value || null) as LabResultValue["flag"] })}>
            <EnumOptions values={RESULT_FLAGS} placeholder="—" />
          </Select>
          <button
            type="button"
            disabled={values.length === 1}
            onClick={() => onChange(values.filter((_, j) => j !== i))}
            className="flex items-center justify-center rounded-lg text-ink-faint hover:text-danger disabled:opacity-30"
            aria-label="Remove value"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange([...values, { ...EMPTY_VALUE }])}>
        <Plus className="size-3.5" /> Add value
      </Button>
    </div>
  );
}

function cleanValues(values: LabResultValue[]) {
  return values.map((v) => {
    const out: Record<string, unknown> = { analyte: v.analyte.trim(), value: v.value.trim() };
    if (v.unit?.trim()) out.unit = v.unit.trim();
    if (v.reference_range?.trim()) out.reference_range = v.reference_range.trim();
    if (v.flag) out.flag = v.flag;
    return out;
  });
}

export function SubmitResultDialog({ order, onClose, patient }: { order: LabOrder | null; onClose: () => void; patient?: Patient }) {
  const toast = useToast();
  const invalidate = useInvalidateLab();
  const [values, setValues] = useState<LabResultValue[]>([{ ...EMPTY_VALUE }]);
  const submit = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<LabResult>("/lab-results", { body }),
    onSuccess: () => {
      toast.success("Result submitted. The order is now completed.");
      invalidate();
      close();
    },
    onError: (e) => toast.error(e),
  });
  function close() {
    setValues([{ ...EMPTY_VALUE }]);
    onClose();
  }
  return (
    <Dialog
      open={!!order}
      onClose={close}
      wide
      title={order ? `Submit result · ${order.test_name}` : "Submit result"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="submit-result" loading={submit.isPending}>
            Submit result
          </Button>
        </>
      }
    >
      {order && (
        <form
          id="submit-result"
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body: Record<string, unknown> = { lab_order_id: order.id, values: cleanValues(values) };
            const interp = String(f.get("interpretation") ?? "").trim();
            const comments = String(f.get("comments") ?? "").trim();
            if (interp) body.interpretation = interp;
            if (comments) body.comments = comments;
            submit.mutate(body);
          }}
        >
          <DefList
            items={[
              ["Patient", patient ? patientName(patient) : "—"],
              ["Test", `${order.test_code} · ${order.test_name}`],
              ["Priority", <StatusPill key="p" status={order.priority} />],
              ["Specimen", order.specimen_type],
            ]}
          />
          <ValuesEditor values={values} onChange={setValues} />
          <Textarea label="Interpretation" name="interpretation" maxLength={5000} />
          <Textarea label="Comments" name="comments" maxLength={1000} />
        </form>
      )}
    </Dialog>
  );
}

// ------------------------------------------------------------------ Result viewer (+ history, correction, attachments)

export function ResultValuesTable({ values }: { values: LabResultValue[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Analyte</Th>
          <Th>Value</Th>
          <Th>Reference</Th>
          <Th>Flag</Th>
        </tr>
      </thead>
      <tbody>
        {values.map((v, i) => (
          <tr key={i} className={cx(v.flag === "critical" && "bg-danger-100/50")}>
            <Td className="font-medium">{v.analyte}</Td>
            <Td label="Value">
              <span className={cx("font-semibold", v.flag === "critical" && "text-danger")}>{v.value}</span> <span className="text-ink-muted">{v.unit}</span>
            </Td>
            <Td label="Reference" className="text-ink-muted">{v.reference_range ?? "—"}</Td>
            <Td label="Flag">{v.flag ? <StatusPill status={v.flag} /> : <span className="text-ink-faint">—</span>}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function ResultDialog({ resultId, onClose, title }: { resultId: string | null; onClose: () => void; title?: string }) {
  const can = useCan();
  const toast = useToast();
  const invalidate = useInvalidateLab();
  const [showHistory, setShowHistory] = useState(false);
  const [correcting, setCorrecting] = useState<LabResultValue[] | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const result = useQuery({
    queryKey: ["lab-results", resultId],
    queryFn: () => api<LabResult>(`/lab-results/${resultId}`),
    enabled: !!resultId,
  });
  const history = useQuery({
    queryKey: ["lab-results", resultId, "history"],
    queryFn: () => api<LabResult[]>(`/lab-results/${resultId}/history`),
    enabled: !!resultId && showHistory,
  });
  const correct = useMutation({
    mutationFn: (reason: string) =>
      api<LabResult>(`/lab-results/${resultId}/correct`, { body: { values: cleanValues(correcting ?? []), correction_reason: reason } }),
    onSuccess: () => {
      toast.success("Correction saved as a new version.");
      setCorrecting(null);
      setReasonOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const r = result.data;
  const close = () => {
    setShowHistory(false);
    setCorrecting(null);
    onClose();
  };
  return (
    <>
      <Dialog open={!!resultId} onClose={close} wide title={title ?? "Lab result"}>
        {result.isLoading && <Spinner />}
        {result.error && <ErrorState error={result.error} compact />}
        {r && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <Badge tone="tealSoft">Version {r.version}</Badge>
              <span>Reported {fmtDateTime(r.reported_at)}</span>
              {r.amendment_reason && <span>· Corrected: {r.amendment_reason}</span>}
            </div>
            {correcting ? (
              <ValuesEditor values={correcting} onChange={setCorrecting} />
            ) : (
              <div className="overflow-hidden rounded-xl ring-1 ring-line">
                <ResultValuesTable values={r.values} />
              </div>
            )}
            <DefList items={[["Interpretation", r.interpretation], ["Comments", r.comments]]} />
            {can("uploads:read") && <AttachmentList patientId={r.patient_id} ownerId={r.id} labResultId={r.record_group_id} />}
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {correcting ? (
                <>
                  <Button variant="primary" onClick={() => setReasonOpen(true)}>
                    Save correction
                  </Button>
                  <Button variant="ghost" onClick={() => setCorrecting(null)}>
                    Discard
                  </Button>
                </>
              ) : (
                <>
                  {can("lab_results:correct") && (
                    <Button variant="secondary" onClick={() => setCorrecting(r.values.map((v) => ({ ...v })))}>
                      Correct values
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => setShowHistory((s) => !s)}>
                    <History className="size-4" /> {showHistory ? "Hide history" : "Version history"}
                  </Button>
                </>
              )}
            </div>
            {showHistory && (
              <div className="space-y-3">
                {history.isLoading && <Spinner />}
                {history.data?.map((h) => (
                  <Card key={h.id} className="p-4 ring-1 ring-line">
                    <div className="mb-2 flex items-center gap-2 text-xs text-ink-muted">
                      <Badge tone={h.is_current ? "teal" : "muted"}>v{h.version}</Badge>
                      {fmtDateTime(h.created_at)}
                      {h.amendment_reason && <span>· {h.amendment_reason}</span>}
                    </div>
                    <ResultValuesTable values={h.values} />
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </Dialog>
      <ReasonDialog
        open={reasonOpen}
        onClose={() => setReasonOpen(false)}
        title="Reason for correction"
        description="The original result is kept unchanged; the correction becomes a new version."
        confirmLabel="Save correction"
        loading={correct.isPending}
        onConfirm={(reason) => correct.mutate(reason)}
      />
    </>
  );
}

// ------------------------------------------------------------------ Order card + actions

export function LabOrderCard({
  order,
  patient,
  requesterName,
  assigneeName,
  onSubmitResult,
  onViewResult,
}: {
  order: LabOrder;
  patient?: Patient;
  requesterName?: string;
  assigneeName?: string;
  onSubmitResult: (o: LabOrder) => void;
  onViewResult: (o: LabOrder) => void;
}) {
  const can = useCan();
  const { data: me } = useMe();
  const toast = useToast();
  const invalidate = useInvalidateLab();
  const [cancelOpen, setCancelOpen] = useState(false);
  const claim = useMutation({
    mutationFn: () => api<LabOrder>(`/lab-orders/${order.id}/claim`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Order claimed. It's now in progress.");
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => api<LabOrder>(`/lab-orders/${order.id}/cancel`, { body: { reason } }),
    onSuccess: () => {
      toast.success("Order cancelled.");
      setCancelOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const open = order.status === "requested" || order.status === "in_progress";
  return (
    <Card role="article" aria-label={`${order.test_name} order${patient ? ` for ${patientName(patient)}` : ""}`} className={cx("p-4", order.priority === "stat" && open && "ring-2 ring-danger/40")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{order.test_name}</p>
          <p className="text-[11px] text-ink-muted">{order.test_code}</p>
        </div>
        <StatusPill status={order.priority} />
      </div>
      <div className="mt-3 space-y-1.5 text-xs text-ink-muted">
        <p className="flex items-center gap-2 truncate">
          <UserRound className="size-3.5 shrink-0 text-teal" />
          {patient ? patientName(patient) : "Patient"}
        </p>
        <p className="flex items-center gap-2 truncate">
          <FlaskConical className="size-3.5 shrink-0 text-teal" />
          {requesterName ? `Dr. ${requesterName.replace(/^Dr\.?\s*/i, "")}` : "Requested"} · {fmtDateTime(order.created_at)}
        </p>
        {order.status === "in_progress" && assigneeName && <p className="pl-5.5 text-[11px]">Processing: {assigneeName}</p>}
        {order.status === "cancelled" && order.cancelled_reason && <p className="pl-5.5 text-[11px]">Cancelled: {order.cancelled_reason}</p>}
      </div>
      {(open || order.status === "completed") && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {order.status === "requested" && can("lab_orders:process") && (
            <Button size="sm" variant="primary" loading={claim.isPending} onClick={() => claim.mutate()}>
              Claim
            </Button>
          )}
          {order.status === "in_progress" && can("lab_results:submit") && order.assigned_to === me?.id && (
            <Button size="sm" variant="primary" onClick={() => onSubmitResult(order)}>
              Submit result
            </Button>
          )}
          {order.status === "completed" && order.result_id && can("lab_results:read") && (
            <Button size="sm" variant="secondary" onClick={() => onViewResult(order)}>
              View result
            </Button>
          )}
          {open && can("lab_orders:cancel") && (
            <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setCancelOpen(true)}>
              Cancel
            </Button>
          )}
        </div>
      )}
      <ReasonDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel lab order"
        confirmLabel="Cancel order"
        danger
        loading={cancel.isPending}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Card>
  );
}

export const LAB_COLUMNS: Array<{ key: LabOrder["status"]; title: string; accent: string }> = [
  { key: "requested", title: "Requested", accent: "var(--color-teal-300)" },
  { key: "in_progress", title: "In progress", accent: "var(--color-amber)" },
  { key: "completed", title: "Completed", accent: "var(--color-teal)" },
  { key: "cancelled", title: "Cancelled", accent: "var(--color-ink-faint)" },
];

export function sortByPriority(a: LabOrder, b: LabOrder) {
  const rank = { stat: 0, urgent: 1, routine: 2 } as const;
  return rank[a.priority] - rank[b.priority] || +new Date(a.created_at) - +new Date(b.created_at);
}

