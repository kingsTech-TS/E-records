"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Filter, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { age, fmtDate, humanize, patientName } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import { GENDERS, type Patient } from "@/lib/types";
import { PATIENT_SEARCH_KEY } from "../shell";
import { Avatar, Button, Card, EmptyState, EnumOptions, ErrorState, Input, PageHeader, Pagination, Select, Skeleton, StatusPill, Table, Td, Th } from "../ui";

type Criteria = {
  q?: string;
  patient_number?: string;
  national_id?: string;
  phone?: string;
  dob_from?: string;
  dob_to?: string;
  gender?: string;
  status?: string;
  sort: string;
};

function clean(c: Criteria): Record<string, string> {
  return Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== "")) as Record<string, string>;
}

export function PatientList() {
  const can = useCan();
  const router = useRouter();
  const [criteria, setCriteria] = useState<Criteria>({ sort: "last_name", status: "active" });
  const [page, setPage] = useState(1);
  const [advanced, setAdvanced] = useState(false);

  // Pick up a search started from the header box (passed via sessionStorage so it never hits the URL).
  useEffect(() => {
    const take = () => {
      const q = sessionStorage.getItem(PATIENT_SEARCH_KEY);
      if (q) {
        sessionStorage.removeItem(PATIENT_SEARCH_KEY);
        setCriteria((c) => ({ ...c, q, status: "" }));
        setPage(1);
      }
    };
    take();
    window.addEventListener("semr:patient-search", take);
    return () => window.removeEventListener("semr:patient-search", take);
  }, []);

  const body = clean(criteria);
  const query = useQuery({
    queryKey: ["patients", "search", body, page],
    queryFn: () => apiRequest<Patient[]>("/patients/search", { body: { ...body, page, page_size: 20 } }),
    placeholderData: keepPreviousData,
  });

  function apply(form: FormData) {
    const next: Criteria = { sort: String(form.get("sort") || "last_name") };
    for (const k of ["q", "patient_number", "national_id", "phone", "dob_from", "dob_to", "gender", "status"] as const) {
      const v = String(form.get(k) ?? "").trim();
      if (v) next[k] = v;
    }
    setCriteria(next);
    setPage(1);
  }

  const rows = query.data?.data ?? [];
  return (
    <div>
      <PageHeader
        title="Patients"
        crumbs={["Search by name, patient number or identifiers"]}
        actions={
          can("patients:create") && (
            <Link href="/patients/new">
              <Button variant="primary">
                <UserPlus className="size-4" /> Register patient
              </Button>
            </Link>
          )
        }
      />
      <Card className="mb-6 p-5">
        <form
          key={JSON.stringify(criteria)}
          onSubmit={(e) => {
            e.preventDefault();
            apply(new FormData(e.currentTarget));
          }}
          className="space-y-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
              <Input name="q" defaultValue={criteria.q} placeholder="Name (at least 2 characters)…" minLength={2} maxLength={100} className="pl-9" aria-label="Name" />
            </div>
            <Select name="status" defaultValue={criteria.status ?? ""} aria-label="Status" className="sm:w-40">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="deceased">Deceased</option>
            </Select>
            <Select name="sort" defaultValue={criteria.sort} aria-label="Sort by" className="sm:w-44">
              <option value="last_name">Sort: last name</option>
              <option value="created_at">Sort: newest</option>
              <option value="patient_number">Sort: patient no.</option>
              <option value="date_of_birth">Sort: date of birth</option>
            </Select>
            <Button type="button" variant="ghost" onClick={() => setAdvanced((a) => !a)} aria-expanded={advanced}>
              <Filter className="size-4" /> More
            </Button>
            <Button type="submit" variant="teal">
              Search
            </Button>
          </div>
          {advanced && (
            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
              <Input label="Patient number" name="patient_number" defaultValue={criteria.patient_number} maxLength={40} />
              <Input label="National ID" name="national_id" defaultValue={criteria.national_id} maxLength={30} />
              <Input label="Phone" name="phone" defaultValue={criteria.phone} maxLength={20} />
              <Select label="Gender" name="gender" defaultValue={criteria.gender ?? ""}>
                <EnumOptions values={GENDERS} placeholder="Any" />
              </Select>
              <Input label="Born from" name="dob_from" type="date" defaultValue={criteria.dob_from} />
              <Input label="Born to" name="dob_to" type="date" defaultValue={criteria.dob_to} />
            </div>
          )}
        </form>
      </Card>

      <Card>
        {query.error ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="No patients found" hint="Try a different name, or clear the filters." icon={<Users className="size-5" />} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Patient</Th>
                  <Th>Date of birth</Th>
                  <Th>Gender</Th>
                  <Th>Phone</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} onClick={() => router.push(`/patients/${p.id}`)} className="cursor-pointer transition-colors hover:bg-teal-50/60">
                    <Td>
                      <Link href={`/patients/${p.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <Avatar name={patientName(p)} />
                        <span className="leading-tight">
                          <span className="block font-medium text-ink">{patientName(p)}</span>
                          <span className="block font-mono text-[11px] text-ink-muted">{p.patient_number}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td label="Date of birth">
                      {fmtDate(p.date_of_birth)} <span className="text-ink-faint">· {age(p.date_of_birth)} y</span>
                    </Td>
                    <Td label="Gender">{humanize(p.gender)}</Td>
                    <Td label="Phone">{"phone" in p ? p.phone ?? "—" : "—"}</Td>
                    <Td label="Status">
                      <StatusPill status={p.status} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination meta={query.data?.meta} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

