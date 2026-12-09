import { describe, expect, it } from "vitest";
import {
  buildPatientLgpdExportBundle,
  formatPatientLgpdExportFilename,
  shouldShowClinicalAlert,
} from "./lgpd";

describe("LGPD utilities", () => {
  describe("shouldShowClinicalAlert", () => {
    it("returns false for empty or common false-positive entries", () => {
      expect(shouldShowClinicalAlert(null)).toBe(false);
      expect(shouldShowClinicalAlert(undefined)).toBe(false);
      expect(shouldShowClinicalAlert("")).toBe(false);
      expect(shouldShowClinicalAlert("   ")).toBe(false);
      expect(shouldShowClinicalAlert("Nenhuma")).toBe(false);
      expect(shouldShowClinicalAlert("Nenhuma.")).toBe(false);
      expect(shouldShowClinicalAlert("nenhum")).toBe(false);
      expect(shouldShowClinicalAlert("Nega")).toBe(false);
      expect(shouldShowClinicalAlert("Nega alergias!")).toBe(false);
      expect(shouldShowClinicalAlert("Não")).toBe(false);
      expect(shouldShowClinicalAlert("Não possui")).toBe(false);
      expect(shouldShowClinicalAlert("Sem alergias")).toBe(false);
      expect(shouldShowClinicalAlert("Sem alertas")).toBe(false);
      expect(shouldShowClinicalAlert("Nada consta")).toBe(false);
      expect(shouldShowClinicalAlert("N/A")).toBe(false);
      expect(shouldShowClinicalAlert("-")).toBe(false);
      expect(shouldShowClinicalAlert("OK")).toBe(false);
    });

    it("returns true for genuine clinical warnings", () => {
      expect(shouldShowClinicalAlert("Alergia a Dipirona")).toBe(true);
      expect(shouldShowClinicalAlert("Hipertenso em uso de Losartana")).toBe(true);
      expect(shouldShowClinicalAlert("Gestante (4º mês)")).toBe(true);
      expect(shouldShowClinicalAlert("Alergia ao látex")).toBe(true);
    });
  });

  describe("formatPatientLgpdExportFilename", () => {
    it("formats safe ASCII filename with record number, slug and date", () => {
      const filename = formatPatientLgpdExportFilename(
        "João da Silva Araújo",
        42,
        new Date("2026-12-09T14:00:00Z"),
      );
      expect(filename).toBe("dados-lgpd-prontuario-42-joao-da-silva-araujo-2026-12-09.json");
    });
  });

  describe("buildPatientLgpdExportBundle", () => {
    it("builds structured bundle and excludes sensitive token hashes or otp secrets", () => {
      const bundle = buildPatientLgpdExportBundle({
        exportedAt: "2026-12-09T14:00:00.000Z",
        patient: {
          id: "pat-1",
          record_number: 108,
          name: "Maria Oliveira",
          phone: "(96) 98111-2222",
          email: "maria@example.com",
          cpf: "000.111.222-33",
          created_at: "2026-01-10T12:00:00Z",
        },
        appointments: [
          {
            appointment_date: "2026-02-15",
            appointment_time: "14:00:00",
            service_name: "Avaliação",
            status: "completed",
            notes: "Sem intercorrências",
            created_at: "2026-02-10T10:00:00Z",
          },
        ],
        clinicalRecords: [
          {
            record_date: "2026-02-15",
            record_type: "evolucao",
            title: "Profilaxia",
            content: "Procedimento realizado.",
            created_at: "2026-02-15T15:00:00Z",
          },
        ],
        odontogram: {
          dentition_type: "permanent",
          notes: "Observação odontograma",
          updated_at: "2026-02-15T15:00:00Z",
          procedures: [
            {
              tooth_number: 11,
              surfaces: ["V"],
              procedure_name: "Restauração",
              status: "completed",
              cost: 250,
              notes: null,
              created_at: "2026-02-15T15:00:00Z",
            },
          ],
        },
        signatureRequests: [
          {
            document_type: "tcle",
            document_sha256: "a".repeat(64),
            signer_name: "Maria Oliveira",
            signer_role: "paciente",
            status: "signed",
            signed_at: "2026-02-15T14:30:00Z",
            created_at: "2026-02-15T14:10:00Z",
            ...({
              token_hash: "secret-token-hash",
              otp_hmac: "secret-otp",
              otp_hash: "secret",
            } as any),
          },
        ],
      });

      expect(bundle.schema_version).toBe("1.0");
      expect(bundle.exported_at).toBe("2026-12-09T14:00:00.000Z");
      expect(bundle.controller.registration).toBe("CRO-AP 596");
      expect(bundle.legal_basis.retention_years).toBe(20);
      expect(bundle.patient.name).toBe("Maria Oliveira");
      expect(bundle.appointments).toHaveLength(1);
      expect(bundle.clinical_records).toHaveLength(1);
      expect(bundle.odontogram?.procedures).toHaveLength(1);
      expect(bundle.signature_requests).toHaveLength(1);

      const serialized = JSON.stringify(bundle);
      expect(serialized).not.toContain("token_hash");
      expect(serialized).not.toContain("otp_hmac");
      expect(serialized).not.toContain("otp_hash");
      expect(serialized).not.toContain("secret-token-hash");
    });
  });
});
