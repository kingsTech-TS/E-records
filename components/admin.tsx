"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, KeyRound, Lock, Pencil, Plus, ScrollText, ShieldCheck, TriangleAlert, UserCog } from "lucide-react";
import { Fragment, useState } from "react";
import { api, apiRequest } from "@/lib/api/client";
import { fieldErrors } from "@/lib/api/envelope";
import { fmtDateTime, formObject, humanize } from "@/lib/format";
import { userCreateSchema, zodErrors } from "@/lib/schemas";
import { FACILITY_TYPES, ROLES, type AuditLog, type ChainVerify, type Facility, type User } from "@/lib/types";
import { useToast } from "./toast";
import { Avatar, Badge, Button, Card, cx, Dialog, EmptyState, EnumOptions, ErrorState, Input, PageHeader, Pagination, Select, Skeleton, StatusPill, Table, Td, Th } from "./ui";

function useFacilities() {
  return useQuery({ queryKey: ["facilities"], queryFn: () => api<Facility[]>("/facilities", { query: { page_size: 100 } }), staleTime: 60_000 });
}

// ================================================================== Users

export function UsersAdmin() {
  const facilities = useFacilities();
  const facilityName = (id: string | null) => facilities.data?.find((f) => f.id === id)?.name;
  const [role, setRole] = useState("");
  const [facility, setFacility] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const users = useQuery({
    queryKey: ["users", role, facility, active, page],
    queryFn: () => apiRequest<User[]>("/users", { query: { role, facility_id: facility, is_active: active, page, page_size: 20 } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div>
      <PageHeader
        title="Users"
        crumbs={["Staff accounts, roles and access"]}
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New user
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 sm:flex sm:flex-wrap">
        <Select aria-label="Role" value={role} onChange={(e) => (setRole(e.target.value), setPage(1))} className="w-full bg-surface sm:w-44">
          <EnumOptions values={ROLES} placeholder="All roles" />
        </Select>
        <Select aria-label="Facility" value={facility} onChange={(e) => (setFacility(e.target.value), setPage(1))} className="w-full bg-surface sm:w-56">
          <option value="">All facilities</option>
          {facilities.data?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Status" value={active} onChange={(e) => (setActive(e.target.value), setPage(1))} className="w-full bg-surface sm:w-40">
          <option value="">Any status</option>
          <option value="true">Active</option>
          <option value="false">Deactivated</option>
        </Select>
      </div>
      <Card>
        {users.error ? (
          <ErrorState error={users.error} />
        ) : users.isLoading ? (
          <Skeleton className="m-5 h-48" />
        ) : !users.data?.data.length ? (
          <EmptyState title="No users match" icon={<UserCog className="size-5" />} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Role</Th>
                  <Th>Facility</Th>
                  <Th>Last sign-in</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {users.data.data.map((u) => {
                  const locked = !!u.locked_until && new Date(u.locked_until) > new Date();
                  return (
                    <tr key={u.id}>
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar name={u.full_name} />
                          <div className="leading-tight">
                            <p className="font-medium">{u.full_name}</p>
                            <p className="font-mono text-[11px] text-ink-muted">{u.username}</p>
                          </div>
                        </div>
                      </Td>
                      <Td label="Role">{humanize(u.role)}</Td>
                      <Td label="Facility">{u.facility_id ? (facilityName(u.facility_id) ?? "—") : <span className="text-ink-faint">All (admin)</span>}</Td>
                      <Td label="Last sign-in">{fmtDateTime(u.last_login_at)}</Td>
                      <Td label="Status">
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={u.is_active ? "teal" : "muted"}>{u.is_active ? "Active" : "Deactivated"}</Badge>
                          {locked && (
                            <Badge tone="amber">
                              <Lock className="size-3" /> Locked
                            </Badge>
                          )}
                        </div>
                      </Td>
                      <Td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>
                          <Pencil className="size-3.5" /> Manage
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination meta={users.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} facilities={facilities.data ?? []} />
      <ManageUserDialog user={editing} onClose={() => setEditing(null)} facilities={facilities.data ?? []} />
    </div>
  );
}

function FacilitySelect({ facilities, defaultValue, error, name = "facility_id" }: { facilities: Facility[]; defaultValue?: string | null; error?: string; name?: string }) {
  return (
    <Select label="Facility" name={name} defaultValue={defaultValue ?? ""} error={error} hint="Required for every role except admin">
      <option value="">None (admin only)</option>
      {facilities
        .filter((f) => f.is_active)
        .map((f) => (
          <option key={f.id} value={f.id}>
            {f.name} ({f.code})
          </option>
        ))}
    </Select>
  );
}

function CreateUserDialog({ open, onClose, facilities }: { open: boolean; onClose: () => void; facilities: Facility[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<User>("/users", { body }),
    onSuccess: (u) => {
      toast.success(`User ${u.username} created.`);
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["staff"] });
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
  return (
    <Dialog
      open={open}
      onClose={close}
      title="New user"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="create-user" loading={create.isPending}>
            Create user
          </Button>
        </>
      }
    >
      <form
        id="create-user"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setErrors({});
          const parsed = userCreateSchema.safeParse(formObject(new FormData(e.currentTarget)));
          if (!parsed.success) return setErrors(zodErrors(parsed.error));
          const body = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
          create.mutate(body);
        }}
      >
        <Input label="Full name" name="full_name" required error={errors.full_name} />
        <Input label="Username" name="username" required autoComplete="off" error={errors.username} />
        <Input label="Email" name="email" type="email" error={errors.email} />
        <Input label="Phone" name="phone" type="tel" error={errors.phone} />
        <Select label="Role" name="role" required defaultValue="doctor" error={errors.role}>
          <EnumOptions values={ROLES} />
        </Select>
        <FacilitySelect facilities={facilities} error={errors.facility_id} />
        <Input
          label="Initial password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
          className="sm:col-span-2"
          error={errors.password}
          hint="At least 12 characters with mixed character types. Share it securely; the user should change it at first sign-in."
        />
      </form>
    </Dialog>
  );
}

function ManageUserDialog({ user, onClose, facilities }: { user: User | null; onClose: () => void; facilities: Facility[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = (msg: string) => {
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ["users"] });
    qc.invalidateQueries({ queryKey: ["staff"] });
  };
  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<User>(`/users/${user!.id}`, { method: "PATCH", body }),
    onSuccess: () => (done("Profile updated."), onClose()),
    onError: (e) => {
      const fe = fieldErrors(e);
      if (Object.keys(fe).length) setErrors(fe);
      else toast.error(e);
    },
  });
  const role = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<User>(`/users/${user!.id}/role`, { method: "PUT", body }),
    onSuccess: () => (done("Role changed. The user's sessions were signed out."), onClose()),
    onError: (e) => toast.error(e),
  });
  const action = useMutation({
    mutationFn: (path: string) => api(`/users/${user!.id}/${path}`, { method: "POST" }),
    onSuccess: (_d, path) =>
      done(
        { activate: "User activated.", deactivate: "User deactivated.", unlock: "Account unlocked.", "password-reset": "Password reset issued. The token was sent out of band." }[path] ??
          "Done.",
      ),
    onError: (e) => toast.error(e),
  });
  if (!user) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const locked = !!user.locked_until && new Date(user.locked_until) > new Date();
  return (
    <Dialog open={!!user} onClose={() => (setErrors({}), onClose())} title={`Manage ${user.full_name}`} wide>
      <div className="space-y-6">
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formObject(new FormData(e.currentTarget));
            const body: Record<string, unknown> = {};
            if (f.full_name.trim() && f.full_name.trim() !== user.full_name) body.full_name = f.full_name.trim();
            if ((f.email || null) !== user.email && f.email.trim()) body.email = f.email.trim();
            if ((f.phone || null) !== user.phone && f.phone.trim()) body.phone = f.phone.trim();
            if (f.facility_id && f.facility_id !== user.facility_id) body.facility_id = f.facility_id;
            if (!Object.keys(body).length) return toast.success("No changes to save.");
            update.mutate(body);
          }}
        >
          <Input label="Full name" name="full_name" defaultValue={user.full_name} error={errors.full_name} />
          <Input label="Email" name="email" type="email" defaultValue={user.email ?? ""} error={errors.email} />
          <Input label="Phone" name="phone" defaultValue={user.phone ?? ""} error={errors.phone} />
          <FacilitySelect facilities={facilities} defaultValue={user.facility_id} error={errors.facility_id} />
          <div className="sm:col-span-2">
            <Button type="submit" variant="teal" loading={update.isPending}>
              Save profile
            </Button>
          </div>
        </form>

        <form
          className="flex flex-wrap items-end gap-3 rounded-2xl bg-mist/60 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formObject(new FormData(e.currentTarget));
            const body: Record<string, unknown> = { role: f.role };
            if (f.role_facility) body.facility_id = f.role_facility;
            role.mutate(body);
          }}
        >
          <Select label="Role" name="role" defaultValue={user.role} className="bg-surface">
            <EnumOptions values={ROLES} />
          </Select>
          <div className="min-w-56 flex-1">
            <FacilitySelect facilities={facilities} defaultValue={user.facility_id} name="role_facility" />
          </div>
          <Button type="submit" variant="secondary" loading={role.isPending}>
            Change role
          </Button>
        </form>

        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {user.is_active ? (
            <Button variant="danger" loading={action.isPending && action.variables === "deactivate"} onClick={() => confirm(`Deactivate ${user.full_name}? Their sessions end immediately.`) && action.mutate("deactivate")}>
              Deactivate
            </Button>
          ) : (
            <Button variant="teal" loading={action.isPending && action.variables === "activate"} onClick={() => action.mutate("activate")}>
              Activate
            </Button>
          )}
          {locked && (
            <Button variant="secondary" loading={action.isPending && action.variables === "unlock"} onClick={() => action.mutate("unlock")}>
              <Lock className="size-4" /> Unlock
            </Button>
          )}
          <Button variant="ghost" loading={action.isPending && action.variables === "password-reset"} onClick={() => action.mutate("password-reset")}>
            <KeyRound className="size-4" /> Issue password reset
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// ================================================================== Facilities

export function FacilitiesAdmin() {
  const facilities = useFacilities();
  const toast = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Facility | "new" | null>(null);
  const toggle = useMutation({
    mutationFn: (f: Facility) => api(`/facilities/${f.id}/${f.is_active ? "deactivate" : "activate"}`, { method: "POST" }),
    onSuccess: () => {
      toast.success("Facility updated.");
      qc.invalidateQueries({ queryKey: ["facilities"] });
    },
    onError: (e) => toast.error(e),
  });
  return (
    <div>
      <PageHeader
        title="Facilities"
        crumbs={["Hospitals, clinics and laboratories"]}
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New facility
          </Button>
        }
      />
      {facilities.error && <ErrorState error={facilities.error} />}
      {facilities.isLoading && <Skeleton className="h-40 rounded-[var(--radius-card)]" />}
      {facilities.data?.length === 0 && (
        <Card>
          <EmptyState title="No facilities yet" icon={<Building2 className="size-5" />} />
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {facilities.data?.map((f) => (
          <Card key={f.id} className={cx("p-5", !f.is_active && "opacity-70")}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-teal-50 p-2.5 text-teal">
                  <Building2 className="size-5" />
                </span>
                <div className="leading-tight">
                  <p className="font-semibold">{f.name}</p>
                  <p className="text-xs text-ink-muted">
                    <span className="font-mono">{f.code}</span> · {humanize(f.type)}
                  </p>
                </div>
              </div>
              <Badge tone={f.is_active ? "teal" : "muted"}>{f.is_active ? "Active" : "Inactive"}</Badge>
            </div>
            <div className="mt-4 space-y-1 text-xs text-ink-muted">
              {f.address && <p>{f.address}</p>}
              {(f.phone || f.email) && <p>{[f.phone, f.email].filter(Boolean).join(" · ")}</p>}
            </div>
            <div className="mt-4 flex gap-2 border-t border-line pt-3">
              <Button size="sm" variant="ghost" onClick={() => setEditing(f)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              <Button size="sm" variant="ghost" loading={toggle.isPending && toggle.variables?.id === f.id} onClick={() => toggle.mutate(f)}>
                {f.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <FacilityDialog facility={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function FacilityDialog({ facility, onClose }: { facility: Facility | "new" | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const existing = facility && facility !== "new" ? facility : null;
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => (existing ? api(`/facilities/${existing.id}`, { method: "PATCH", body }) : api("/facilities", { body })),
    onSuccess: () => {
      toast.success(existing ? "Facility updated." : "Facility created.");
      qc.invalidateQueries({ queryKey: ["facilities"] });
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
  return (
    <Dialog
      open={!!facility}
      onClose={close}
      title={existing ? `Edit ${existing.name}` : "New facility"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="facility-form" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="facility-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = formObject(new FormData(e.currentTarget));
          const body: Record<string, unknown> = {};
          for (const k of ["name", "type", "address", "phone", "email"]) if (f[k]?.trim()) body[k] = f[k].trim();
          if (!existing) body.code = f.code?.trim();
          save.mutate(body);
        }}
      >
        <Input label="Name" name="name" required minLength={2} maxLength={150} defaultValue={existing?.name} error={errors.name} className="sm:col-span-2" />
        {!existing && <Input label="Code" name="code" required minLength={2} maxLength={10} pattern="[A-Za-z0-9]+" hint="2–10 letters or digits; cannot be changed later" error={errors.code} />}
        <Select label="Type" name="type" defaultValue={existing?.type ?? "hospital"} error={errors.type}>
          <EnumOptions values={FACILITY_TYPES} />
        </Select>
        <Input label="Phone" name="phone" defaultValue={existing?.phone ?? ""} error={errors.phone} />
        <Input label="Email" name="email" type="email" defaultValue={existing?.email ?? ""} error={errors.email} />
        <Input label="Address" name="address" maxLength={1000} defaultValue={existing?.address ?? ""} error={errors.address} className="sm:col-span-2" />
      </form>
    </Dialog>
  );
}

// ================================================================== Audit log

export function AuditAdmin() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const logs = useQuery({
    queryKey: ["audit", filters, page],
    queryFn: () => apiRequest<AuditLog[]>("/audit-logs", { query: { ...filters, page, page_size: 25 } }),
    placeholderData: keepPreviousData,
  });
  const verify = useQuery({ queryKey: ["audit", "verify"], queryFn: () => api<ChainVerify>("/audit-logs/verify"), enabled: false });
  return (
    <div>
      <PageHeader
        title="Audit log"
        crumbs={["Append-only, hash-chained record of every sensitive action"]}
        actions={
          <Button variant="secondary" loading={verify.isFetching} onClick={() => verify.refetch()}>
            <ShieldCheck className="size-4" /> Verify chain
          </Button>
        }
      />
      {verify.data && (
        <div className={cx("mb-4 flex items-center gap-3 rounded-2xl p-4 text-sm", verify.data.valid ? "bg-teal-50 text-teal-800" : "bg-danger-100 text-danger")}>
          {verify.data.valid ? <ShieldCheck className="size-5" /> : <TriangleAlert className="size-5" />}
          {verify.data.valid
            ? `Chain intact: ${verify.data.entries_checked} entries verified.`
            : `Chain broken at entry #${verify.data.first_invalid_seq} (${verify.data.entries_checked} checked).`}
        </div>
      )}
      <Card className="mb-4 p-4">
        <form
          className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formObject(new FormData(e.currentTarget));
            const next: Record<string, string> = {};
            for (const [k, v] of Object.entries(f)) if (v.trim()) next[k] = v.trim();
            if (next.date_from) next.date_from = new Date(`${next.date_from}T00:00`).toISOString();
            if (next.date_to) next.date_to = new Date(`${next.date_to}T23:59:59`).toISOString();
            setFilters(next);
            setPage(1);
          }}
        >
          <Input label="Action" name="action" placeholder="patient.read" pattern="[a-z_.]+" />
          <Input label="Resource type" name="resource_type" placeholder="patient" pattern="[a-z_]+" />
          <Input label="Actor ID" name="actor_id" placeholder="24-char id" minLength={24} maxLength={24} />
          <Select label="Outcome" name="status">
            <option value="">Any</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
          </Select>
          <Input label="From" name="date_from" type="date" />
          <Input label="To" name="date_to" type="date" />
          <div className="flex gap-2 sm:col-span-3 lg:col-span-6">
            <Button type="submit" variant="teal">
              Apply filters
            </Button>
            <Button type="reset" variant="ghost" onClick={() => (setFilters({}), setPage(1))}>
              Clear
            </Button>
          </div>
        </form>
      </Card>
      <Card>
        {logs.error ? (
          <ErrorState error={logs.error} />
        ) : logs.isLoading ? (
          <Skeleton className="m-5 h-48" />
        ) : !logs.data?.data.length ? (
          <EmptyState title="No entries match" icon={<ScrollText className="size-5" />} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="md:max-lg:hidden">#</Th>
                  <Th>Time</Th>
                  <Th>Action</Th>
                  <Th>Actor</Th>
                  <Th>Resource</Th>
                  <Th>Outcome</Th>
                </tr>
              </thead>
              <tbody>
                {logs.data.data.map((e) => (
                  <Fragment key={e.id}>
                    <tr className="cursor-pointer hover:bg-teal-50/60" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                      <Td label="Entry" className="font-mono text-xs text-ink-muted md:max-lg:hidden">{e.seq}</Td>
                      <Td label="Time" className="whitespace-nowrap">{fmtDateTime(e.timestamp)}</Td>
                      <Td label="Action" className="font-mono text-xs">{e.action}</Td>
                      <Td label="Actor">
                        {e.actor_role ? humanize(e.actor_role) : "—"}
                        {/* Long ids only where there is room; they are always in the expanded row. */}
                        {e.actor_id && <span className="hidden font-mono text-[10px] text-ink-faint xl:block">{e.actor_id}</span>}
                      </Td>
                      <Td label="Resource">
                        {e.resource_type ?? "—"}
                        {e.resource_id && <span className="hidden max-w-48 truncate font-mono text-[10px] text-ink-faint xl:block">{e.resource_id}</span>}
                      </Td>
                      <Td label="Outcome">
                        <StatusPill status={e.status} />
                      </Td>
                    </tr>
                    {open === e.id && (
                      <tr className="bg-mist/50">
                        <td colSpan={6} className="px-5 py-4">
                          <dl className="grid gap-2 text-xs sm:grid-cols-2">
                            {e.actor_id && <Row k="Actor ID" v={e.actor_id} mono />}
                            {e.resource_id && <Row k="Resource ID" v={e.resource_id} mono />}
                            {e.reason && <Row k="Reason" v={e.reason} />}
                            {e.request_id && <Row k="Request ID" v={e.request_id} mono />}
                            {e.ip && <Row k="IP" v={e.ip} mono />}
                            {e.user_agent && <Row k="User agent" v={e.user_agent} />}
                            <Row k="Hash" v={e.hash} mono />
                            <Row k="Previous hash" v={e.prev_hash} mono />
                            {e.details && <Row k="Details" v={JSON.stringify(e.details)} mono />}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </Table>
            <Pagination meta={logs.data.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-faint">{k}</dt>
      <dd className={cx("break-all text-ink", mono && "font-mono text-[11px]")}>{v}</dd>
    </div>
  );
}
