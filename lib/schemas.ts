import { z } from "zod";
import { GENDERS } from "./types";

/**
 * Client-side validation mirroring the backend's Pydantic constraints (app/schemas/*). The backend stays
 * authoritative; these give instant feedback and keep requests within the strict input rules (422 on extras).
 */

const opt = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v), s.optional());

export const personName = z
  .string()
  .trim()
  .min(1, "Required")
  .max(100)
  .regex(/^\p{L}+(?:[ '.\-]\p{L}+)*\.?$/u, "Letters only (spaces, apostrophes, hyphens and dots allowed)");
export const phone = z.string().regex(/^\+?[0-9][0-9\s\-()]{6,19}$/, "Enter a valid phone number, e.g. +1 555 0100");
const shortText = z.string().min(1).max(200);

export const patientSchema = z
  .object({
    first_name: personName,
    middle_name: opt(personName),
    last_name: personName,
    date_of_birth: z
      .string()
      .min(1, "Required")
      .refine((v) => new Date(v) <= new Date(), "Date of birth cannot be in the future")
      .refine((v) => new Date(v).getFullYear() >= 1900, "Enter a realistic date of birth"),
    gender: z.enum(GENDERS, { message: "Choose a gender" }),
    national_id: opt(z.string().min(4, "At least 4 characters").max(30).regex(/^[A-Za-z0-9\-\s]+$/, "Letters, digits, spaces and hyphens only")),
    phone: opt(phone),
    email: opt(z.email("Enter a valid email")),
    insurance_number: opt(z.string().min(3).max(40).regex(/^[A-Za-z0-9\-/\s]+$/, "Letters, digits, spaces, / and - only")),
    "address.line1": opt(shortText),
    "address.line2": opt(shortText),
    "address.city": opt(shortText),
    "address.region": opt(shortText),
    "address.postal_code": opt(z.string().max(20)),
    "address.country": opt(shortText),
    "next_of_kin.name": opt(shortText),
    "next_of_kin.relationship": opt(z.string().min(2).max(50)),
    "next_of_kin.phone": opt(phone),
  })
  .superRefine((v, ctx) => {
    const anyAddress = ["address.line1", "address.line2", "address.city", "address.region", "address.postal_code", "address.country"].some(
      (k) => v[k as keyof typeof v],
    );
    if (anyAddress) {
      for (const k of ["address.line1", "address.city", "address.country"] as const) {
        if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: "Required when an address is given" });
      }
    }
    const anyKin = ["next_of_kin.name", "next_of_kin.relationship", "next_of_kin.phone"].some((k) => v[k as keyof typeof v]);
    if (anyKin) {
      for (const k of ["next_of_kin.name", "next_of_kin.relationship", "next_of_kin.phone"] as const) {
        if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: "Required for next of kin" });
      }
    }
  });

export type PatientFormValues = z.infer<typeof patientSchema>;

/** Flattened "address.city" keys → the nested body the API expects. */
export function nestPatient(v: PatientFormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const address: Record<string, unknown> = {};
  const kin: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (val === undefined) continue;
    if (k.startsWith("address.")) address[k.slice(8)] = val;
    else if (k.startsWith("next_of_kin.")) kin[k.slice(12)] = val;
    else out[k] = val;
  }
  if (Object.keys(address).length) out.address = address;
  if (Object.keys(kin).length) out.next_of_kin = kin;
  return out;
}

export function zodErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export const userCreateSchema = z.object({
  username: z.string().min(3, "At least 3 characters").max(50).regex(/^[A-Za-z0-9._\-]+$/, "Letters, digits, dot, underscore and hyphen only"),
  full_name: z.string().trim().min(2, "At least 2 characters").max(150),
  email: opt(z.email("Enter a valid email")),
  phone: opt(phone),
  password: z.string().min(12, "At least 12 characters").max(128),
  role: z.enum(["admin", "doctor", "nurse", "lab_technician", "receptionist"]),
  facility_id: opt(z.string().length(24)),
});
