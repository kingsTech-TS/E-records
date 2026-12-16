"use client";

import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { fmtDate, patientName } from "@/lib/format";
import type { Patient } from "@/lib/types";
import { Avatar, Field, Spinner } from "./ui";

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Search-as-you-type patient selector. The query goes in a POST body, never the URL. */
export function PatientPicker({
  value,
  onChange,
  label = "Patient",
  error,
  required,
}: {
  value: Patient | null;
  onChange: (p: Patient | null) => void;
  label?: string;
  error?: string;
  required?: boolean;
}) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim());
  const search = useQuery({
    queryKey: ["patients", "picker", dq],
    queryFn: () => api<Patient[]>("/patients/search", { body: { q: dq, page_size: 8, status: "active" } }),
    enabled: dq.length >= 2 && !value,
  });

  if (value) {
    return (
      <Field label={label} required={required} error={error}>
        <div className="flex items-center gap-3 rounded-xl border border-teal/30 bg-teal-50 px-3 py-2">
          <Avatar name={patientName(value)} size="sm" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium">{patientName(value)}</p>
            <p className="text-[11px] text-ink-muted">
              {value.patient_number} · DOB {fmtDate(value.date_of_birth)}
            </p>
          </div>
          <button type="button" onClick={() => onChange(null)} className="rounded-full p-1 text-ink-muted hover:bg-white" aria-label="Clear patient">
            <X className="size-4" />
          </button>
        </div>
      </Field>
    );
  }

  return (
    <Field label={label} required={required} error={error}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type a name or patient number…"
          aria-label="Search patients"
          className="h-10 w-full rounded-xl border border-line bg-mist/60 pr-9 pl-9 text-sm focus:border-teal focus:bg-surface focus:outline-none"
        />
        {search.isFetching && <Spinner className="absolute top-2.5 right-3 size-4" />}
        {dq.length >= 2 && search.data && (
          <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl bg-surface py-1 shadow-[var(--shadow-pop)] ring-1 ring-line">
            {search.data.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">No matching active patients.</li>}
            {search.data.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(p);
                    setQ("");
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-mist"
                >
                  <Avatar name={patientName(p)} size="sm" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-sm">{patientName(p)}</span>
                    <span className="block text-[11px] text-ink-muted">
                      {p.patient_number} · DOB {fmtDate(p.date_of_birth)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
