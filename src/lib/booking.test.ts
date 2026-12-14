import { describe, expect, it } from "vitest";
import {
  PRIVACY_NOTICE_VERSION,
  bookingSchema,
  generateBookingProtocol,
  isBookingProtocol,
  normalizePatientEmail,
  doAppointmentsOverlap,
} from "./booking";

describe("booking protocol", () => {
  it("generates a valid protocol with the default secure UUID source", () => {
    expect(isBookingProtocol(generateBookingProtocol())).toBe(true);
  });

  it("generates AG- followed by eight uppercase hexadecimal characters", () => {
    const protocol = generateBookingProtocol(() => "a1b2c3d4-e5f6-4789-abcd-ef0123456789");

    expect(protocol).toBe("AG-A1B2C3D4");
    expect(isBookingProtocol(protocol)).toBe(true);
  });

  it.each(["AG-123456", "AG-A1B2C3D", "AG-A1B2C3D4E", "AG-a1b2c3d4", "AG-G1B2C3D4"])(
    "accepts valid protocol format: %s",
    (protocol) => {
      expect(isBookingProtocol(protocol)).toBe(true);
    },
  );

  it.each(["AG-12345", "AG-1234567890123", "BG-A1B2C3D4", "A1B2C3D4", "AG-!!!@@@", ""])(
    "rejects invalid protocol format: %s",
    (protocol) => {
      expect(isBookingProtocol(protocol)).toBe(false);
    },
  );
});

describe("patient email normalization", () => {
  it("accepts a booking without a patient email", () => {
    const booking = bookingSchema.parse({
      appointmentDate: "2026-08-11",
      appointmentTime: "09:30",
      patientName: "Paciente Teste",
      patientBirthDate: "1990-06-15",
      patientPhone: "96999999999",
      patientEmail: null,
      serviceName: "Consulta",
      notes: "",
      protocol: "AG-A1B2C3D4",
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    });

    expect(booking.patientEmail).toBeNull();
  });

  it.each(["", "   "])('normalizes an empty email "%s" to null', (email) => {
    expect(normalizePatientEmail(email)).toBeNull();
  });

  it("trims and preserves a valid email", () => {
    expect(normalizePatientEmail("  paciente@example.com  ")).toBe("paciente@example.com");
  });

  it.each(["email", "@example.com", "patient@", "patient @example.com"])(
    "rejects an invalid email: %s",
    (email) => {
      expect(() => normalizePatientEmail(email)).toThrow("E-mail inválido");
    },
  );
});

describe("overlap detection", () => {
  it("detects exact matching time slot overlap", () => {
    expect(doAppointmentsOverlap("09:00", 60, "09:00", 60)).toBe(true);
  });

  it("detects partial overlap when second appointment starts before first ends", () => {
    expect(doAppointmentsOverlap("09:00", 60, "09:30", 30)).toBe(true);
  });

  it("returns false for adjacent non-overlapping appointments", () => {
    expect(doAppointmentsOverlap("09:00", 60, "10:00", 60)).toBe(false);
    expect(doAppointmentsOverlap("10:00", 60, "09:00", 60)).toBe(false);
  });
});

describe("nascimento e responsável legal", () => {
  const yearsAgo = (years: number, days = 0) => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - years);
    date.setDate(date.getDate() + days);
    return date.toLocaleDateString("en-CA");
  };
  const parse = (extra: Record<string, unknown>) =>
    bookingSchema.safeParse({
      appointmentDate: "2027-01-08",
      appointmentTime: "09:00",
      patientName: "Paciente Teste",
      patientPhone: "96999999999",
      patientEmail: null,
      serviceName: "Consulta",
      protocol: "AG-A1B2C3D4",
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
      ...extra,
    });

  it("exige uma data de nascimento possível", () => {
    for (const patientBirthDate of [undefined, "", "2020-02-30", "15/06/1990", "1800-01-01"]) {
      expect(parse({ patientBirthDate }).success, String(patientBirthDate)).toBe(false);
    }
    expect(parse({ patientBirthDate: yearsAgo(-1) }).success, "futura").toBe(false);
    expect(parse({ patientBirthDate: yearsAgo(0) }).success, "bebê sem responsável").toBe(false);
  });

  it("menor de 18 anos só agenda com o nome do responsável", () => {
    const patientBirthDate = yearsAgo(18, 2); // faz 18 daqui a dois dias
    expect(parse({ patientBirthDate }).success).toBe(false);
    expect(parse({ patientBirthDate, guardianName: "   " }).success).toBe(false);
    const ok = parse({ patientBirthDate, guardianName: "  Maria da Silva " });
    expect(ok.data?.guardianName).toBe("Maria da Silva");
  });

  it("adulto não precisa de responsável, e o nome enviado é descartado", () => {
    const ok = parse({ patientBirthDate: yearsAgo(18), guardianName: "Maria da Silva" });
    expect(ok.data?.guardianName).toBeNull();
  });
});
