import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard";
import { PageSkeleton } from "@/components/page-skeleton";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  // The dashboard depends on the current time, so it renders at request time inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
