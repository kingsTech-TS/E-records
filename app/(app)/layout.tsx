import { Providers } from "@/components/providers";
import { AppShell } from "@/components/shell";

/**
 * Authenticated area. The proxy (proxy.ts) guarantees a session before any of these routes render;
 * the backend enforces every permission. The shell itself is static, so it prerenders.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Providers>
      <AppShell>{children}</AppShell>
    </Providers>
  );
}
