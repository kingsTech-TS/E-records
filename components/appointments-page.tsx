"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { api, apiRequest } from "@/lib/api/client";
import { addDays, fmtDate, fmtTime, humanize, patientName, sameDay, startOfDay, toDateInput } from "@/lib/format";
import { useCan, useMe, useNow, usePatientLookup, useStaff } from "@/lib/hooks";
import { APPOINTMENT_STATUSES, type Appointment } from "@/lib/types";
import { APPT_TONE, AppointmentCard, AppointmentDialog, BookAppointmentDialog } from "./appointments";
import { Board, Timeline, type TimelineRow } from "./charts";
import { Button, Card, EmptyState, EnumOptions, ErrorState, Input, PageHeader, Pagination, Select, Skeleton, StatusPill, Table, Tabs, Td, Th } from "./ui";

type View = "timeline" | "board" | "list";

export function AppointmentsPage() {
  const can = useCan();
  const { data: me } = useMe();
  const staff = useStaff("doctor");
  const [view, setView] = useState<View>("timeline");
  const [day, setDay] = useState(() => startOfDay());
  const [doctor, setDoctor] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [bookOpen, setBookOpen] = useState(false);
  const [selected, setSelected] = useState<Appointment | null>(null);

  const dayQuery = useQuery({
    queryKey: ["appointments", "day", day.toISOString(), doctor],
    queryFn: () =>
      api<Appointment[]>("/appointments", {
        query: { date_from: day.toISOString(), date_to: addDays(day, 1).toISOString(), doctor_id: doctor, page_size: 100 },
      }),
    enabled: view !== "list",
  });
  const listQuery = useQuery({
    queryKey: ["appointments", "list", day.toISOString(), doctor, status, page],
    queryFn: () =>
      apiRequest<Appointment[]>("/appointments", {
        query: { date_from: day.toISOString(), date_to: addDays(day, 7).toISOString(), doctor_id: doctor, status, page, page_size: 20 },
      }),
    enabled: view === "list",
    placeholderData: keepPreviousData,
  });
  const items = useMemo(() => (view === "list" ? listQuery.data?.data : dayQuery.data) ?? [], [view, listQuery.data, dayQuery.data]);
  const patients = usePatientLookup(items.map((a) => a.patient_id));

  const isToday = sameDay(day, new Date());
  const shift = (n: number) => {
    setDay((d) => addDays(d, n));
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Appointments"
        crumbs={[me?.role === "doctor" ? "Your appointments" : "Facility schedule", view === "list" ? `${fmtDate(day.toISOString())} – ${fmtDate(addDays(day, 6).toISOString())}` : fmtDate(day.toISOString())]}
        actions={
          can("appointments:manage") && (
            <Button variant="primary" onClick={() => setBookOpen(true)}>
              <Plus className="size-4" /> Book appointment
            </Button>
          )
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Tabs
          tabs={[
            { id: "timeline", label: "Timeline" },
            { id: "board", label: "Board" },
            { id: "list", label: "List" },
          ]}
          value={view}
          onChange={setView}
        />
        <div className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-[var(--shadow-card)]">
          <Button size="sm" variant="ghost" onClick={() => shift(view === "list" ? -7 : -1)} aria-label="Previous">
            <ChevronLeft className="size-4" />
          </Button>
          <Input
            type="date"
            aria-label="Date"
            value={toDateInput(day)}
            onChange={(e) => e.target.value && setDay(startOfDay(new Date(`${e.target.value}T00:00`)))}
            className="h-8 w-36 border-0 bg-transparent"
          />
          <Button size="sm" variant="ghost" onClick={() => shift(view === "list" ? 7 : 1)} aria-label="Next">
            <ChevronRight className="size-4" />
          </Button>
          {!isToday && (
            <Button size="sm" variant="ghost" onClick={() => setDay(startOfDay())}>
              Today
            </Button>
          )}
        </div>
        {me?.role !== "doctor" && (
          <Select aria-label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} className="h-10 w-full bg-surface sm:w-48">
            <option value="">All doctors</option>
            {staff.list.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </Select>
        )}
        {view === "list" && (
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-full bg-surface sm:w-40">
            <EnumOptions values={APPOINTMENT_STATUSES} placeholder="Any status" />
          </Select>
        )}
      </div>

      {view === "timeline" && (
        <Card className="p-5">
          {dayQuery.error ? (
            <ErrorState error={dayQuery.error} compact />
          ) : dayQuery.isLoading ? (
            <Skeleton className="h-60" />
          ) : (
            <DayTimeline day={day} items={items} doctorName={staff.name} patientLabel={(id) => patientName(patients.get(id))} onSelect={setSelected} />
          )}
        </Card>
      )}

      {view === "board" &&
        (dayQuery.error ? (
          <ErrorState error={dayQuery.error} />
        ) : (
          <Board
            columns={[
              { key: "scheduled", title: "Scheduled", accent: "var(--color-teal-300)", match: ["scheduled"] },
              { key: "checked_in", title: "Checked in", accent: "var(--color-amber)", match: ["checked_in"] },
              { key: "completed", title: "Completed", accent: "var(--color-teal)", match: ["completed"] },
              { key: "closed", title: "No-show / cancelled", accent: "var(--color-ink-faint)", match: ["no_show", "cancelled"] },
            ].map((c) => {
              const col = items.filter((a) => c.match.includes(a.status)).sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at));
              return {
                key: c.key,
                title: c.title,
                accent: c.accent,
                count: dayQuery.isLoading ? undefined : col.length,
                children: dayQuery.isLoading ? (
                  <Skeleton className="h-40 rounded-[var(--radius-card)]" />
                ) : col.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line py-6 text-center text-xs text-ink-faint">Empty</p>
                ) : (
                  col.map((a) => <AppointmentCard key={a.id} appt={a} patient={patients.get(a.patient_id)} doctorName={staff.name(a.doctor_id)} onOpen={() => setSelected(a)} />)
                ),
              };
            })}
          />
        ))}

      {view === "list" && (
        <Card>
          {listQuery.error ? (
            <ErrorState error={listQuery.error} />
          ) : listQuery.isLoading ? (
            <Skeleton className="m-5 h-40" />
          ) : items.length === 0 ? (
            <EmptyState title="No appointments in this week" icon={<CalendarClock className="size-5" />} />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>When</Th>
                    <Th>Patient</Th>
                    <Th>Doctor</Th>
                    <Th>Type</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => (
                    <tr key={a.id} className="cursor-pointer hover:bg-teal-50/60" onClick={() => setSelected(a)}>
                      <Td>
                        {fmtDate(a.start_at)}
                        <span className="block text-[11px] text-ink-muted">
                          {fmtTime(a.start_at)} – {fmtTime(a.end_at)}
                        </span>
                      </Td>
                      <Td label="Patient" className="font-medium">{patientName(patients.get(a.patient_id))}</Td>
                      <Td label="Doctor">{staff.name(a.doctor_id) ?? "—"}</Td>
                      <Td label="Type">{humanize(a.appointment_type) || "—"}</Td>
                      <Td label="Status">
                        <StatusPill status={a.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination meta={listQuery.data?.meta} onPage={setPage} />
            </>
          )}
        </Card>
      )}

      <BookAppointmentDialog open={bookOpen} onClose={() => setBookOpen(false)} />
      <AppointmentDialog
        appt={selected}
        onClose={() => setSelected(null)}
        patient={selected ? patients.get(selected.patient_id) : undefined}
        doctorName={selected ? staff.name(selected.doctor_id) : undefined}
      />
    </div>
  );
}

function DayTimeline({
  day,
  items,
  doctorName,
  patientLabel,
  onSelect,
}: {
  day: Date;
  items: Appointment[];
  doctorName: (id: string) => string | undefined;
  patientLabel: (id: string) => string;
  onSelect: (a: Appointment) => void;
}) {
  const first = items.length ? Math.min(...items.map((a) => new Date(a.start_at).getHours())) : 8;
  const last = items.length ? Math.max(...items.map((a) => new Date(a.end_at).getHours() + 1)) : 18;
  const h0 = Math.max(0, Math.min(first - 1, 8));
  const h1 = Math.min(24, Math.max(last + 1, 18));
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const groups = new Map<string, Appointment[]>();
  items.forEach((a) => groups.set(a.doctor_id, [...(groups.get(a.doctor_id) ?? []), a]));
  const rows: TimelineRow[] = [...groups.entries()].map(([id, list]) => ({
    key: id,
    title: doctorName(id) ?? "Doctor",
    subtitle: `${list.filter((a) => a.status !== "cancelled").length} booked`,
    bars: list.map((a) => ({
      key: a.id,
      start: +new Date(a.start_at),
      end: +new Date(a.end_at),
      label: patientLabel(a.patient_id).split(" ")[0],
      tone: APPT_TONE[a.status],
      title: `${fmtTime(a.start_at)}–${fmtTime(a.end_at)} · ${patientLabel(a.patient_id)} · ${humanize(a.status)}`,
      onClick: () => onSelect(a),
    })),
  }));
  const now = useNow();
  const isToday = sameDay(day, new Date(now));
  return (
    <Timeline
      columns={hours.map((h) => ({ label: `${String(h).padStart(2, "0")}:00`, highlight: isToday && new Date(now).getHours() === h }))}
      domain={[+day + h0 * 3600_000, +day + h1 * 3600_000]}
      rows={rows}
      now={isToday ? now : undefined}
      empty={<EmptyState title="No appointments on this day" icon={<CalendarClock className="size-5" />} />}
    />
  );
}
