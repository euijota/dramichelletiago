import { describe, expect, it } from "vitest";
import { buildPatientAppointmentIcs, buildPatientAppointmentIcsUid } from "./patient-ics";

describe("patient-ics", () => {
  it("keeps the exact same UID and increases SEQUENCE when appointment is rescheduled", () => {
    const fixedCalendarUid = "550e8400-e29b-41d4-a716-446655440000";

    const initialBookingIcs = buildPatientAppointmentIcs({
      calendarUid: fixedCalendarUid,
      date: "2026-12-10",
      time: "14:30",
      serviceName: "Clareamento Dental",
      protocol: "MT-2026-999",
      status: "TENTATIVE",
      sequence: 0,
      dtstamp: new Date("2026-12-09T12:00:00Z"),
    });

    // Consulta remarcada para outra data e outro horário, confirmada depois
    const rescheduledConfirmationIcs = buildPatientAppointmentIcs({
      calendarUid: fixedCalendarUid,
      date: "2026-12-18",
      time: "16:00:00",
      serviceName: null,
      status: "CONFIRMED",
      sequence: 2,
      dtstamp: new Date("2026-12-09T15:00:00Z"),
    });

    const expectedUid = `UID:${buildPatientAppointmentIcsUid({
      calendarUid: fixedCalendarUid,
      date: "2026-12-18",
      time: "16:00",
    })}\r\n`;

    expect(expectedUid).toBe(`UID:appt-${fixedCalendarUid}@dramichelletiago.com.br\r\n`);
    expect(initialBookingIcs).toContain(expectedUid);
    expect(rescheduledConfirmationIcs).toContain(expectedUid);
    expect(initialBookingIcs).toContain("SEQUENCE:0\r\n");
    expect(initialBookingIcs).toContain("STATUS:TENTATIVE\r\n");
    expect(initialBookingIcs).toContain("DTSTART:20261210T173000Z\r\n");
    expect(rescheduledConfirmationIcs).toContain("SEQUENCE:2\r\n");
    expect(rescheduledConfirmationIcs).toContain("STATUS:CONFIRMED\r\n");
    expect(rescheduledConfirmationIcs).toContain("DTSTART:20261218T190000Z\r\n");
    expect(rescheduledConfirmationIcs).toContain("DTEND:20261218T200000Z\r\n");
  });

  it("builds valid RFC 5545 VCALENDAR converting Macapá UTC-3 to UTC", () => {
    const ics = buildPatientAppointmentIcs({
      calendarUid: "11111111-2222-3333-4444-555555555555",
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
    expect(ics).toContain("DTSTART:20261210T173000Z\r\n");
    expect(ics).toContain("DTEND:20261210T183000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT24H\r\n");
    expect(ics).toContain("TRIGGER:-PT30M\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });

  it("falls back to date+time UID when calendarUid is absent and omits sensitive details", () => {
    const ics = buildPatientAppointmentIcs({
      date: "2026-12-15",
      time: "09:00",
      serviceName: null,
      location: "Rua A, 100; Macapá",
    });

    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("UID:consulta-20261215-0900@dramichelletiago.com.br");
    expect(unfolded).toContain("Serviço: Consulta Odontológica");
    expect(unfolded).toContain("LOCATION:Rua A\\, 100\\; Macapá");
    expect(unfolded).not.toContain("prontuário");
  });
});
