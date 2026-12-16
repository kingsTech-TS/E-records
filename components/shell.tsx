"use client";

import {
  Building2,
  CalendarClock,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Search,
  UserCog,
  UserRound,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { logoutAction } from "@/lib/auth-actions";
import { humanize } from "@/lib/format";
import { useFacility, useMe } from "@/lib/hooks";
import { LogoMark } from "./logo";
import { canAny, NAV, navAllowed, type NavItem } from "@/lib/permissions";
import { Avatar, cx, Skeleton } from "./ui";

const ICONS: Record<NavItem["icon"], typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  patients: Users,
  appointments: CalendarClock,
  lab: FlaskConical,
  users: UserCog,
  facilities: Building2,
  audit: ScrollText,
  account: UserRound,
};

export const PATIENT_SEARCH_KEY = "semr.patientSearch";

function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="SEMRMS home">
      <LogoMark />
      <span className="leading-tight">
        <span className="block text-sm font-bold tracking-tight text-ink">SEMRMS</span>
        <span className="block text-[10px] text-ink-muted">Medical records</span>
      </span>
    </Link>
  );
}

function NavSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: me, isLoading } = useMe();
  const items = NAV.filter((n) => navAllowed(me, n));
  const sections: Array<[NavItem["section"], string | null]> = [
    ["main", null],
    ["admin", "Administration"],
    ["account", null],
  ];
  return (
    <nav className="flex flex-col gap-6" aria-label="Main">
      {isLoading
        ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)
        : sections.map(([sec, heading]) => {
            const list = items.filter((i) => i.section === sec);
            if (!list.length) return null;
            return (
              <div key={sec} className={cx(sec === "account" && "mt-auto")}>
                {heading && <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.12em] text-ink-faint uppercase">{heading}</p>}
                <ul className="flex flex-col gap-1">
                  {list.map((item) => {
                    const Icon = ICONS[item.icon];
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onNavigate}
                          aria-current={active ? "page" : undefined}
                          className={cx(
                            "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors",
                            active ? "bg-teal-50 text-teal" : "text-ink-muted hover:bg-mist/70 hover:text-teal",
                          )}
                        >
                          {active && <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-teal" />}
                          <Icon className={cx("size-[18px]", active ? "text-teal" : "text-ink-faint")} />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
    </nav>
  );
}

function Breadcrumb() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const nav = NAV.find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
  const first = nav?.label ?? humanize(parts[0] ?? "dashboard");
  const rest = nav ? pathname.slice(nav.href.length).split("/").filter(Boolean) : parts.slice(1);
  const second =
    rest.length > 0 ? (rest[0] === "new" ? "New" : "Details") : nav?.href === "/dashboard" ? "Today" : null;
  return (
    <p className="truncate text-sm text-ink-muted">
      <span className="font-medium text-ink">{first}</span>
      {second && (
        <>
          <span className="mx-2 text-ink-faint">›</span>
          {second}
        </>
      )}
    </p>
  );
}

function HeaderSearch() {
  const { data: me } = useMe();
  const router = useRouter();
  const [q, setQ] = useState("");
  if (!canAny(me?.permissions, ["patients:read_demographics"])) return null;
  return (
    <form
      role="search"
      className="relative hidden md:block"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim().length < 2) return;
        // Identifiers stay out of URLs: hand the query over in sessionStorage, not ?q=.
        sessionStorage.setItem(PATIENT_SEARCH_KEY, q.trim());
        setQ("");
        router.push("/patients");
        window.dispatchEvent(new Event("semr:patient-search"));
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search patients…"
        aria-label="Search patients"
        className="h-9 w-56 rounded-full border border-line bg-mist/60 pr-3 pl-9 text-sm placeholder:text-ink-faint focus:border-teal focus:bg-surface focus:outline-none lg:w-72"
      />
    </form>
  );
}

function UserMenu() {
  const { data: me } = useMe();
  const { data: facility } = useFacility(me?.facility_id);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  if (!me) return <Skeleton className="h-9 w-36 rounded-full" />;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 rounded-full py-1 pr-3 pl-1 hover:bg-mist/70"
      >
        <Avatar name={me.full_name} />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-semibold text-ink">{me.full_name}</span>
          <span className="block text-[11px] text-ink-muted">
            {humanize(me.role)}
            {facility ? ` · ${facility.name}` : ""}
          </span>
        </span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-2xl bg-surface py-1 shadow-[var(--shadow-pop)] ring-1 ring-line">
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-mist">
            <UserRound className="size-4 text-ink-muted" /> Account & security
          </Link>
          <form action={logoutAction}>
            <button role="menuitem" type="submit" className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-danger hover:bg-danger-100/60">
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="min-h-screen p-0 lg:p-5">
      <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col overflow-hidden bg-surface lg:min-h-[calc(100vh-2.5rem)] lg:rounded-[28px] lg:shadow-[var(--shadow-card)]">
        {/* Top bar */}
        <header className="flex h-16 shrink-0 items-center gap-4 border-b border-line/70 px-4 sm:px-6">
          <button className="rounded-lg p-2 text-ink hover:bg-mist lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="hidden w-52 shrink-0 lg:block">
            <Logo />
          </div>
          <div className="min-w-0 flex-1">
            {/* usePathname() is request data on dynamic routes, so it streams in behind Suspense. */}
            <Suspense fallback={<Skeleton className="h-4 w-40" />}>
              <Breadcrumb />
            </Suspense>
          </div>
          <HeaderSearch />
          <UserMenu />
        </header>

        <div className="flex min-h-0 flex-1">
          {/* Sidebar */}
          <aside className="hidden w-60 shrink-0 flex-col border-r border-line/70 px-4 py-6 lg:flex">
            <Suspense fallback={<NavSkeleton />}>
              <Sidebar />
            </Suspense>
          </aside>

          {/* Mobile drawer */}
          {drawer && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawer(false)} />
              <aside className="absolute inset-y-0 left-0 flex w-72 flex-col gap-6 bg-surface p-5 shadow-[var(--shadow-pop)]">
                <div className="flex items-center justify-between">
                  <Logo />
                  <button onClick={() => setDrawer(false)} className="rounded-lg p-2 hover:bg-mist" aria-label="Close menu">
                    <X className="size-5" />
                  </button>
                </div>
                <Suspense fallback={<NavSkeleton />}>
                  <Sidebar onNavigate={() => setDrawer(false)} />
                </Suspense>
              </aside>
            </div>
          )}

          <main id="main" className="min-w-0 flex-1 bg-mist/70 p-4 sm:p-6 lg:rounded-tl-[24px] xl:p-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
