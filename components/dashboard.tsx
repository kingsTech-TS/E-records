"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, FlaskConical, Plus, ShieldCheck, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import { addDays, fmtDate, fmtTime, humanize, patientName, sameDay, startOfDay } from "@/lib/format";
import { useCan, useFacility, useMe, useNow, usePatientLookup, useStaff } from "@/lib/hooks";
import type { Appointment, AuditLog, ChainVerify, LabOrder, User } from "@/lib/types";
import { APPT_TONE, AppointmentCard, AppointmentDialog, BookAppointmentDialog } from "./appointments";
import { BarChart, Board, RingGauge, SERIES, Timeline, type TimelineRow } from "./charts";
import { LAB_QUEUE_ROLES } from "@/lib/permissions";
import { LAB_COLUMNS, LabOrderCard, NewLabOrderDialog, ResultDialog, sortByPriority, SubmitResultDialog } from "./lab";
import { Avatar, Badge, Button, Card, CardHeader, cx, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill, Tabs } from "./ui";

const DAY = 86_400_000;

export function Dashboard() {
  const { data: me } = useMe();
  const can = useCan();
  const { data: facility } = useFacility(me?.facility_id);
  const [bookOpen, setBookOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);

  const today = useMemo(() => startOfDay(), []);
  const from = addDays(today, -6);
  const to = addDays(today, 3);
  const canAppt = can("appointments:read");
  // The lab queue (no patient filter) is only listable by doctors and lab technicians.
  const canLab = can("lab_orders:read") && !!me && (LAB_QUEUE_ROLES as readonly string[]).includes(me.role);

  const appts = useQuery({
    queryKey: ["appointments", "dashboard", from.toISOString()],
    queryFn: () =>
      api<Appointment[]>("/appointments", { query: { date_from: from.toISOString(), date_to: to.toISOString(), page_size: 100 } }),
    enabled: !!me && canAppt,
  });
  const labs = useQuery({
    queryKey: ["lab-orders", "dashboard"],
    queryFn: () => api<LabOrder[]>("/lab-orders", { query: { page_size: 100 } }),
    enabled: !!me && canLab,
  });

  if (!me) return <DashboardSkeleton />;

  const labFocused = me.role === "lab_technician" || (me.role === "doctor" && canLab);
  const primary =
    can("appointments:manage") && me.role !== "admin" ? (
      <Button variant="primary" onClick={() => setBookOpen(true)}>
        <Plus className="size-4" /> Book appointment
      </Button>
    ) : can("lab_orders:create") ? (
      <Button variant="primary" onClick={() => setOrderOpen(true)}>
        <Plus className="size-4" /> New lab order
      </Button>
    ) : can("patients:create") ? (
      <Link href="/patients/new">
        <Button variant="primary">
          <UserPlus className="size-4" /> Register patient
        </Button>
      </Link>
    ) : can("users:manage") ? (
      <Link href="/admin/users">
        <Button variant="primary">
          <UserPlus className="size-4" /> Manage users
        </Button>
      </Link>
    ) : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_288px]">
      <div className="min-w-0 space-y-6">
        <PageHeader
          title="Today's overview"
          crumbs={[facility?.name ?? (me.role === "admin" ? "All facilities" : "…"), humanize(me.role), fmtDate(new Date().toISOString())]}
          actions={primary}
        />

        <Card className="p-5">
          {canAppt ? (
            <ScheduleTimeline appointments={appts.data} loading={appts.isLoading} error={appts.error} doctorView={me.role === "doctor"} today={today} from={from} />
          ) : canLab ? (
            <LabTimeline orders={labs.data} loading={labs.isLoading} error={labs.error} today={today} />
          ) : (
            <EmptyState title="Nothing scheduled for your role" />
          )}
        </Card>

        {labFocused && canLab ? (
          <LabBoard orders={labs.data} loading={labs.isLoading} error={labs.error} />
        ) : canAppt ? (
          <AppointmentBoard appointments={(appts.data ?? []).filter((a) => sameDay(new Date(a.start_at), today))} loading={appts.isLoading} error={appts.error} />
        ) : null}

        {can("users:manage") && <AdminOverview />}
      </div>

      <aside className="min-w-0">
        <Card className="space-y-7 p-6 xl:sticky xl:top-6">
          <ProfileBlock name={me.full_name} role={me.role} facility={facility?.name} />
          {canAppt && !labFocused ? <NextAppointments appointments={appts.data} /> : canLab ? <NextLab orders={labs.data} /> : null}
          {canAppt && !labFocused ? (
            <AppointmentStats appointments={appts.data} today={today} />
          ) : canLab ? (
            <LabStats orders={labs.data} today={today} />
          ) : null}
        </Card>
      </aside>

      <BookAppointmentDialog open={bookOpen} onClose={() => setBookOpen(false)} />
      <NewLabOrderDialog open={orderOpen} onClose={() => setOrderOpen(false)} />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-72 w-full rounded-[var(--radius-card)]" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Timeline (mockup Gantt)

function ScheduleTimeline({
  appointments,
  loading,
  error,
  doctorView,
  today,
  from,
}: {
  appointments?: Appointment[];
  loading: boolean;
  error: unknown;
  doctorView: boolean;
  today: Date;
  from: Date;
}) {
  const [mode, setMode] = useState<"today" | "week">("today");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const staff = useStaff("doctor");
  const list = useMemo(() => appointments ?? [], [appointments]);
  const patients = usePatientLookup(list.map((a) => a.patient_id));
  const now = useNow();

  const rows: TimelineRow[] = useMemo(() => {
    const groupKey = (a: Appointment) => (doctorView ? a.patient_id : a.doctor_id);
    const groupName = (id: string) =>
      doctorView ? patientName(patients.get(id)) : (staff.name(id) ?? "Doctor");
    if (mode === "today") {
      const todays = list.filter((a) => sameDay(new Date(a.start_at), today));
      const groups = new Map<string, Appointment[]>();
      todays.forEach((a) => groups.set(groupKey(a), [...(groups.get(groupKey(a)) ?? []), a]));
      return [...groups.entries()].map(([id, items]) => ({
        key: id,
        title: groupName(id),
        subtitle: `${items.length} appointment${items.length === 1 ? "" : "s"}`,
        bars: items.map((a) => ({
          key: a.id,
          start: +new Date(a.start_at),
          end: +new Date(a.end_at),
          label: doctorView ? fmtTime(a.start_at) : (patients.get(a.patient_id)?.first_name ?? "Patient"),
          tone: APPT_TONE[a.status],
          title: `${fmtTime(a.start_at)}–${fmtTime(a.end_at)} · ${patientName(patients.get(a.patient_id))} · ${humanize(a.status)}`,
          onClick: () => setSelected(a),
        })),
      }));
    }
    const groups = new Map<string, Appointment[]>();
    list.forEach((a) => groups.set(groupKey(a), [...(groups.get(groupKey(a)) ?? []), a]));
    return [...groups.entries()].slice(0, 8).map(([id, items], i) => {
      const active = items.filter((a) => a.status !== "cancelled");
      const done = active.filter((a) => a.status === "completed").length;
      const first = Math.min(...items.map((a) => +startOfDay(new Date(a.start_at))));
      const last = Math.max(...items.map((a) => +startOfDay(new Date(a.start_at)) + DAY));
      return {
        key: id,
        title: groupName(id),
        subtitle: `${done} of ${active.length} completed`,
        bars: [
          {
            key: id,
            start: first,
            end: last,
            label: `${items.length} visit${items.length === 1 ? "" : "s"}`,
            progress: active.length ? (done / active.length) * 100 : 0,
            colorIndex: i,
          },
        ],
      };
    });
  }, [mode, list, today, doctorView, patients, staff]);

  // Fit the day axis to today's appointments (at least 07:00–19:00 is too wide for 30-minute pills).
  const todayItems = list.filter((a) => sameDay(new Date(a.start_at), today));
  const firstHour = todayItems.length ? Math.min(...todayItems.map((a) => new Date(a.start_at).getHours())) : 8;
  const lastHour = todayItems.length ? Math.max(...todayItems.map((a) => new Date(a.end_at).getHours() + 1)) : 17;
  const h0 = Math.max(0, Math.min(firstHour - 1, new Date().getHours()));
  const h1 = Math.min(24, Math.max(lastHour + 1, h0 + 6));
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const days = Array.from({ length: 9 }, (_, i) => addDays(from, i));
  const columns =
    mode === "today"
      ? hours.map((h) => ({ label: `${String(h).padStart(2, "0")}:00`, highlight: new Date().getHours() === h }))
      : days.map((d) => ({ label: String(d.getDate()), sub: d.toLocaleDateString(undefined, { weekday: "short" }), highlight: sameDay(d, today) }));
  const domain: [number, number] =
    mode === "today" ? [+today + h0 * 3600_000, +today + h1 * 3600_000] : [+days[0], +days[days.length - 1] + DAY];

  return (
    <>
      <CardHeader
        title={mode === "today" ? "Today's schedule" : "Week at a glance"}
        subtitle={doctorView ? "Your patients" : "By doctor"}
        action={
          <Tabs
            tabs={[
              { id: "today", label: "Today" },
              { id: "week", label: "Week" },
            ]}
            value={mode}
            onChange={setMode}
          />
        }
      />
      <div className="px-0 pb-1 sm:px-1">
        {error ? (
          <ErrorState error={error} compact />
        ) : loading ? (
          <Skeleton className="h-52 w-full" />
        ) : (
          <Timeline
            columns={columns}
            domain={domain}
            rows={rows}
            now={now}
            empty={<EmptyState title={mode === "today" ? "No appointments today" : "No appointments this week"} icon={<CalendarClock className="size-5" />} />}
          />
        )}
        {mode === "today" && rows.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3 pl-1 text-[11px] text-ink-muted">
            {(["scheduled", "checked_in", "completed", "cancelled"] as const).map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <StatusPill status={s} />
              </span>
            ))}
          </div>
        )}
      </div>
      <AppointmentDialog
        appt={selected}
        onClose={() => setSelected(null)}
        patient={selected ? patients.get(selected.patient_id) : undefined}
        doctorName={selected ? staff.name(selected.doctor_id) : undefined}
      />
    </>
  );
}

const LAB_PROGRESS: Record<LabOrder["status"], number> = { requested: 10, in_progress: 55, completed: 100, cancelled: 0 };

const HOUR = 3_600_000;

/** Fit the axis to the orders: hours when they all started today, otherwise days from the oldest (max 7) to today. */
function labAxis(rows: TimelineRow[], today: Date, now: number) {
  const bars = rows.flatMap((r) => r.bars);
  const dayEnd = +today + DAY;
  if (bars.length > 0 && bars.every((b) => b.start >= +today)) {
    const h0 = Math.floor(Math.min(...bars.map((b) => b.start)) / HOUR) * HOUR;
    let h1 = Math.ceil(Math.max(now, ...bars.map((b) => b.end)) / HOUR) * HOUR;
    h1 = Math.min(Math.max(h1, h0 + 6 * HOUR), dayEnd);
    const start = Math.min(h0, h1 - 6 * HOUR);
    const hours = Array.from({ length: Math.round((h1 - start) / HOUR) }, (_, i) => new Date(start + i * HOUR));
    return {
      columns: hours.map((d) => ({ label: `${String(d.getHours()).padStart(2, "0")}:00`, highlight: now >= +d && now < +d + HOUR })),
      domain: [start, h1] as [number, number],
    };
  }
  const oldest = bars.length ? Math.min(...bars.map((b) => b.start)) : +today;
  const first = Math.max(+startOfDay(new Date(oldest)), +addDays(today, -6));
  const days: Date[] = [];
  for (let d = new Date(first); +d < dayEnd; d = addDays(d, 1)) days.push(d);
  while (days.length < 3) days.unshift(addDays(days[0], -1));
  return {
    columns: days.map((d) => ({ label: String(d.getDate()), sub: d.toLocaleDateString(undefined, { weekday: "short" }), highlight: sameDay(d, today) })),
    domain: [+days[0], dayEnd] as [number, number],
  };
}

function LabTimeline({ orders, loading, error, today }: { orders?: LabOrder[]; loading: boolean; error: unknown; today: Date }) {
  const patients = usePatientLookup((orders ?? []).map((o) => o.patient_id));
  const now = useNow();
  const rows: TimelineRow[] = (orders ?? [])
    .filter((o) => o.status !== "cancelled")
    .sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed") || sortByPriority(a, b))
    .slice(0, 6)
    .map((o, i) => ({
      key: o.id,
      title: o.test_name,
      subtitle: patientName(patients.get(o.patient_id)),
      badge: o.priority !== "routine" ? <StatusPill status={o.priority} /> : undefined,
      bars: [
        {
          key: o.id,
          start: +new Date(o.created_at),
          end: o.completed_at ? +new Date(o.completed_at) : Math.max(now, +new Date(o.created_at) + HOUR / 2),
          label: humanize(o.status),
          progress: LAB_PROGRESS[o.status],
          colorIndex: i,
        },
      ],
    }));
  const axis = labAxis(rows, today, now);
  return (
    <>
      <CardHeader title="Lab turnaround" subtitle="Open and recent orders" />
      {error ? (
        <ErrorState error={error} compact />
      ) : loading ? (
        <Skeleton className="h-52 w-full" />
      ) : (
        <Timeline
          columns={axis.columns}
          domain={axis.domain}
          rows={rows}
          now={now}
          empty={<EmptyState title="No lab orders" icon={<FlaskConical className="size-5" />} />}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ Boards (mockup Kanban)

function LabBoard({ orders, loading, error }: { orders?: LabOrder[]; loading: boolean; error: unknown }) {
  const staff = useStaff();
  const patients = usePatientLookup((orders ?? []).map((o) => o.patient_id));
  const [submitFor, setSubmitFor] = useState<LabOrder | null>(null);
  const [viewFor, setViewFor] = useState<LabOrder | null>(null);
  if (error) return <ErrorState error={error} />;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Lab orders</h2>
        <Link href="/lab" className="flex items-center gap-1 text-xs font-medium text-teal hover:underline">
          Open lab board <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <Board
        columns={LAB_COLUMNS.map((c) => {
          const items = (orders ?? []).filter((o) => o.status === c.key).sort(sortByPriority);
          return {
            key: c.key,
            title: c.title,
            accent: c.accent,
            count: loading ? undefined : items.length,
            children: loading ? (
              <Skeleton className="h-40 rounded-[var(--radius-card)]" />
            ) : items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line py-6 text-center text-xs text-ink-faint">Empty</p>
            ) : (
              <>
                {items.slice(0, 3).map((o) => (
                  <LabOrderCard
                    key={o.id}
                    order={o}
                    patient={patients.get(o.patient_id)}
                    requesterName={staff.name(o.requested_by)}
                    assigneeName={staff.name(o.assigned_to)}
                    onSubmitResult={setSubmitFor}
                    onViewResult={setViewFor}
                  />
                ))}
                {items.length > 3 && (
                  <Link href="/lab" className="text-center text-xs font-medium text-teal hover:underline">
                    +{items.length - 3} more
                  </Link>
                )}
              </>
            ),
          };
        })}
      />
      <SubmitResultDialog order={submitFor} onClose={() => setSubmitFor(null)} patient={submitFor ? patients.get(submitFor.patient_id) : undefined} />
      <ResultDialog resultId={viewFor?.result_id ?? null} onClose={() => setViewFor(null)} title={viewFor ? `${viewFor.test_name} result` : undefined} />
    </section>
  );
}

const APPT_COLUMNS = [
  { key: "scheduled", title: "Scheduled", accent: "var(--color-teal-300)", match: ["scheduled"] },
  { key: "checked_in", title: "Checked in", accent: "var(--color-amber)", match: ["checked_in"] },
  { key: "completed", title: "Completed", accent: "var(--color-teal)", match: ["completed"] },
  { key: "closed", title: "No-show / cancelled", accent: "var(--color-ink-faint)", match: ["no_show", "cancelled"] },
];

function AppointmentBoard({ appointments, loading, error }: { appointments: Appointment[]; loading: boolean; error: unknown }) {
  const staff = useStaff("doctor");
  const patients = usePatientLookup(appointments.map((a) => a.patient_id));
  const [selected, setSelected] = useState<Appointment | null>(null);
  if (error) return <ErrorState error={error} />;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Today&apos;s patient flow</h2>
        <Link href="/appointments" className="flex items-center gap-1 text-xs font-medium text-teal hover:underline">
          All appointments <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <Board
        columns={APPT_COLUMNS.map((c) => {
          const items = appointments.filter((a) => c.match.includes(a.status)).sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at));
          return {
            key: c.key,
            title: c.title,
            accent: c.accent,
            count: loading ? undefined : items.length,
            children: loading ? (
              <Skeleton className="h-40 rounded-[var(--radius-card)]" />
            ) : items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line py-6 text-center text-xs text-ink-faint">Empty</p>
            ) : (
              items.slice(0, 4).map((a) => (
                <AppointmentCard key={a.id} appt={a} patient={patients.get(a.patient_id)} doctorName={staff.name(a.doctor_id)} onOpen={() => setSelected(a)} />
              ))
            ),
          };
        })}
      />
      <AppointmentDialog
        appt={selected}
        onClose={() => setSelected(null)}
        patient={selected ? patients.get(selected.patient_id) : undefined}
        doctorName={selected ? staff.name(selected.doctor_id) : undefined}
      />
    </section>
  );
}

// ------------------------------------------------------------------ Admin overview

function AdminOverview() {
  const users = useQuery({ queryKey: ["users", "overview"], queryFn: () => api<User[]>("/users", { query: { page_size: 100 } }) });
  const audit = useQuery({ queryKey: ["audit", "recent"], queryFn: () => api<AuditLog[]>("/audit-logs", { query: { page_size: 6 } }) });
  const chain = useQuery({ queryKey: ["audit", "verify"], queryFn: () => api<ChainVerify>("/audit-logs/verify"), staleTime: 5 * 60_000 });
  const byRole = ["doctor", "nurse", "lab_technician", "receptionist", "admin"].map((r) => ({
    label: humanize(r).split(" ")[0],
    value: (users.data ?? []).filter((u) => u.role === r && u.is_active).length,
  }));
  const locked = (users.data ?? []).filter((u) => u.locked_until && new Date(u.locked_until) > new Date());
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader title="Active staff by role" />
        <div className="px-5 pb-5">{users.isLoading ? <Skeleton className="h-36" /> : <BarChart data={byRole} ariaLabel="Active users by role" />}</div>
      </Card>
      <Card>
        <CardHeader title="Security" />
        <div className="space-y-4 px-5 pb-5">
          {chain.data ? (
            <div className={cx("flex items-start gap-3 rounded-xl p-3", chain.data.valid ? "bg-teal-50" : "bg-danger-100")}>
              {chain.data.valid ? <ShieldCheck className="size-5 text-teal" /> : <TriangleAlert className="size-5 text-danger" />}
              <div className="text-sm">
                <p className="font-semibold">{chain.data.valid ? "Audit chain intact" : "Audit chain broken"}</p>
                <p className="text-xs text-ink-muted">
                  {chain.data.entries_checked} entries verified
                  {chain.data.first_invalid_seq != null && ` · first invalid #${chain.data.first_invalid_seq}`}
                </p>
              </div>
            </div>
          ) : (
            <Skeleton className="h-16" />
          )}
          <div>
            <p className="mb-2 text-xs font-medium text-ink-muted">Locked accounts</p>
            {locked.length === 0 ? (
              <p className="text-sm text-ink-faint">None</p>
            ) : (
              locked.map((u) => (
                <p key={u.id} className="flex items-center gap-2 text-sm">
                  <Avatar name={u.full_name} size="sm" /> {u.full_name}
                </p>
              ))
            )}
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Recent activity"
          action={
            <Link href="/admin/audit" className="text-xs font-medium text-teal hover:underline">
              Audit log
            </Link>
          }
        />
        <ul className="space-y-2.5 px-5 pb-5">
          {audit.isLoading && <Skeleton className="h-36" />}
          {audit.data?.map((e) => (
            <li key={e.id} className="flex items-center gap-3 text-sm">
              <span className={cx("size-2 shrink-0 rounded-full", e.status === "success" ? "bg-teal" : "bg-danger")} />
              <span className="min-w-0 flex-1 truncate">{humanize(e.action)}</span>
              <span className="shrink-0 text-[11px] text-ink-faint">{fmtTime(e.timestamp)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Right panel

function ProfileBlock({ name, role, facility }: { name: string; role: string; facility?: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative">
        <Avatar name={name} size="lg" />
        <span className="absolute -right-0.5 -bottom-0.5 size-4 rounded-full border-2 border-white bg-amber" aria-hidden />
      </div>
      <p className="mt-3 text-lg leading-tight font-bold">{name}</p>
      <p className="mt-0.5 text-xs text-ink-muted">
        {humanize(role)}
        {facility ? ` · ${facility}` : ""}
      </p>
    </div>
  );
}

function SlotRow({ time, name, sub, accent }: { time: string; name: string; sub?: string; accent: string }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-mist/60 py-2.5 pr-2 pl-3">
      <Avatar name={name} size="sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-sm font-semibold">{time}</p>
        <p className="truncate text-[11px] text-ink-muted">
          {name}
          {sub ? ` · ${sub}` : ""}
        </p>
      </div>
      <span className="h-8 w-1 rounded-full" style={{ background: accent }} />
    </li>
  );
}

function NextAppointments({ appointments }: { appointments?: Appointment[] }) {
  const now = useNow();
  const upcoming = (appointments ?? [])
    .filter((a) => (a.status === "scheduled" || a.status === "checked_in") && +new Date(a.end_at) > now)
    .sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at))
    .slice(0, 3);
  const patients = usePatientLookup(upcoming.map((a) => a.patient_id));
  return (
    <div>
      <h3 className="mb-3 text-[15px] font-semibold">Next up</h3>
      {upcoming.length === 0 ? (
        <p className="text-sm text-ink-faint">No upcoming appointments.</p>
      ) : (
        <ul className="space-y-2.5">
          {upcoming.map((a, i) => (
            <SlotRow
              key={a.id}
              time={`${fmtTime(a.start_at)} – ${fmtTime(a.end_at)}`}
              name={patientName(patients.get(a.patient_id))}
              sub={sameDay(new Date(a.start_at), new Date()) ? humanize(a.status) : fmtDate(a.start_at)}
              accent={a.status === "checked_in" ? "var(--color-amber)" : SERIES[i % 2 === 0 ? 0 : 2].solid}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function NextLab({ orders }: { orders?: LabOrder[] }) {
  const queue = (orders ?? []).filter((o) => o.status === "requested" || o.status === "in_progress").sort(sortByPriority).slice(0, 3);
  const patients = usePatientLookup(queue.map((o) => o.patient_id));
  return (
    <div>
      <h3 className="mb-3 text-[15px] font-semibold">Next in queue</h3>
      {queue.length === 0 ? (
        <p className="text-sm text-ink-faint">The queue is empty.</p>
      ) : (
        <ul className="space-y-2.5">
          {queue.map((o) => (
            <SlotRow
              key={o.id}
              time={o.test_name}
              name={patientName(patients.get(o.patient_id))}
              sub={humanize(o.priority)}
              accent={o.priority === "stat" ? "var(--color-danger)" : o.priority === "urgent" ? "var(--color-amber)" : "var(--color-teal)"}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const pctOf = (n: number, d: number) => (d > 0 ? (n / d) * 100 : null);

function last7(today: Date) {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
}

function AppointmentStats({ appointments, today }: { appointments?: Appointment[]; today: Date }) {
  const now = useNow();
  const list = appointments ?? [];
  const todays = list.filter((a) => sameDay(new Date(a.start_at), today) && a.status !== "cancelled");
  const past = list.filter((a) => +new Date(a.start_at) < now);
  const completed = past.filter((a) => a.status === "completed").length;
  const noShow = past.filter((a) => a.status === "no_show").length;
  const cancelled = list.filter((a) => a.status === "cancelled").length;
  const checkedIn = todays.filter((a) => a.status === "checked_in").length;
  const rings = [
    { label: "Done today", value: pctOf(todays.filter((a) => a.status === "completed").length, todays.length), caption: "Completed share of today's appointments" },
    { label: "Attended", value: pctOf(completed, completed + noShow), caption: "Completed vs. no-show this week" },
    { label: "Waiting", value: pctOf(checkedIn, todays.length), display: String(checkedIn), caption: "Patients checked in now" },
    { label: "Cancelled", value: pctOf(cancelled, list.length), caption: "Cancelled share this week" },
  ];
  const bars = last7(today).map((d) => ({
    label: d.toLocaleDateString(undefined, { weekday: "short" }),
    value: list.filter((a) => a.status === "completed" && sameDay(new Date(a.start_at), d)).length,
    highlight: sameDay(d, today),
  }));
  return <StatsBlock rings={rings} bars={bars} barsTitle="Completed visits" />;
}

function LabStats({ orders, today }: { orders?: LabOrder[]; today: Date }) {
  const list = orders ?? [];
  const live = list.filter((o) => o.status !== "cancelled");
  const open = list.filter((o) => o.status === "requested" || o.status === "in_progress");
  const done = list.filter((o) => o.status === "completed");
  const fast = done.filter((o) => o.completed_at && +new Date(o.completed_at) - +new Date(o.created_at) < DAY).length;
  const rings = [
    { label: "Completed", value: pctOf(done.length, live.length), caption: "Completed share of active orders" },
    { label: "In progress", value: pctOf(open.filter((o) => o.status === "in_progress").length, open.length), caption: "Claimed share of the open queue" },
    { label: "Urgent", value: pctOf(open.filter((o) => o.priority !== "routine").length, open.length), display: String(open.filter((o) => o.priority !== "routine").length), caption: "Open STAT and urgent orders" },
    { label: "< 24 h", value: pctOf(fast, done.length), caption: "Results reported within 24 hours" },
  ];
  const bars = last7(today).map((d) => ({
    label: d.toLocaleDateString(undefined, { weekday: "short" }),
    value: done.filter((o) => o.completed_at && sameDay(new Date(o.completed_at), d)).length,
    highlight: sameDay(d, today),
  }));
  return <StatsBlock rings={rings} bars={bars} barsTitle="Results reported" />;
}

function StatsBlock({
  rings,
  bars,
  barsTitle,
}: {
  rings: Array<{ label: string; value: number | null; caption: string; display?: string }>;
  bars: Array<{ label: string; value: number; highlight?: boolean }>;
  barsTitle: string;
}) {
  return (
    <>
      <div>
        <h3 className="mb-4 text-[15px] font-semibold">Efficiency</h3>
        <div className="grid grid-cols-4 gap-1">
          {rings.map((r, i) => (
            <RingGauge key={r.label} value={r.value} label={r.label} caption={r.caption} display={r.display} color={SERIES[i].solid} />
          ))}
        </div>
      </div>
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">{barsTitle}</h3>
          <Badge tone="muted">7 days</Badge>
        </div>
        <BarChart data={bars} ariaLabel={`${barsTitle}, last 7 days`} />
      </div>
    </>
  );
}

