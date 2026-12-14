import { describe, expect, it } from "vitest";
import { PRIVACY_NOTICE_VERSION, bookingSchema, generateBookingProtocol } from "./booking";
import { buildTimeSlots, formatLongDate } from "./clinic";

describe("jornada de agendamento", () => {
  it("gera um protocolo válido para uma solicitação", () => {
    const protocol = generateBookingProtocol(() => "12345678-abcd-efgh-ijkl-123456789012");
    expect(protocol).toMatch(/^AG-[0-9A-Z]{8}$/);
  });

  it("aceita os dados essenciais preenchidos pelo paciente", () => {
    const result = bookingSchema.safeParse({
      appointmentDate: "2026-09-28",
      appointmentTime: "15:00",
      patientName: "Maria da Silva",
      patientBirthDate: "1990-06-15",
      patientPhone: "(96) 98111-1157",
      patientEmail: "maria@example.com",
      serviceName: "Avaliação Odontológica",
      notes: "Primeira consulta",
      protocol: "AG-ABC12345",
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    });

    expect(result.success).toBe(true);
  });

  it("recusa o agendamento sem a ciência do aviso de privacidade vigente", () => {
    const base = {
      appointmentDate: "2026-09-28",
      appointmentTime: "15:00",
      patientName: "Maria da Silva",
      patientBirthDate: "1990-06-15",
      patientPhone: "(96) 98111-1157",
      patientEmail: null,
      serviceName: "Avaliação Odontológica",
      protocol: "AG-ABC12345",
    };
    expect(bookingSchema.safeParse(base).success).toBe(false);
    expect(bookingSchema.safeParse({ ...base, privacyNoticeVersion: "2020-01-01" }).success).toBe(
      false,
    );
  });

  it("oferece horários apenas dentro da janela de atendimento", () => {
    expect(buildTimeSlots(1)).toEqual(["15:00", "16:00", "17:00"]);
    expect(buildTimeSlots(0)).toEqual([]);
  });

  it("apresenta a data ao paciente em português", () => {
    expect(formatLongDate("2026-09-28")).toContain("segunda-feira");
  });
});
