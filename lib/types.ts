/** DTOs and enums mirrored from E-records-BD (app/models/enums.py, app/schemas/*). */

export const ROLES = ["admin", "doctor", "nurse", "lab_technician", "receptionist"] as const;
export type Role = (typeof ROLES)[number];

export const GENDERS = ["male", "female", "other", "unknown"] as const;
export type Gender = (typeof GENDERS)[number];
export type PatientStatus = "active" | "archived" | "deceased";
export const FACILITY_TYPES = ["hospital", "clinic", "health_center", "laboratory", "other"] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];
export const ENCOUNTER_TYPES = ["outpatient", "inpatient", "emergency", "follow_up", "telemedicine"] as const;
export type EncounterType = (typeof ENCOUNTER_TYPES)[number];
export const DIAGNOSIS_TYPES = ["primary", "secondary", "provisional", "differential"] as const;
export type DiagnosisType = (typeof DIAGNOSIS_TYPES)[number];
export type RecordStatus = "final" | "entered_in_error";
export type PrescriptionStatus = "active" | "discontinued" | "completed";
export const LAB_ORDER_STATUSES = ["requested", "in_progress", "completed", "cancelled"] as const;
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];
export const LAB_PRIORITIES = ["stat", "urgent", "routine"] as const;
export type LabPriority = (typeof LAB_PRIORITIES)[number];
export const RESULT_FLAGS = ["normal", "low", "high", "critical", "abnormal"] as const;
export type ResultFlag = (typeof RESULT_FLAGS)[number];
export const APPOINTMENT_STATUSES = ["scheduled", "checked_in", "completed", "cancelled", "no_show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type AttachmentType = "patient_photo" | "medical_document" | "lab_attachment";

export type Id = string;
export type ISODate = string;

export type User = {
  id: Id;
  username: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  facility_id: Id | null;
  is_active: boolean;
  locked_until: ISODate | null;
  last_login_at: ISODate | null;
  created_at: ISODate;
  updated_at: ISODate;
};

export type Me = User & { permissions: string[] };

export type StaffEntry = { id: Id; full_name: string; role: Role; facility_id: Id | null };

export type Facility = {
  id: Id;
  name: string;
  code: string;
  type: FacilityType;
  address: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  created_at: ISODate;
  updated_at: ISODate;
};

export type Address = {
  line1: string;
  line2?: string | null;
  city: string;
  region?: string | null;
  postal_code?: string | null;
  country: string;
};
export type NextOfKin = { name: string; relationship: string; phone: string };
export type CareTeamMember = { user_id: Id; role: Role; assigned_at: ISODate; assigned_by: Id | null };

type PatientBase = {
  id: Id;
  patient_number: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  date_of_birth: string;
  gender: Gender;
  status: PatientStatus;
  facility_id: Id;
};
export type PatientSummary = PatientBase & { view: "summary" };
type DemographicFields = {
  national_id: string | null;
  phone: string | null;
  email: string | null;
  address: Address | null;
  next_of_kin: NextOfKin | null;
  insurance_number: string | null;
  photo_attachment_id: Id | null;
  archived_reason: string | null;
  created_at: ISODate;
  updated_at: ISODate;
};
export type PatientDemographics = PatientBase & DemographicFields & { view: "demographics" };
export type PatientDetail = PatientBase & DemographicFields & { view: "detail"; care_team: CareTeamMember[] };
/** The backend picks the projection by role; narrow on `view`. */
export type Patient = PatientSummary | PatientDemographics | PatientDetail;

export type VersionInfo = {
  record_group_id: Id;
  version: number;
  is_current: boolean;
  supersedes: Id | null;
  superseded_by: Id | null;
  amendment_reason: string | null;
};

export type Diagnosis = { code: string | null; description: string; type: DiagnosisType };

export type ClinicalRecord = VersionInfo & {
  id: Id;
  patient_id: Id;
  facility_id: Id;
  author_id: Id;
  encounter_type: EncounterType;
  chief_complaint: string;
  symptoms: string[];
  observations: string | null;
  diagnoses: Diagnosis[];
  diagnosis_codes: string[];
  treatment_plan: string | null;
  notes: string | null;
  appointment_id: Id | null;
  status: RecordStatus;
  created_at: ISODate;
  updated_at: ISODate;
};

export type VitalSigns = VersionInfo & {
  id: Id;
  patient_id: Id;
  facility_id: Id;
  recorded_by: Id;
  recorded_at: ISODate;
  temperature_c: number | null;
  pulse_bpm: number | null;
  respiratory_rate: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  pain_score: number | null;
  notes: string | null;
  created_at: ISODate;
};

export type PrescriptionItem = {
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  route?: string | null;
  instructions?: string | null;
};

export type Prescription = {
  id: Id;
  patient_id: Id;
  facility_id: Id;
  prescriber_id: Id;
  clinical_record_id: Id | null;
  items: PrescriptionItem[];
  notes: string | null;
  status: PrescriptionStatus;
  prescribed_at: ISODate;
  discontinued_at: ISODate | null;
  discontinued_by: Id | null;
  discontinued_reason: string | null;
  created_at: ISODate;
  updated_at: ISODate;
};

export type LabOrder = {
  id: Id;
  patient_id: Id;
  facility_id: Id;
  requested_by: Id;
  assigned_to: Id | null;
  test_code: string;
  test_name: string;
  priority: LabPriority;
  specimen_type: string | null;
  clinical_notes: string | null;
  status: LabOrderStatus;
  result_id: Id | null;
  started_at: ISODate | null;
  completed_at: ISODate | null;
  cancelled_at: ISODate | null;
  cancelled_reason: string | null;
  created_at: ISODate;
  updated_at: ISODate;
};

export type LabResultValue = {
  analyte: string;
  value: string;
  unit?: string | null;
  reference_range?: string | null;
  flag?: ResultFlag | null;
};

export type LabResult = VersionInfo & {
  id: Id;
  lab_order_id: Id;
  patient_id: Id;
  facility_id: Id;
  performed_by: Id;
  values: LabResultValue[];
  interpretation: string | null;
  comments: string | null;
  attachment_ids: Id[];
  reported_at: ISODate;
  created_at: ISODate;
};

export type Appointment = {
  id: Id;
  patient_id: Id;
  doctor_id: Id;
  facility_id: Id;
  start_at: ISODate;
  end_at: ISODate;
  appointment_type: string | null;
  reason: string | null;
  status: AppointmentStatus;
  created_by: Id;
  cancelled_reason: string | null;
  cancelled_at: ISODate | null;
  created_at: ISODate;
  updated_at: ISODate;
};

export type Attachment = {
  id: Id;
  owner_type: AttachmentType;
  owner_id: Id;
  patient_id: Id;
  facility_id: Id;
  content_type: string;
  bytes: number;
  sha256: string;
  description: string | null;
  uploaded_by: Id;
  created_at: ISODate;
};

export type SignedUrl = { url: string; expires_at: ISODate };

export type AuditLog = {
  id: Id;
  seq: number;
  timestamp: ISODate;
  actor_id: Id | null;
  actor_role: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  facility_id: Id | null;
  status: "success" | "failure";
  reason: string | null;
  details: Record<string, unknown> | null;
  request_id: string | null;
  ip: string | null;
  user_agent: string | null;
  prev_hash: string;
  hash: string;
};

export type ChainVerify = { valid: boolean; entries_checked: number; first_invalid_seq: number | null };

export type PatientHistory = {
  patient: PatientDetail;
  clinical_records: ClinicalRecord[];
  vital_signs: VitalSigns[];
  prescriptions: Prescription[];
  lab_orders: LabOrder[];
  lab_results: LabResult[];
  appointments: Appointment[];
};
