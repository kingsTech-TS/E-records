"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { useCan, useMe, usePatientLookup, useStaff } from "@/lib/hooks";
import type { LabOrder } from "@/lib/types";
import { Board } from "./charts";
import { LAB_COLUMNS, LabOrderCard, NewLabOrderDialog, ResultDialog, sortByPriority, SubmitResultDialog } from "./lab";
import { Button, ErrorState, PageHeader, Skeleton, Tabs } from "./ui";

export function LabPage() {
  const can = useCan();
  const { data: me } = useMe();
  const staff = useStaff();
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [orderOpen, setOrderOpen] = useState(false);
  const [submitFor, setSubmitFor] = useState<LabOrder | null>(null);
  const [viewFor, setViewFor] = useState<LabOrder | null>(null);
  const orders = useQuery({
    queryKey: ["lab-orders", "board", scope],
    queryFn: () => api<LabOrder[]>("/lab-orders", { query: { page_size: 100, mine: scope === "mine" || undefined } }),
  });
  const patients = usePatientLookup((orders.data ?? []).map((o) => o.patient_id));
  const isTech = me?.role === "lab_technician";

  return (
    <div>
      <PageHeader
        title="Laboratory"
        crumbs={[isTech ? "Facility work queue · STAT first" : "Orders you requested"]}
        actions={
          <>
            {isTech && (
              <Tabs
                tabs={[
                  { id: "all", label: "All orders" },
                  { id: "mine", label: "Assigned to me" },
                ]}
                value={scope}
                onChange={setScope}
              />
            )}
            {can("lab_orders:create") && (
              <Button variant="primary" onClick={() => setOrderOpen(true)}>
                <Plus className="size-4" /> New lab order
              </Button>
            )}
          </>
        }
      />
      {orders.error ? (
        <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
      ) : (
        <Board
          columns={LAB_COLUMNS.map((c) => {
            const items = (orders.data ?? []).filter((o) => o.status === c.key).sort(sortByPriority);
            return {
              key: c.key,
              title: c.title,
              accent: c.accent,
              count: orders.isLoading ? undefined : items.length,
              children: orders.isLoading ? (
                <Skeleton className="h-40 rounded-[var(--radius-card)]" />
              ) : items.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line py-6 text-center text-xs text-ink-faint">Empty</p>
              ) : (
                items.map((o) => (
                  <LabOrderCard
                    key={o.id}
                    order={o}
                    patient={patients.get(o.patient_id)}
                    requesterName={staff.name(o.requested_by)}
                    assigneeName={staff.name(o.assigned_to)}
                    onSubmitResult={setSubmitFor}
                    onViewResult={setViewFor}
                  />
                ))
              ),
            };
          })}
        />
      )}
      <NewLabOrderDialog open={orderOpen} onClose={() => setOrderOpen(false)} />
      <SubmitResultDialog order={submitFor} onClose={() => setSubmitFor(null)} patient={submitFor ? patients.get(submitFor.patient_id) : undefined} />
      <ResultDialog resultId={viewFor?.result_id ?? null} onClose={() => setViewFor(null)} title={viewFor ? `${viewFor.test_name} result` : undefined} />
    </div>
  );
}
