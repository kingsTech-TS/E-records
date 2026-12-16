import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { RequirePermission } from "@/components/require-permission";
import { AccountPage } from "@/components/account";

export const metadata: Metadata = { title: "Account" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequirePermission anyOf={[]}>
        <AccountPage />
      </RequirePermission>
    </Suspense>
  );
}
