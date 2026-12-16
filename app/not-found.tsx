import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-6xl font-bold text-teal">404</p>
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="max-w-sm text-sm text-ink-muted">The page doesn&apos;t exist, or you followed an old link.</p>
      <Link href="/dashboard" className="mt-2 rounded-full bg-amber px-5 py-2.5 text-sm font-medium text-ink hover:bg-amber-600">
        Go to dashboard
      </Link>
    </div>
  );
}
