"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";
import { api } from "./api/client";
import { can, type Permission } from "./permissions";
import type { Facility, Me, Patient, StaffEntry } from "./types";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("/auth/me"),
    staleTime: 5 * 60_000,
  });
}

export function useCan() {
  const { data } = useMe();
  return (p: Permission) => can(data?.permissions, p);
}

export function useFacility(id: string | null | undefined) {
  return useQuery({
    queryKey: ["facility", id],
    queryFn: () => api<Facility>(`/facilities/${id}`),
    enabled: !!id,
    staleTime: 30 * 60_000,
  });
}

/** Staff names for the user's facility (GET /users/directory). */
export function useStaff(role?: string) {
  const q = useQuery({
    queryKey: ["staff", role ?? "all"],
    queryFn: () => api<StaffEntry[]>("/users/directory", { query: { role, page_size: 100 } }),
    staleTime: 10 * 60_000,
  });
  const byId = useMemo(() => new Map((q.data ?? []).map((s) => [s.id, s])), [q.data]);
  return { ...q, list: q.data ?? [], byId, name: (id: string | null | undefined) => (id ? byId.get(id)?.full_name : undefined) };
}

/**
 * Resolves patient IDs to records. One list call covers the usual case; any ID not in it is fetched
 * individually (each GET /patients/{id} is an audited read, so the list call comes first).
 */
export function usePatientLookup(ids: Array<string | null | undefined>, enabled = true) {
  const unique = useMemo(() => Array.from(new Set(ids.filter(Boolean) as string[])).sort(), [ids]);
  const list = useQuery({
    queryKey: ["patients", "lookup"],
    queryFn: () => api<Patient[]>("/patients", { query: { page_size: 100, sort: "last_name" } }),
    enabled: enabled && unique.length > 0,
    staleTime: 5 * 60_000,
  });
  const known = useMemo(() => new Map((list.data ?? []).map((p) => [p.id, p])), [list.data]);
  const missing = list.isSuccess ? unique.filter((id) => !known.has(id)) : [];
  const singles = useQueries({
    queries: missing.map((id) => ({
      queryKey: ["patient", id],
      queryFn: () => api<Patient>(`/patients/${id}`),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const map = new Map(known);
  singles.forEach((s, i) => {
    if (s.data) map.set(missing[i], s.data);
  });
  return { map, isLoading: list.isLoading, get: (id: string | null | undefined) => (id ? map.get(id) : undefined) };
}

// ------------------------------------------------------------------ clock

/**
 * The current time, rounded to the minute and refreshed every 30 s. Reading the time through an
 * external store keeps render pure (no Date.now() in render bodies).
 */
let clock = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const minute = () => Math.floor(Date.now() / 60_000) * 60_000;

function subscribeClock(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(() => {
      const next = minute();
      if (next !== clock) {
        clock = next;
        listeners.forEach((l) => l());
      }
    }, 30_000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function readClock() {
  if (!clock) clock = minute();
  return clock;
}

export function useNow(): number {
  return useSyncExternalStore(subscribeClock, readClock, minute);
}
