"use client";

import { useState } from "react";
import { Button, Dialog, Textarea } from "./ui";

/** Many backend actions (cancel, amend, archive, discontinue…) require a 5–500 character reason. */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Confirm",
  danger,
  loading,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const tooShort = reason.trim().length < 5;
  return (
    <Dialog
      open={open}
      onClose={() => {
        setReason("");
        onClose();
      }}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Back
          </Button>
          <Button variant={danger ? "danger" : "primary"} disabled={tooShort} loading={loading} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description && <p className="mb-4 text-sm text-ink-muted">{description}</p>}
      <Textarea
        label="Reason"
        required
        autoFocus
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        hint="At least 5 characters. This is recorded in the audit log."
      />
    </Dialog>
  );
}
