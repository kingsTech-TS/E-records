"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/envelope";
import { fmtBytes, fmtDateTime, humanize } from "@/lib/format";
import { useCan, useMe } from "@/lib/hooks";
import type { Attachment, AttachmentType, Role, SignedUrl } from "@/lib/types";
import { useToast } from "./toast";
import { Button, EmptyState, ErrorState, Input, Spinner } from "./ui";

/** Mirrors the backend's upload rules (app/services/uploads.py). */
const UPLOAD_ROLES: Record<AttachmentType, Role[]> = {
  patient_photo: ["receptionist", "nurse", "doctor"],
  medical_document: ["doctor", "nurse"],
  lab_attachment: ["lab_technician"],
};
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";

function uploadError(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.status === 503) return "File storage is not configured on the server, so uploads are unavailable.";
  if (e.status === 413) return "The file is too large (photos up to 5 MB, documents up to 10 MB).";
  if (e.status === 415) return "This file type isn't allowed. Use PDF, PNG, JPEG or WebP.";
  return null;
}

/**
 * Attachments for a patient (documents) or for one lab result (labResultId = record group id).
 * Downloads use a 5-minute signed URL fetched on click and opened immediately, never stored.
 */
export function AttachmentList({ patientId, labResultId, ownerId }: { patientId: string; labResultId?: string; ownerId?: string }) {
  const can = useCan();
  const { data: me } = useMe();
  const toast = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [description, setDescription] = useState("");
  const type: AttachmentType = labResultId ? "lab_attachment" : "medical_document";
  const list = useQuery({
    queryKey: ["uploads", patientId],
    queryFn: () => api<Attachment[]>("/uploads", { query: { patient_id: patientId, page_size: 100 } }),
  });
  const items = (list.data ?? []).filter((a) =>
    labResultId ? a.owner_type === "lab_attachment" && (a.owner_id === labResultId || a.owner_id === ownerId) : a.owner_type !== "lab_attachment",
  );
  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      if (description.trim()) form.append("description", description.trim());
      const path = labResultId ? `/uploads/lab-results/${labResultId}/attachments` : `/uploads/patients/${patientId}/documents`;
      return api<Attachment>(path, { method: "POST", form });
    },
    onSuccess: () => {
      toast.success("File uploaded.");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["uploads", patientId] });
    },
    onError: (e) => toast.error(uploadError(e) ?? e),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/uploads/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("File deleted.");
      qc.invalidateQueries({ queryKey: ["uploads", patientId] });
    },
    onError: (e) => toast.error(e),
  });
  async function download(id: string) {
    try {
      const { url } = await api<SignedUrl>(`/uploads/${id}/url`);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast.error(uploadError(e) ?? e);
    }
  }
  const canUpload = can("uploads:create") && !!me && UPLOAD_ROLES[type].includes(me.role);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Paperclip className="size-4 text-teal" /> {labResultId ? "Attachments" : "Documents"}
        </h3>
      </div>
      {list.isLoading && <Spinner />}
      {list.error && <ErrorState error={list.error} compact />}
      {list.data && items.length === 0 && <EmptyState title="No files yet" icon={<FileText className="size-5" />} />}
      <ul className="divide-y divide-line">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-3 py-2.5">
            <span className="rounded-lg bg-teal-50 p-2 text-teal">{a.content_type.startsWith("image/") ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}</span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm">{a.description || humanize(a.owner_type)}</p>
              <p className="text-[11px] text-ink-muted">
                {a.content_type.split("/")[1]?.toUpperCase()} · {fmtBytes(a.bytes)} · {fmtDateTime(a.created_at)}
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => download(a.id)} aria-label="Download">
              <Download className="size-4" />
            </Button>
            {can("uploads:delete") && (
              <Button
                size="sm"
                variant="ghost"
                className="text-danger hover:text-danger"
                loading={remove.isPending && remove.variables === a.id}
                onClick={() => confirm("Delete this file? This cannot be undone.") && remove.mutate(a.id)}
                aria-label="Delete"
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canUpload && (
        <div className="mt-3 flex flex-col gap-2 rounded-xl bg-mist/60 p-3 sm:flex-row sm:items-end">
          <Input
            label="Description (optional)"
            value={description}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
            className="bg-surface"
          />
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = "";
            }}
          />
          <Button variant="secondary" loading={upload.isPending} onClick={() => fileRef.current?.click()} className="shrink-0">
            <Upload className="size-4" /> Upload file
          </Button>
        </div>
      )}
    </div>
  );
}

/** Patient photo uploader (receptionist, nurse, doctor). */
export function PhotoUploadButton({ patientId }: { patientId: string }) {
  const { data: me } = useMe();
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<Attachment>(`/uploads/patients/${patientId}/photo`, { method: "POST", form });
    },
    onSuccess: () => {
      toast.success("Photo updated.");
      qc.invalidateQueries({ queryKey: ["patient", patientId] });
    },
    onError: (e) => toast.error(uploadError(e) ?? e),
  });
  if (!me || !can("uploads:create") || !UPLOAD_ROLES.patient_photo.includes(me.role)) return null;
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload.mutate(f);
          e.target.value = "";
        }}
      />
      <Button size="sm" variant="ghost" loading={upload.isPending} onClick={() => ref.current?.click()}>
        <ImageIcon className="size-4" /> Photo
      </Button>
    </>
  );
}
