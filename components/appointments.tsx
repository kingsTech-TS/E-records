"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Clock, UserRound } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError, fieldErrors } from "@/lib/api/envelope";
import { fmtDate, fmtTime, humanize, localToIso, patientName, toDateInput, toTimeInput } from "@/lib/format";
import { useCan, useMe, usePatientLookup, useStaff } from "@/lib/hooks";
import type { Appointment, AppointmentStatus, Patient } from "@/lib/types";
import { PatientPicker } from "./patient-picker";
import { ReasonDialog } from "./reason-dialog";
import { useToast } from "./toast";
import { Avatar, Badge, Button, Card, DefList, Dialog, Input, Select, StatusPill, Textarea } from "./ui";

export const APPT_TONE: Record<AppointmentStatus, "scheduled" | "checked_in" | "completed" | "muted"> = {
  scheduled: "scheduled",
  checked_in: "checked_in",
  completed: "completed",
  cancelled: "muted",
  no_show: "muted",
};

function useInvalidateAppointments() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["appointments"] });
    qc.invalidateQueries({ queryKey: ["patient-history"] });
  };
}

// ------------------------------------------------------------------ Book / reschedule

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export function BookAppointmentDialog({
  open,
  onClose,
  existing,
  defaultPatient,
}: {
  open: boolean;
  onClose: () => void;
  existing?: Appointment | null;
  defaultPatient?: Patient | null;
}) {
  const toast = useToast();
  const invalidate = useInvalidateAppointments();
  const doctors = useStaff("doctor");
  const lookup = usePatientLookup(existing ? [existing.patient_id] : [], !!existing);
  const start = existing ? new Date(existing.start_at) : nextSlot();
  const initialDuration = existing ? Math.round((+new Date(existing.end_at) - +new Date(existing.start_at)) / 60000) : 30;

  const [patient, setPatient] = useState<Patient | null>(defaultPatient ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      existing
        ? api<Appointment>(`/appointments/${existing.id}`, { method: "PATCH", body })
        : api<Appointment>("/appointments", { body }),
    onSuccess: () => {
      toast.success(existing ? "Appointment rescheduled." : "Appointment booked.");
      invalidate();
      close();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "APPOINTMENT_CONFLICT") {
        setConflict(err.message);
        return;
      }
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(err);
    },
  });

  function close() {
    setErrors({});
    setConflict(null);
    setPatient(defaultPatient ?? null);
    onClose();
  }

  function submit(form: FormData) {
    setErrors({});
    setConflict(null);
    const date = String(form.get("date"));
    const time = String(form.get("time"));
    const duration = Number(form.get("duration"));
    const pickedPatient = existing ? existing.patient_id : patient?.id;
    if (!pickedPatient) return setErrors({ patient_id: "Choose a patient." });
    const startIso = localToIso(date, time);
    const endIso = new Date(+new Date(startIso) + duration * 60000).toISOString();
    const body: Record<string, unknown> = {
      doctor_id: String(form.get("doctor_id")),
      start_at: startIso,
      end_at: endIso,
    };
    const type = String(form.get("appointment_type") ?? "").trim();
    const reason = String(form.get("reason") ?? "").trim();
    if (type) body.appointment_type = type;
    if (reason) body.reason = reason;
    if (!existing) body.patient_id = pickedPatient;
    save.mutate(body);
  }

  const existingPatient = existing ? lookup.get(existing.patient_id) : null;

  return (
    <Dialog
      open={open}
      onClose={close}
      title={existing ? "Reschedule appointment" : "Book appointment"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="book-appt" loading={save.isPending}>
            {existing ? "Save changes" : "Book appointment"}
          </Button>
        </>
      }
    >
      <form
        id="book-appt"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        {conflict && (
          <div className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-ink" role="alert">
            <p className="font-semibold">Time slot unavailable</p>
            <p className="text-ink-muted">{conflict} Pick another time or doctor.</p>
          </div>
        )}
        {existing ? (
          <DefList items={[["Patient", existingPatient ? patientName(existingPatient) : "…"]]} />
        ) : (
          <PatientPicker value={patient} onChange={setPatient} required error={errors.patient_id} />
        )}
        <Select label="Doctor" name="doctor_id" required defaultValue={existing?.doctor_id ?? ""} error={errors.doctor_id}>
          <option value="" disabled>
            {doctors.isLoading ? "Loading doctors…" : "Choose a doctor"}
          </option>
          {doctors.list.map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input label="Date" name="date" type="date" required defaultValue={toDateInput(start)} error={errors.start_at} />
          <Input label="Start time" name="time" type="time" required step={300} defaultValue={toTimeInput(start)} />
          <Select label="Duration" name="duration" defaultValue={String(DURATIONS.includes(initialDuration) ? initialDuration : 30)} error={errors.end_at}>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </Select>
        </div>
        <Input label="Type" name="appointment_type" placeholder="e.g. consultation, follow-up" maxLength={50} defaultValue={existing?.appointment_type ?? ""} error={errors.appointment_type} />
        <Textarea label="Reason for visit" name="reason" maxLength={1000} defaultValue={existing?.reason ?? ""} error={errors.reason} />
        {errors[""] && <p className="text-xs text-danger">{errors[""]}</p>}
      </form>
    </Dialog>
  );
}

function nextSlot(): Date {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
}

// ------------------------------------------------------------------ Actions

export function useAppointmentActions(appt: Appointment) {
  const can = useCan();
  const { data: me } = useMe();
  const toast = useToast();
  const invalidate = useInvalidateAppointments();
  const status = useMutation({
    mutationFn: (s: AppointmentStatus) => api<Appointment>(`/appointments/${appt.id}/status`, { body: { status: s } }),
    onSuccess: (a) => {
      toast.success(`Marked as ${humanize(a.status).toLowerCase()}.`);
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => api<Appointment>(`/appointments/${appt.id}/cancel`, { body: { reason } }),
    onSuccess: () => {
      toast.success("Appointment cancelled.");
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const canStatus = can("appointments:update_status");
  const canManage = can("appointments:manage");
  const isClinical = me?.role === "doctor" || me?.role === "nurse";
  return {
    status,
    cancel,
    canCheckIn: canStatus && appt.status === "scheduled",
    canNoShow: canStatus && appt.status === "scheduled",
    canComplete: canStatus && isClinical && appt.status === "checked_in",
    canCancel: canManage && (appt.status === "scheduled" || appt.status === "checked_in"),
    canReschedule: canManage && appt.status === "scheduled",
  };
}

export function AppointmentActionButtons({ appt, onReschedule, compact }: { appt: Appointment; onReschedule?: () => void; compact?: boolean }) {
  const a = useAppointmentActions(appt);
  const [cancelOpen, setCancelOpen] = useState(false);
  const size = compact ? "sm" : "md";
  return (
    <div className={compact ? "flex flex-wrap gap-1" : "flex flex-wrap gap-2"}>
      {a.canCheckIn && (
        <Button size={size} variant="primary" loading={a.status.isPending && a.status.variables === "checked_in"} onClick={() => a.status.mutate("checked_in")}>
          <Check className="size-3.5" /> Check in
        </Button>
      )}
      {a.canComplete && (
        <Button size={size} variant="teal" loading={a.status.isPending} onClick={() => a.status.mutate("completed")}>
          <Check className="size-3.5" /> Complete
        </Button>
      )}
      {a.canNoShow && (
        <Button size={size} variant="ghost" loading={a.status.isPending && a.status.variables === "no_show"} onClick={() => a.status.mutate("no_show")}>
          No-show
        </Button>
      )}
      {a.canReschedule && onReschedule && (
        <Button size={size} variant="ghost" onClick={onReschedule}>
          Reschedule
        </Button>
      )}
      {a.canCancel && (
        <Button size={size} variant="ghost" className="text-danger hover:text-danger" onClick={() => setCancelOpen(true)}>
          Cancel
        </Button>
      )}
      <ReasonDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel appointment"
        description="The patient and doctor will see this appointment as cancelled."
        confirmLabel="Cancel appointment"
        danger
        loading={a.cancel.isPending}
        onConfirm={(reason) => a.cancel.mutate(reason, { onSuccess: () => setCancelOpen(false) })}
      />
    </div>
  );
}

// ------------------------------------------------------------------ Card (board) + detail dialog

export function AppointmentCard({
  appt,
  patient,
  doctorName,
  onOpen,
}: {
  appt: Appointment;
  patient?: Patient;
  doctorName?: string;
  onOpen: () => void;
}) {
  const name = patient ? patientName(patient) : "Patient";
  return (
    <Card className="p-4">
      <button onClick={onOpen} className="w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold">{name}</p>
          <StatusPill status={appt.status} />
        </div>
        <div className="mt-3 space-y-1.5 text-xs text-ink-muted">
          <p className="flex items-center gap-2">
            <Clock className="size-3.5 text-teal" />
            {fmtTime(appt.start_at)} – {fmtTime(appt.end_at)}
          </p>
          <p className="flex items-center gap-2">
            <UserRound className="size-3.5 text-teal" />
            {doctorName ?? "Doctor"}
          </p>
        </div>
        {appt.appointment_type && (
          <Badge tone="muted" className="mt-3">
            {humanize(appt.appointment_type)}
          </Badge>
        )}
      </button>
      <div className="mt-3 border-t border-line pt-3">
        <AppointmentActionButtons appt={appt} compact />
      </div>
    </Card>
  );
}

export function AppointmentDialog({
  appt,
  onClose,
  patient,
  doctorName,
}: {
  appt: Appointment | null;
  onClose: () => void;
  patient?: Patient;
  doctorName?: string;
}) {
  const [reschedule, setReschedule] = useState(false);
  return (
    <>
      <Dialog open={!!appt && !reschedule} onClose={onClose} title="Appointment">
        {appt && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={patient ? patientName(patient) : "?"} size="md" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{patient ? patientName(patient) : "Patient"}</p>
                <p className="text-xs text-ink-muted">{patient?.patient_number}</p>
              </div>
              <StatusPill status={appt.status} />
            </div>
            <DefList
              items={[
                ["Date", fmtDate(appt.start_at)],
                ["Time", `${fmtTime(appt.start_at)} – ${fmtTime(appt.end_at)}`],
                ["Doctor", doctorName ?? "—"],
                ["Type", humanize(appt.appointment_type)],
                ["Reason", appt.reason],
                ...(appt.cancelled_reason ? ([["Cancellation reason", appt.cancelled_reason]] as Array<[string, string]>) : []),
              ]}
            />
            <AppointmentActionButtons appt={appt} onReschedule={() => setReschedule(true)} />
          </div>
        )}
      </Dialog>
      {appt && reschedule && (
        <BookAppointmentDialog
          open
          existing={appt}
          onClose={() => {
            setReschedule(false);
            onClose();
          }}
        />
      )}
    </>
  );
}

export function AppointmentIcon() {
  return <CalendarClock className="size-5" />;
}
