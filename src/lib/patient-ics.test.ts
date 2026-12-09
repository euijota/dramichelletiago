import { describe, expect, it } from "vitest";
import { buildPatientAppointmentIcs, buildPatientAppointmentIcsUid } from "./patient-ics";

describe("patient-ics", () => {
  it("generates identical deterministic UID between booking modal and confirmation page", () => {
    const bookingIcs = buildPatientAppointmentIcs({
      date: "2026-12-10",
      time: "14:30",
      serviceName: "Clareamento Dental",
      protocol: "MT-2026-999",
      status: "TENTATIVE",
      sequence: 0,
      dtstamp: new Date("2026-12-09T12:00:00Z"),
    });

    const confirmationIcs = buildPatientAppointmentIcs({
      date: "2026-12-10",
      time: "14:30:00",
      serviceName: null,
      status: "CONFIRMED",
      sequence: 1,
      dtstamp: new Date("2026-12-09T13:00:00Z"),
    });

    const uidLine = `UID:${buildPatientAppointmentIcsUid("2026-12-10", "14:30")}\r\n`;
    expect(uidLine).toBe("UID:consulta-20261210-1430@dramichelletiago.com.br\r\n");
    expect(bookingIcs).toContain(uidLine);
    expect(confirmationIcs).toContain(uidLine);
    expect(bookingIcs).toContain("SEQUENCE:0\r\n");
    expect(bookingIcs).toContain("STATUS:TENTATIVE\r\n");
    expect(confirmationIcs).toContain("SEQUENCE:1\r\n");
    expect(confirmationIcs).toContain("STATUS:CONFIRMED\r\n");
  });

  it("builds valid RFC 5545 VCALENDAR converting Macapá UTC-3 to UTC", () => {
    const ics = buildPatientAppointmentIcs({
      date: "2026-12-10",
      time: "14:30:00",
      durationMinutes: 60,
      serviceName: "Clareamento Dental",
      protocol: "MT-2026-999",
      dtstamp: new Date("2026-12-09T12:00:00Z"),
    });

    expect(ics.includes("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("DTSTAMP:20261209T120000Z\r\n");
    // 14:30 UTC-3 = 17:30 UTC; +60min = 18:30 UTC
    expect(ics).toContain("DTSTART:20261210T173000Z\r\n");
    expect(ics).toContain("DTEND:20261210T183000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT24H\r\n");
    expect(ics).toContain("TRIGGER:-PT30M\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });

  it("escapes special characters and omits sensitive clinical details when serviceName is null", () => {
    const ics = buildPatientAppointmentIcs({
      date: "2026-12-15",
      time: "09:00",
      serviceName: null,
      location: "Rua A, 100; Macapá",
    });

    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("Serviço: Consulta Odontológica");
    expect(unfolded).toContain("LOCATION:Rua A\\, 100\\; Macapá");
    expect(unfolded).not.toContain("prontuário");
  });
});
