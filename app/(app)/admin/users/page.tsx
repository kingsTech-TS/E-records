import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { UsersAdmin } from "@/components/admin";

export const metadata: Metadata = { title: "Users" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={["users:manage"]}>
        <UsersAdmin />
      </RequirePermission>
    </Suspense>
  );
}
