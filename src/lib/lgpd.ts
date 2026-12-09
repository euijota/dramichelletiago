export const LGPD_RETENTION_YEARS = 20;

const FALSE_POSITIVE_ALERTS = new Set([
  "nenhuma",
  "nenhum",
  "nega",
  "nega alergias",
  "nao",
  "nao possui",
  "sem alergias",
  "sem alertas",
  "nada",
  "nada consta",
  "n/a",
  "na",
  "-",
  "ok",
]);

/**
 * Evita exibir alertas vermelhos para preenchimentos negativos comuns (ex.: "Nenhuma", "Nega").
 */
export function shouldShowClinicalAlert(medicalWarning: string | null | undefined): boolean {
  if (!medicalWarning) return false;
  const normalized = medicalWarning
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.;!]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return false;
  return !FALSE_POSITIVE_ALERTS.has(normalized);
}

export interface LgpdExportPatientInput {
  id: string;
  record_number: number;
  name: string;
  nickname?: string | null;
  phone?: string | null;
  phone2?: string | null;
  email?: string | null;
  cpf?: string | null;
  rg?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  marital_status?: string | null;
  profession?: string | null;
  insurance?: string | null;
  insurance_number?: string | null;
  medical_warning?: string | null;
  postal_code?: string | null;
  address?: string | null;
  address_number?: string | null;
  address_extra?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface LgpdExportAppointmentInput {
  appointment_date: string;
  appointment_time: string;
  service_name: string;
  status: string;
  notes?: string | null;
  created_at?: string | null;
}

export interface LgpdExportClinicalRecordInput {
  record_date: string;
  record_type: string;
  title?: string | null;
  content: string;
  created_at?: string | null;
}

export interface LgpdExportOdontogramProcedureInput {
  tooth_number: number;
  surfaces?: string[] | null;
  procedure_name: string;
  status: string;
  cost?: number | null;
  notes?: string | null;
  created_at: string;
}

export interface LgpdExportOdontogramInput {
  dentition_type: string;
  notes?: string | null;
  updated_at: string;
  procedures: LgpdExportOdontogramProcedureInput[];
}

export interface LgpdExportSignatureInput {
  document_type: string;
  document_sha256: string;
  signer_name: string;
  signer_role: string;
  status: string;
  signed_at?: string | null;
  created_at: string;
}

export interface BuildPatientLgpdExportInput {
  patient: LgpdExportPatientInput;
  appointments: LgpdExportAppointmentInput[];
  clinicalRecords: LgpdExportClinicalRecordInput[];
  odontogram: LgpdExportOdontogramInput | null;
  signatureRequests: LgpdExportSignatureInput[];
  exportedAt?: string;
}

export interface PatientLgpdExportBundle {
  schema_version: "1.0";
  exported_at: string;
  controller: {
    name: string;
    registration: string;
    address: string;
    email: string;
  };
  legal_basis: {
    lgpd: string;
    medical_record_retention: string;
    retention_years: number;
  };
  patient: {
    id: string;
    record_number: number;
    name: string;
    nickname: string | null;
    phone: string | null;
    phone2: string | null;
    email: string | null;
    cpf: string | null;
    rg: string | null;
    birth_date: string | null;
    gender: string | null;
    marital_status: string | null;
    profession: string | null;
    insurance: string | null;
    insurance_number: string | null;
    medical_warning: string | null;
    postal_code: string | null;
    address: string | null;
    address_number: string | null;
    address_extra: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    notes: string | null;
    created_at: string;
  };
  appointments: Array<{
    appointment_date: string;
    appointment_time: string;
    service_name: string;
    status: string;
    notes: string | null;
    created_at: string | null;
  }>;
  clinical_records: Array<{
    record_date: string;
    record_type: string;
    title: string | null;
    content: string;
    created_at: string | null;
  }>;
  odontogram: {
    dentition_type: string;
    notes: string | null;
    updated_at: string;
    procedures: Array<{
      tooth_number: number;
      surfaces: string[] | null;
      procedure_name: string;
      status: string;
      cost: number | null;
      notes: string | null;
      created_at: string;
    }>;
  } | null;
  signature_requests: Array<{
    document_type: string;
    document_sha256: string;
    signer_name: string;
    signer_role: string;
    status: string;
    signed_at: string | null;
    created_at: string;
  }>;
}

/**
 * Monta o dossiê completo do titular (LGPD Art. 18, II e V), filtrando campos sensíveis internos
 * como hashes de token ou OTP.
 */
export function buildPatientLgpdExportBundle(
  input: BuildPatientLgpdExportInput,
): PatientLgpdExportBundle {
  const { patient, appointments, clinicalRecords, odontogram, signatureRequests } = input;

  return {
    schema_version: "1.0",
    exported_at: input.exportedAt ?? new Date().toISOString(),
    controller: {
      name: "Dra. Michelle Barbosa Tiago",
      registration: "CRO-AP 596",
      address: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP",
      email: "dramichellebarbosatiago@gmail.com",
    },
    legal_basis: {
      lgpd: "Lei nº 13.709/2018 (Art. 7º, V; Art. 11, II, 'a' e 'f'; Art. 18, II e V)",
      medical_record_retention:
        "Lei nº 13.787/2018 — guarda mínima de 20 anos a partir do último registro clínico",
      retention_years: LGPD_RETENTION_YEARS,
    },
    patient: {
      id: patient.id,
      record_number: patient.record_number,
      name: patient.name,
      nickname: patient.nickname ?? null,
      phone: patient.phone ?? null,
      phone2: patient.phone2 ?? null,
      email: patient.email ?? null,
      cpf: patient.cpf ?? null,
      rg: patient.rg ?? null,
      birth_date: patient.birth_date ?? null,
      gender: patient.gender ?? null,
      marital_status: patient.marital_status ?? null,
      profession: patient.profession ?? null,
      insurance: patient.insurance ?? null,
      insurance_number: patient.insurance_number ?? null,
      medical_warning: patient.medical_warning ?? null,
      postal_code: patient.postal_code ?? null,
      address: patient.address ?? null,
      address_number: patient.address_number ?? null,
      address_extra: patient.address_extra ?? null,
      neighborhood: patient.neighborhood ?? null,
      city: patient.city ?? null,
      state: patient.state ?? null,
      notes: patient.notes ?? null,
      created_at: patient.created_at,
    },
    appointments: appointments.map((a) => ({
      appointment_date: a.appointment_date,
      appointment_time: a.appointment_time,
      service_name: a.service_name,
      status: a.status,
      notes: a.notes ?? null,
      created_at: a.created_at ?? null,
    })),
    clinical_records: clinicalRecords.map((r) => ({
      record_date: r.record_date,
      record_type: r.record_type,
      title: r.title ?? null,
      content: r.content,
      created_at: r.created_at ?? null,
    })),
    odontogram: odontogram
      ? {
          dentition_type: odontogram.dentition_type,
          notes: odontogram.notes ?? null,
          updated_at: odontogram.updated_at,
          procedures: odontogram.procedures.map((p) => ({
            tooth_number: p.tooth_number,
            surfaces: p.surfaces ?? null,
            procedure_name: p.procedure_name,
            status: p.status,
            cost: p.cost ?? null,
            notes: p.notes ?? null,
            created_at: p.created_at,
          })),
        }
      : null,
    signature_requests: signatureRequests.map((s) => ({
      document_type: s.document_type,
      document_sha256: s.document_sha256,
      signer_name: s.signer_name,
      signer_role: s.signer_role,
      status: s.status,
      signed_at: s.signed_at ?? null,
      created_at: s.created_at,
    })),
  };
}

export function formatPatientLgpdExportFilename(
  patientName: string,
  recordNumber: number,
  date: Date = new Date(),
): string {
  const slug =
    patientName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "paciente";
  const dateStr = date.toISOString().slice(0, 10);
  return `dados-lgpd-prontuario-${recordNumber}-${slug}-${dateStr}.json`;
}

export function downloadPatientLgpdJson(bundle: PatientLgpdExportBundle, filename: string): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
