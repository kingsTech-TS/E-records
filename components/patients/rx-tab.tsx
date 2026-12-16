"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pill, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { fmtDateTime } from "@/lib/format";
import { useCan, useStaff } from "@/lib/hooks";
import type { Prescription, PrescriptionItem } from "@/lib/types";
import { ReasonDialog } from "../reason-dialog";
import { useToast } from "../toast";
import { Button, Card, Dialog, EmptyState, ErrorState, Input, Select, Skeleton, StatusPill, Textarea } from "../ui";

export function PrescriptionsTab({ patientId }: { patientId: string }) {
  const can = useCan();
  const staff = useStaff();
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const rx = useQuery({
    queryKey: ["prescriptions", patientId, status],
    queryFn: () => api<Prescription[]>("/prescriptions", { query: { patient_id: patientId, status, page_size: 50 } }),
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-full sm:w-44">
          <option value="">All prescriptions</option>
          <option value="active">Active</option>
          <option value="discontinued">Discontinued</option>
          <option value="completed">Completed</option>
        </Select>
        {can("prescriptions:create") && (
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> New prescription
          </Button>
        )}
      </div>
      {rx.error && <ErrorState error={rx.error} />}
      {rx.isLoading && <Skeleton className="h-32 rounded-[var(--radius-card)]" />}
      {rx.data?.length === 0 && (
        <Card>
          <EmptyState title="No prescriptions" icon={<Pill className="size-5" />} />
        </Card>
      )}
      {rx.data?.map((p) => <RxCard key={p.id} rx={p} prescriber={staff.name(p.prescriber_id)} patientId={patientId} />)}
      <NewRxDialog patientId={patientId} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function RxCard({ rx, prescriber, patientId }: { rx: Prescription; prescriber?: string; patientId: string }) {
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const [stopOpen, setStopOpen] = useState(false);
  const stop = useMutation({
    mutationFn: (reason: string) => api(`/prescriptions/${rx.id}/discontinue`, { body: { reason } }),
    onSuccess: () => {
      toast.success("Prescription discontinued.");
      setStopOpen(false);
      qc.invalidateQueries({ queryKey: ["prescriptions", patientId] });
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <StatusPill status={rx.status} />
            <span className="text-xs text-ink-muted">
              {fmtDateTime(rx.prescribed_at)} · {prescriber ? `Dr. ${prescriber.replace(/^Dr\.?\s*/i, "")}` : "Prescriber"}
            </span>
          </div>
          {rx.notes && <p className="mt-2 text-sm text-ink-muted">{rx.notes}</p>}
        </div>
        {rx.status === "active" && can("prescriptions:discontinue") && (
          <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setStopOpen(true)}>
            Discontinue
          </Button>
        )}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {rx.items.map((it, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-mist/60 p-3">
            <span className="mt-0.5 rounded-lg bg-surface p-1.5 text-teal shadow-sm">
              <Pill className="size-4" />
            </span>
            <div className="min-w-0 text-sm leading-snug">
              <p className="font-semibold">{it.medication_name}</p>
              <p className="text-ink-muted">
                {it.dosage} · {it.frequency} · {it.duration}
                {it.route ? ` · ${it.route}` : ""}
              </p>
              {it.instructions && <p className="mt-0.5 text-xs text-ink-muted">{it.instructions}</p>}
            </div>
          </li>
        ))}
      </ul>
      {rx.discontinued_reason && <p className="mt-3 text-xs text-ink-muted">Discontinued: {rx.discontinued_reason}</p>}
      <ReasonDialog
        open={stopOpen}
        onClose={() => setStopOpen(false)}
        title="Discontinue prescription"
        confirmLabel="Discontinue"
        danger
        loading={stop.isPending}
        onConfirm={(reason) => stop.mutate(reason)}
      />
    </Card>
  );
}

const EMPTY_ITEM: PrescriptionItem = { medication_name: "", dosage: "", frequency: "", duration: "", route: "", instructions: "" };

function NewRxDialog({ patientId, open, onClose }: { patientId: string; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [items, setItems] = useState<PrescriptionItem[]>([{ ...EMPTY_ITEM }]);
  const [notes, setNotes] = useState("");
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api("/prescriptions", { body }),
    onSuccess: () => {
      toast.success("Prescription created.");
      qc.invalidateQueries({ queryKey: ["prescriptions", patientId] });
      close();
    },
    onError: (e) => toast.error(e),
  });
  function close() {
    setItems([{ ...EMPTY_ITEM }]);
    setNotes("");
    onClose();
  }
  const set = (i: number, patch: Partial<PrescriptionItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <Dialog
      open={open}
      onClose={close}
      wide
      title="New prescription"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="rx-form" loading={create.isPending}>
            Prescribe
          </Button>
        </>
      }
    >
      <form
        id="rx-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = items.map((it) => {
            const o: Record<string, string> = {};
            for (const [k, v] of Object.entries(it)) if (typeof v === "string" && v.trim()) o[k] = v.trim();
            return o;
          });
          const body: Record<string, unknown> = { patient_id: patientId, items: clean };
          if (notes.trim()) body.notes = notes.trim();
          create.mutate(body);
        }}
      >
        {items.map((it, i) => (
          <div key={i} className="space-y-3 rounded-2xl bg-mist/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-muted uppercase">Medication {i + 1}</p>
              {items.length > 1 && (
                <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} className="text-ink-faint hover:text-danger" aria-label="Remove medication">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Medication" required maxLength={200} value={it.medication_name} onChange={(e) => set(i, { medication_name: e.target.value })} className="bg-surface" />
              <Input label="Dosage" required maxLength={100} placeholder="500 mg" value={it.dosage} onChange={(e) => set(i, { dosage: e.target.value })} className="bg-surface" />
              <Input label="Frequency" required maxLength={100} placeholder="Twice daily" value={it.frequency} onChange={(e) => set(i, { frequency: e.target.value })} className="bg-surface" />
              <Input label="Duration" required maxLength={100} placeholder="7 days" value={it.duration} onChange={(e) => set(i, { duration: e.target.value })} className="bg-surface" />
              <Input label="Route" maxLength={50} placeholder="Oral" value={it.route ?? ""} onChange={(e) => set(i, { route: e.target.value })} className="bg-surface" />
              <Input label="Instructions" maxLength={1000} placeholder="After meals" value={it.instructions ?? ""} onChange={(e) => set(i, { instructions: e.target.value })} className="bg-surface" />
            </div>
          </div>
        ))}
        {items.length < 20 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setItems([...items, { ...EMPTY_ITEM }])}>
            <Plus className="size-3.5" /> Add medication
          </Button>
        )}
        <Textarea label="Notes" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>
    </Dialog>
  );
}
