"use client";

import { Button, Card, EmptyState } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto max-w-lg">
      <EmptyState
        title="Something went wrong on this page"
        hint={error.digest ? `Reference: ${error.digest}` : "Try again, or go back to the dashboard."}
        action={
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
        }
      />
    </Card>
  );
}
