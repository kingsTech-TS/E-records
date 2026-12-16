"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartPulse, Plus } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { fieldErrors } from "@/lib/api/envelope";
import { fmtDateTime } from "@/lib/format";
import { useCan, useStaff } from "@/lib/hooks";
import type { VitalSigns } from "@/lib/types";
import { TrendChart } from "../charts";
import { useToast } from "../toast";
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, ErrorState, Input, Skeleton, Table, Td, Textarea, Th } from "../ui";

/** Field → [label, unit, min, max, step], matching the backend's validation ranges. */
const FIELDS: Array<[keyof VitalSigns, string, string, number, number, number]> = [
  ["temperature_c", "Temperature", "°C", 30, 45, 0.1],
  ["pulse_bpm", "Pulse", "bpm", 20, 250, 1],
  ["respiratory_rate", "Resp. rate", "/min", 4, 80, 1],
  ["bp_systolic", "BP systolic", "mmHg", 50, 300, 1],
  ["bp_diastolic", "BP diastolic", "mmHg", 20, 200, 1],
  ["spo2", "SpO₂", "%", 0, 100, 1],
  ["weight_kg", "Weight", "kg", 0.2, 500, 0.1],
  ["height_cm", "Height", "cm", 20, 300, 0.1],
  ["pain_score", "Pain", "0–10", 0, 10, 1],
];

export function useVitals(patientId: string, enabled = true) {
  return useQuery({
    queryKey: ["vitals", patientId],
    queryFn: () => api<VitalSigns[]>("/vital-signs", { query: { patient_id: patientId, page_size: 50 } }),
    enabled,
  });
}

export function VitalsTrend({ vitals }: { vitals: VitalSigns[] }) {
  const pts = (k: keyof VitalSigns) => vitals.map((v) => ({ t: +new Date(v.recorded_at), v: (v[k] as number | null) ?? null }));
  return (
    <TrendChart
      series={[
        { name: "Systolic (mmHg)", color: "var(--color-teal)", points: pts("bp_systolic") },
        { name: "Diastolic (mmHg)", color: "var(--color-teal-300)", points: pts("bp_diastolic") },
        { name: "Pulse (bpm)", color: "var(--color-amber)", points: pts("pulse_bpm") },
      ]}
    />
  );
}

export function VitalsTab({ patientId }: { patientId: string }) {
  const can = useCan();
  const staff = useStaff();
  const vitals = useVitals(patientId);
  const [open, setOpen] = useState(false);
  const [correcting, setCorrecting] = useState<VitalSigns | null>(null);
  const list = vitals.data ?? [];
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Trend"
          action={
            can("vitals:create") && (
              <Button variant="primary" onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Record vitals
              </Button>
            )
          }
        />
        <div className="px-5 pb-5">{vitals.isLoading ? <Skeleton className="h-36" /> : <VitalsTrend vitals={list} />}</div>
      </Card>
      <Card>
        <CardHeader title="Readings" />
        {vitals.error && <ErrorState error={vitals.error} />}
        {vitals.data && list.length === 0 && <EmptyState title="No vital signs recorded" icon={<HeartPulse className="size-5" />} />}
        {list.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Recorded</Th>
                <Th>BP</Th>
                <Th>Pulse</Th>
                <Th>Temp</Th>
                <Th>SpO₂</Th>
                <Th>Resp.</Th>
                <Th>BMI</Th>
                <Th>Pain</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.id}>
                  <Td>
                    <span className="block">{fmtDateTime(v.recorded_at)}</span>
                    <span className="text-[11px] text-ink-muted">
                      {staff.name(v.recorded_by) ?? "Staff"}
                      {v.version > 1 && <Badge tone="tealSoft" className="ml-1.5">Corrected</Badge>}
                    </span>
                  </Td>
                  <Td label="BP">{v.bp_systolic && v.bp_diastolic ? `${v.bp_systolic}/${v.bp_diastolic}` : "—"}</Td>
                  <Td label="Pulse">{v.pulse_bpm ?? "—"}</Td>
                  <Td label="Temp">{v.temperature_c != null ? `${v.temperature_c} °C` : "—"}</Td>
                  <Td label="SpO₂">{v.spo2 != null ? `${v.spo2}%` : "—"}</Td>
                  <Td label="Resp.">{v.respiratory_rate ?? "—"}</Td>
                  <Td label="BMI">{v.bmi ?? "—"}</Td>
                  <Td label="Pain">{v.pain_score ?? "—"}</Td>
                  <Td className="text-right">
                    {can("vitals:correct") && (
                      <Button size="sm" variant="ghost" onClick={() => setCorrecting(v)}>
                        Correct
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <VitalsDialog patientId={patientId} open={open} onClose={() => setOpen(false)} />
      <VitalsDialog patientId={patientId} open={!!correcting} existing={correcting} onClose={() => setCorrecting(null)} />
    </div>
  );
}

function VitalsDialog({ patientId, open, onClose, existing }: { patientId: string; open: boolean; onClose: () => void; existing?: VitalSigns | null }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      existing ? api(`/vital-signs/${existing.record_group_id}/correct`, { body }) : api("/vital-signs", { body }),
    onSuccess: () => {
      toast.success(existing ? "Correction saved as a new version." : "Vital signs recorded.");
      qc.invalidateQueries({ queryKey: ["vitals", patientId] });
      qc.invalidateQueries({ queryKey: ["patient-history", patientId] });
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
    onClose();
  }
  function submit(f: FormData) {
    const body: Record<string, unknown> = {};
    for (const [k] of FIELDS) {
      const raw = String(f.get(k) ?? "").trim();
      if (raw) body[k] = Number(raw);
    }
    const notes = String(f.get("notes") ?? "").trim();
    if (notes) body.notes = notes;
    if (!FIELDS.some(([k]) => body[k] !== undefined)) return setErrors({ "": "Enter at least one measurement." });
    if (typeof body.bp_systolic === "number" && typeof body.bp_diastolic === "number" && body.bp_systolic <= body.bp_diastolic) {
      return setErrors({ bp_diastolic: "Diastolic must be lower than systolic." });
    }
    if (existing) {
      const reason = String(f.get("correction_reason") ?? "").trim();
      if (reason.length < 5) return setErrors({ correction_reason: "Give a reason of at least 5 characters." });
      body.correction_reason = reason;
    } else body.patient_id = patientId;
    save.mutate(body);
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      wide
      title={existing ? "Correct vital signs" : "Record vital signs"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="vitals-form" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="vitals-form"
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {FIELDS.map(([k, label, unit, min, max, step]) => (
            <Input
              key={k}
              label={`${label} (${unit})`}
              name={k}
              type="number"
              inputMode="decimal"
              min={min}
              max={max}
              step={step}
              defaultValue={existing ? ((existing[k] as number | null) ?? "") : ""}
              error={errors[k]}
            />
          ))}
        </div>
        <Textarea label="Notes" name="notes" maxLength={1000} defaultValue={existing?.notes ?? ""} />
        {existing && <Textarea label="Correction reason" name="correction_reason" required maxLength={500} error={errors.correction_reason} />}
        {errors[""] && <p className="text-xs text-danger">{errors[""]}</p>}
      </form>
    </Dialog>
  );
}
