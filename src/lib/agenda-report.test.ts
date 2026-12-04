import { describe, expect, it } from "vitest";
import {
  computeAgendaReport,
  countSlots,
  monthRange,
  pct,
  previousMonth,
  type ReportAppointment,
} from "./agenda-report";

const a = (over: Partial<ReportAppointment>): ReportAppointment => ({
  appointment_date: "2026-12-07",
  appointment_time: "15:00:00",
  status: "completed",
  cancellation_reason: null,
  confirmed_at: null,
  patient_id: null,
  service_name: "Consulta",
  ...over,
});

describe("relatório da agenda", () => {
  it("separa falta de desmarcação e conta quem confirmou e não veio", () => {
    const r = computeAgendaReport(
      [
        a({ status: "completed", confirmed_at: "x" }),
        a({ status: "cancelled", cancellation_reason: "Faltou", confirmed_at: "x" }),
        a({ status: "cancelled", cancellation_reason: "Faltou" }),
        a({ status: "cancelled", cancellation_reason: "Viagem" }),
        a({ status: "confirmed" }),
        a({ service_name: "Bloqueio de Agenda", status: "pending" }),
        a({ appointment_date: "2026-11-30" }), // fora do período
      ],
      "2026-12-01",
      "2026-12-31",
      new Set(),
    );
    expect(r).toMatchObject({
      scheduled: 5,
      completed: 1,
      noShows: 2,
      noShowsAfterConfirming: 1,
      cancellations: 1,
      confirmed: 3,
      occupied: 1,
      outsideHours: 0,
    });
  });

  it("ocupação conta cada hora do expediente uma vez e separa o que está fora dele", () => {
    const r = computeAgendaReport(
      [
        a({ appointment_time: "15:00:00" }),
        a({ appointment_time: "15:30:00" }), // mesma hora: um horário
        a({ appointment_time: "16:00:00" }),
        a({ appointment_time: "19:00:00" }), // fora do expediente de segunda
        a({ appointment_time: "17:00:00", status: "cancelled" }),
      ],
      "2026-12-07",
      "2026-12-07",
      new Set(),
    );
    expect(r).toMatchObject({ occupied: 2, outsideHours: 1, slots: 3 });
  });

  it("primeira consulta: paciente sem consulta anterior, contado uma vez", () => {
    const r = computeAgendaReport(
      [
        a({ patient_id: "novo", appointment_date: "2026-12-02" }),
        a({ patient_id: "novo", appointment_date: "2026-12-09" }),
        a({ patient_id: "antigo" }),
        a({ patient_id: "desistiu", status: "cancelled" }),
      ],
      "2026-12-01",
      "2026-12-31",
      new Set(["antigo"]),
    );
    expect(r.firstVisits).toBe(1);
  });

  it("horários seguem o expediente e pulam feriados", () => {
    // 07/12/2026 segunda (15h–18h = 3 horários); 25/12/2026 é Natal.
    expect(countSlots("2026-12-07", "2026-12-07")).toBe(3);
    expect(countSlots("2026-12-25", "2026-12-25")).toBe(0);
    expect(countSlots("2026-12-06", "2026-12-06")).toBe(0); // domingo
  });

  it("bloqueios reduzem os horários disponíveis", () => {
    const r = computeAgendaReport(
      [a({ service_name: "Bloqueio de Agenda", appointment_date: "2026-12-07" })],
      "2026-12-07",
      "2026-12-07",
      new Set(),
    );
    expect(r.slots).toBe(2);
  });

  it("utilitários de período e percentual", () => {
    expect(monthRange("2026-02")).toEqual(["2026-02-01", "2026-02-28"]);
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(pct(1, 3)).toBe(33);
    expect(pct(1, 0)).toBe(0);
  });
});
