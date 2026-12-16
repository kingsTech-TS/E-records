/** Permission strings from E-records-BD/app/authz/permissions.py (see docs/ROLES.md). */
export type Permission =
  | "users:manage"
  | "facilities:manage"
  | "facilities:read"
  | "audit:read"
  | "patients:create"
  | "patients:read_demographics"
  | "patients:update_demographics"
  | "patients:archive"
  | "patients:read_history"
  | "patients:assign_care_team"
  | "clinical:create"
  | "clinical:read"
  | "clinical:amend"
  | "vitals:create"
  | "vitals:read"
  | "vitals:correct"
  | "prescriptions:create"
  | "prescriptions:read"
  | "prescriptions:discontinue"
  | "lab_orders:create"
  | "lab_orders:read"
  | "lab_orders:process"
  | "lab_orders:cancel"
  | "lab_results:submit"
  | "lab_results:read"
  | "lab_results:correct"
  | "appointments:manage"
  | "appointments:read"
  | "appointments:update_status"
  | "uploads:create"
  | "uploads:read"
  | "uploads:delete";

export type NavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "patients" | "appointments" | "lab" | "users" | "facilities" | "audit" | "account";
  /** Shown when the user has ANY of these (empty = everyone). */
  anyOf: Permission[];
  /** Also limited to these roles, where the backend narrows an endpoint by role. */
  roles?: readonly string[];
  section: "main" | "admin" | "account";
};

/** GET /lab-orders without patient_id is allowed for doctors (their own orders) and lab technicians only. */
export const LAB_QUEUE_ROLES = ["doctor", "lab_technician"] as const;

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", anyOf: [], section: "main" },
  { href: "/patients", label: "Patients", icon: "patients", anyOf: ["patients:read_demographics"], section: "main" },
  { href: "/appointments", label: "Appointments", icon: "appointments", anyOf: ["appointments:read"], section: "main" },
  { href: "/lab", label: "Laboratory", icon: "lab", anyOf: ["lab_orders:read"], roles: LAB_QUEUE_ROLES, section: "main" },
  { href: "/admin/users", label: "Users", icon: "users", anyOf: ["users:manage"], section: "admin" },
  { href: "/admin/facilities", label: "Facilities", icon: "facilities", anyOf: ["facilities:manage"], section: "admin" },
  { href: "/admin/audit", label: "Audit log", icon: "audit", anyOf: ["audit:read"], section: "admin" },
  { href: "/account", label: "Account", icon: "account", anyOf: [], section: "account" },
];

export function can(perms: readonly string[] | undefined, p: Permission): boolean {
  return !!perms?.includes(p);
}

export function navAllowed(me: { permissions: readonly string[]; role: string } | undefined, item: Pick<NavItem, "anyOf" | "roles">): boolean {
  if (!canAny(me?.permissions, item.anyOf)) return false;
  return !item.roles || (!!me && item.roles.includes(me.role));
}

export function canAny(perms: readonly string[] | undefined, list: Permission[]): boolean {
  return list.length === 0 || list.some((p) => can(perms, p));
}
