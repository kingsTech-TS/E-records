"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CalendarClock, ChevronLeft, FlaskConical, Pencil, Plus, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/envelope";
import { age, fmtDate, fmtDateTime, fmtTime, humanize, patientName } from "@/lib/format";
import { useCan, useStaff } from "@/lib/hooks";
import type { Appointment, LabOrder, Patient, PatientDetail, PatientHistory } from "@/lib/types";
import { AppointmentDialog, BookAppointmentDialog } from "../appointments";
import { NewLabOrderDialog, ResultDialog } from "../lab";
import { ReasonDialog } from "../reason-dialog";
import { useToast } from "../toast";
import { AttachmentList, PhotoUploadButton } from "../uploads";
import { Avatar, Badge, Button, Card, CardHeader, DefList, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatusPill, Table, Tabs, Td, Th } from "../ui";
import { ClinicalTab } from "./clinical-tab";
import { PatientForm } from "./patient-form";
import { PrescriptionsTab } from "./rx-tab";
import { useVitals, VitalsTab, VitalsTrend } from "./vitals-tab";

type TabId = "overview" | "clinical" | "vitals" | "rx" | "lab" | "appointments" | "files" | "history";

export function PatientDetailView() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabId>("overview");
  const [editing, setEditing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);

  const patient = useQuery({ queryKey: ["patient", id], queryFn: () => api<Patient>(`/patients/${id}`) });
  const archive = useMutation({
    mutationFn: (reason: string) => api<Patient>(`/patients/${id}/archive`, { body: { reason } }),
    onSuccess: () => {
      toast.success("Patient archived.");
      setArchiveOpen(false);
      qc.invalidateQueries({ queryKey: ["patient", id] });
      qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: (e) => toast.error(e),
  });

  if (patient.isLoading) return <Skeleton className="h-64 rounded-[var(--radius-card)]" />;
  if (patient.error || !patient.data) {
    const notFound = patient.error instanceof ApiError && patient.error.status === 404;
    return (
      <Card>
        {notFound ? (
          <EmptyState title="Patient not found" hint="The record doesn't exist or is outside your facility." action={<Link href="/patients" className="text-sm text-teal underline">Back to patients</Link>} />
        ) : (
          <ErrorState error={patient.error} onRetry={() => patient.refetch()} />
        )}
      </Card>
    );
  }
  const p = patient.data;
  const active = p.status === "active";

  if (editing && p.view !== "summary") {
    return (
      <div>
        <PageHeader title={`Edit ${patientName(p)}`} crumbs={[p.patient_number]} />
        <PatientForm existing={p} onDone={() => setEditing(false)} />
      </div>
    );
  }

  const tabs: Array<{ id: TabId; label: string; show: boolean }> = [
    { id: "overview", label: "Overview", show: true },
    { id: "clinical", label: "Clinical", show: can("clinical:read") },
    { id: "vitals", label: "Vitals", show: can("vitals:read") },
    { id: "rx", label: "Prescriptions", show: can("prescriptions:read") },
    { id: "lab", label: "Lab", show: can("lab_orders:read") },
    { id: "appointments", label: "Appointments", show: can("appointments:read") },
    { id: "files", label: "Files", show: can("uploads:read") && p.view !== "summary" },
    { id: "history", label: "History", show: can("patients:read_history") },
  ];

  return (
    <div className="space-y-6">
      <Link href="/patients" className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-teal">
        <ChevronLeft className="size-3.5" /> Patients
      </Link>
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4 sm:gap-5">
          <Avatar name={patientName(p)} size="lg" />
          <div className="min-w-0 flex-1 basis-48">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{patientName(p)}</h1>
              <StatusPill status={p.status} />
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              <span className="font-mono">{p.patient_number}</span> · {humanize(p.gender)} · {age(p.date_of_birth)} years · DOB {fmtDate(p.date_of_birth)}
            </p>
            {p.view !== "summary" && p.archived_reason && <p className="mt-1 text-xs text-ink-muted">Archived: {p.archived_reason}</p>}
          </div>
          {/* Phones: actions get their own full-width row instead of squeezing the name. */}
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {active && can("appointments:manage") && (
              <Button variant="primary" onClick={() => setBookOpen(true)}>
                <CalendarClock className="size-4" /> Book
              </Button>
            )}
            {active && can("lab_orders:create") && (
              <Button variant="primary" onClick={() => setOrderOpen(true)}>
                <FlaskConical className="size-4" /> Lab order
              </Button>
            )}
            {active && <PhotoUploadButton patientId={p.id} />}
            {active && can("patients:update_demographics") && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" /> Edit
              </Button>
            )}
            {active && can("patients:archive") && (
              <Button variant="danger" onClick={() => setArchiveOpen(true)}>
                <Archive className="size-4" /> Archive
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Tabs tabs={tabs.filter((t) => t.show)} value={tab} onChange={setTab} />

      {tab === "overview" && <Overview patient={p} />}
      {tab === "clinical" && <ClinicalTab patientId={p.id} />}
      {tab === "vitals" && <VitalsTab patientId={p.id} />}
      {tab === "rx" && <PrescriptionsTab patientId={p.id} />}
      {tab === "lab" && <LabTab patient={p} />}
      {tab === "appointments" && <AppointmentsTab patient={p} />}
      {tab === "files" && (
        <Card className="p-5">
          <AttachmentList patientId={p.id} />
        </Card>
      )}
      {tab === "history" && <HistoryTab patientId={p.id} />}

      <ReasonDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive patient"
        description="Archived records become read-only and are hidden from default searches."
        confirmLabel="Archive"
        danger
        loading={archive.isPending}
        onConfirm={(reason) => archive.mutate(reason)}
      />
      <BookAppointmentDialog open={bookOpen} onClose={() => setBookOpen(false)} defaultPatient={p} />
      <NewLabOrderDialog open={orderOpen} onClose={() => setOrderOpen(false)} defaultPatient={p} />
    </div>
  );
}

// ------------------------------------------------------------------ Overview

function Overview({ patient: p }: { patient: Patient }) {
  const can = useCan();
  const vitals = useVitals(p.id, can("vitals:read"));
  const latest = vitals.data?.[0];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        {p.view !== "summary" ? (
          <Card>
            <CardHeader title="Demographics" />
            <div className="px-5 pb-5">
              <DefList
                items={[
                  ["National ID", p.national_id],
                  ["Phone", p.phone],
                  ["Email", p.email],
                  ["Insurance", p.insurance_number],
                  [
                    "Address",
                    p.address
                      ? [p.address.line1, p.address.line2, p.address.city, p.address.region, p.address.postal_code, p.address.country].filter(Boolean).join(", ")
                      : null,
                  ],
                  ["Next of kin", p.next_of_kin ? `${p.next_of_kin.name} (${p.next_of_kin.relationship}) · ${p.next_of_kin.phone}` : null],
                  ["Registered", fmtDateTime(p.created_at)],
                  ["Last updated", fmtDateTime(p.updated_at)],
                ]}
              />
            </div>
          </Card>
        ) : (
          <Card className="p-5 text-sm text-ink-muted">Your role sees identification details only.</Card>
        )}
        {can("vitals:read") && (
          <Card>
            <CardHeader title="Vital signs trend" subtitle={latest ? `Latest ${fmtDateTime(latest.recorded_at)}` : undefined} />
            <div className="px-5 pb-5">{vitals.isLoading ? <Skeleton className="h-36" /> : <VitalsTrend vitals={vitals.data ?? []} />}</div>
          </Card>
        )}
      </div>
      <div className="space-y-6">
        {latest && (
          <Card>
            <CardHeader title="Latest vitals" />
            <div className="grid grid-cols-2 gap-3 px-5 pb-5">
              {[
                ["BP", latest.bp_systolic && latest.bp_diastolic ? `${latest.bp_systolic}/${latest.bp_diastolic}` : null, "mmHg"],
                ["Pulse", latest.pulse_bpm, "bpm"],
                ["Temp", latest.temperature_c, "°C"],
                ["SpO₂", latest.spo2, "%"],
              ].map(([k, v, u]) => (
                <div key={k as string} className="rounded-2xl bg-mist/60 p-3">
                  <p className="text-[11px] text-ink-muted">{k}</p>
                  <p className="text-lg font-bold text-teal">
                    {v ?? "—"} {v != null && <span className="text-xs font-normal text-ink-muted">{u}</span>}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}
        {p.view === "detail" && <CareTeam patient={p} />}
      </div>
    </div>
  );
}

function CareTeam({ patient: p }: { patient: PatientDetail }) {
  const can = useCan();
  const staff = useStaff();
  const toast = useToast();
  const qc = useQueryClient();
  const [adding, setAdding] = useState("");
  const onDone = (msg: string) => () => {
    toast.success(msg);
    setAdding("");
    qc.invalidateQueries({ queryKey: ["patient", p.id] });
  };
  const add = useMutation({
    mutationFn: (user_id: string) => api(`/patients/${p.id}/care-team`, { body: { user_id } }),
    onSuccess: onDone("Added to care team."),
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: (user_id: string) => api(`/patients/${p.id}/care-team/${user_id}`, { method: "DELETE" }),
    onSuccess: onDone("Removed from care team."),
    onError: (e) => toast.error(e),
  });
  const members = new Set(p.care_team.map((m) => m.user_id));
  const candidates = staff.list.filter((s) => (s.role === "doctor" || s.role === "nurse") && !members.has(s.id));
  const canAssign = can("patients:assign_care_team") && p.status === "active";
  return (
    <Card>
      <CardHeader title="Care team" />
      <ul className="space-y-2 px-5 pb-4">
        {p.care_team.length === 0 && <li className="text-sm text-ink-faint">No one assigned yet.</li>}
        {p.care_team.map((m) => (
          <li key={m.user_id} className="flex items-center gap-3">
            <Avatar name={staff.name(m.user_id)} size="sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium">{staff.name(m.user_id) ?? "Staff member"}</p>
              <p className="text-[11px] text-ink-muted">
                {humanize(m.role)} · since {fmtDate(m.assigned_at)}
              </p>
            </div>
            {canAssign && (
              <Button size="sm" variant="ghost" aria-label="Remove from care team" loading={remove.isPending && remove.variables === m.user_id} onClick={() => remove.mutate(m.user_id)}>
                <UserMinus className="size-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canAssign && (
        <div className="flex gap-2 border-t border-line px-5 py-4">
          <Select aria-label="Staff member to add" value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Add doctor or nurse…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name} ({humanize(c.role)})
              </option>
            ))}
          </Select>
          <Button variant="teal" disabled={!adding} loading={add.isPending} onClick={() => add.mutate(adding)} aria-label="Add to care team">
            <UserPlus className="size-4" />
          </Button>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Lab, appointments, history tabs

function LabTab({ patient }: { patient: Patient }) {
  const can = useCan();
  const staff = useStaff();
  const [viewing, setViewing] = useState<LabOrder | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const orders = useQuery({
    queryKey: ["lab-orders", "patient", patient.id],
    queryFn: () => api<LabOrder[]>("/lab-orders", { query: { patient_id: patient.id, page_size: 50 } }),
  });
  return (
    <Card>
      <CardHeader
        title="Lab orders"
        action={
          can("lab_orders:create") && patient.status === "active" ? (
            <Button variant="primary" size="sm" onClick={() => setOrderOpen(true)}>
              <Plus className="size-3.5" /> New order
            </Button>
          ) : undefined
        }
      />
      {orders.error && <ErrorState error={orders.error} />}
      {orders.isLoading && <Skeleton className="m-5 h-24" />}
      {orders.data?.length === 0 && <EmptyState title="No lab orders" icon={<FlaskConical className="size-5" />} />}
      {!!orders.data?.length && (
        <Table>
          <thead>
            <tr>
              <Th>Test</Th>
              <Th>Priority</Th>
              <Th>Status</Th>
              <Th>Requested</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {orders.data.map((o) => (
              <tr key={o.id}>
                <Td>
                  <span className="block font-medium">{o.test_name}</span>
                  <span className="text-[11px] text-ink-muted">{o.test_code}</span>
                </Td>
                <Td label="Priority">
                  <StatusPill status={o.priority} />
                </Td>
                <Td label="Status">
                  <StatusPill status={o.status} />
                </Td>
                <Td label="Requested">
                  {fmtDateTime(o.created_at)}
                  <span className="block text-[11px] text-ink-muted">{staff.name(o.requested_by)}</span>
                </Td>
                <Td className="text-right">
                  {o.result_id && can("lab_results:read") && (
                    <Button size="sm" variant="secondary" onClick={() => setViewing(o)}>
                      View result
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ResultDialog resultId={viewing?.result_id ?? null} onClose={() => setViewing(null)} title={viewing ? `${viewing.test_name} result` : undefined} />
      <NewLabOrderDialog open={orderOpen} onClose={() => setOrderOpen(false)} defaultPatient={patient} />
    </Card>
  );
}

function AppointmentsTab({ patient }: { patient: Patient }) {
  const staff = useStaff("doctor");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const appts = useQuery({
    queryKey: ["appointments", "patient", patient.id],
    queryFn: () => api<Appointment[]>("/appointments", { query: { patient_id: patient.id, page_size: 50 } }),
  });
  return (
    <Card>
      <CardHeader title="Appointments" />
      {appts.error && <ErrorState error={appts.error} />}
      {appts.isLoading && <Skeleton className="m-5 h-24" />}
      {appts.data?.length === 0 && <EmptyState title="No appointments" icon={<CalendarClock className="size-5" />} />}
      {!!appts.data?.length && (
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Doctor</Th>
              <Th>Type</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {[...appts.data]
              .sort((a, b) => +new Date(b.start_at) - +new Date(a.start_at))
              .map((a) => (
                <tr key={a.id} className="cursor-pointer hover:bg-teal-50/60" onClick={() => setSelected(a)}>
                  <Td>
                    {fmtDate(a.start_at)} <span className="text-ink-muted">· {fmtTime(a.start_at)}</span>
                  </Td>
                  <Td label="Doctor">{staff.name(a.doctor_id) ?? "—"}</Td>
                  <Td label="Type">{humanize(a.appointment_type) || "—"}</Td>
                  <Td label="Status">
                    <StatusPill status={a.status} />
                  </Td>
                </tr>
              ))}
          </tbody>
        </Table>
      )}
      <AppointmentDialog appt={selected} onClose={() => setSelected(null)} patient={patient} doctorName={selected ? staff.name(selected.doctor_id) : undefined} />
    </Card>
  );
}

type HistoryItem = { at: string; kind: string; title: string; detail?: string; status?: string };

function HistoryTab({ patientId }: { patientId: string }) {
  const history = useQuery({
    queryKey: ["patient-history", patientId],
    queryFn: () => api<PatientHistory>(`/patients/${patientId}/history`),
  });
  if (history.isLoading) return <Skeleton className="h-64 rounded-[var(--radius-card)]" />;
  if (history.error) return <ErrorState error={history.error} />;
  const h = history.data!;
  const items: HistoryItem[] = [
    ...h.clinical_records.map((r) => ({ at: r.created_at, kind: "Clinical", title: r.chief_complaint, detail: r.diagnoses.map((d) => d.description).join("; "), status: r.status })),
    ...h.vital_signs.map((v) => ({
      at: v.recorded_at,
      kind: "Vitals",
      title: [v.bp_systolic && v.bp_diastolic && `BP ${v.bp_systolic}/${v.bp_diastolic}`, v.pulse_bpm && `pulse ${v.pulse_bpm}`, v.temperature_c && `${v.temperature_c} °C`].filter(Boolean).join(" · ") || "Vital signs",
    })),
    ...h.prescriptions.map((r) => ({ at: r.prescribed_at, kind: "Prescription", title: r.items.map((i) => i.medication_name).join(", "), status: r.status })),
    ...h.lab_orders.map((o) => ({ at: o.created_at, kind: "Lab order", title: o.test_name, status: o.status })),
    ...h.lab_results.map((r) => ({ at: r.reported_at, kind: "Lab result", title: r.values.map((v) => `${v.analyte} ${v.value}${v.unit ? ` ${v.unit}` : ""}`).join(", ") })),
    ...h.appointments.map((a) => ({ at: a.start_at, kind: "Appointment", title: humanize(a.appointment_type) || "Appointment", status: a.status })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  if (!items.length) return <Card><EmptyState title="No history yet" /></Card>;
  return (
    <Card className="p-6">
      <ol className="relative space-y-5 border-l-2 border-teal-100 pl-6">
        {items.map((it, i) => (
          <li key={i} className="relative">
            <span className="absolute top-1.5 -left-[31px] size-3 rounded-full border-2 border-white bg-teal ring-2 ring-teal-100" />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="tealSoft">{it.kind}</Badge>
              <span className="text-xs text-ink-muted">{fmtDateTime(it.at)}</span>
              {it.status && <StatusPill status={it.status} />}
            </div>
            <p className="mt-1 text-sm font-medium">{it.title}</p>
            {it.detail && <p className="text-xs text-ink-muted">{it.detail}</p>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
