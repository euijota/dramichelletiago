import { describe, expect, it } from "vitest";
import { confirmationCardDetails, confirmationPatientActions } from "./appointment-confirmation";

const appointment = {
  appointment_date: "2026-12-16",
  appointment_time: "17:00:00",
  appointment_plan: "  Odontoprev  ",
  duration_minutes: 90,
};

describe("Detalhes públicos da consulta", () => {
  it("usa dia da semana e ano sem deslocar a data ou mostrar segundos", () => {
    expect(confirmationCardDetails(appointment)).toEqual({
      date: "quarta-feira, 16/12/2026",
      time: "17:00",
      plan: "Odontoprev",
      duration: "1 hora e 30 minutos",
      durationMinutes: 90,
    });
  });

  it("não presume plano e estima uma hora quando a duração não foi informada", () => {
    expect(
      confirmationCardDetails({ ...appointment, appointment_plan: null, duration_minutes: null }),
    ).toMatchObject({ plan: "Não informado", duration: "1 hora", durationMinutes: 60 });
  });
});

describe("Ações do link assinado", () => {
  it("mantém remarcação e cancelamento depois de confirmar, se autorizados pelo link", () => {
    expect(confirmationPatientActions("confirmed", ["confirm", "cancel"])).toEqual({
      canConfirm: false,
      canRescheduleOrCancel: true,
    });
    expect(confirmationPatientActions("pending", ["confirm", "cancel"])).toEqual({
      canConfirm: true,
      canRescheduleOrCancel: true,
    });
  });

  it("não reintroduz ações ausentes, canceladas ou já concluídas", () => {
    expect(confirmationPatientActions("confirmed", ["confirm"])).toEqual({
      canConfirm: false,
      canRescheduleOrCancel: false,
    });
    expect(confirmationPatientActions("pending", ["cancel"])).toEqual({
      canConfirm: false,
      canRescheduleOrCancel: true,
    });
    for (const status of ["cancelled", "completed"]) {
      expect(confirmationPatientActions(status, ["confirm", "cancel"])).toEqual({
        canConfirm: false,
        canRescheduleOrCancel: false,
      });
    }
  });
});
