import { describe, expect, it } from "vitest";
import { buildFollowUps, followUpMessage, phoneKey, type FollowUpInput } from "./followups";

const patients = new Map([
  ["p1", { name: "Ana Lima", phone: "(96) 98111-0001", record_number: 1 }],
  ["p2", { name: "Bruno Sá", phone: "96981110002", record_number: 2 }],
  ["p3", { name: "Carla Dias", phone: "96981110003", record_number: 3 }],
]);
const base = (over: Partial<FollowUpInput> = {}): FollowUpInput => ({
  today: "2026-12-10",
  futureAppointments: [],
  cancelled: [],
  plannedPatientIds: [],
  pendingBudgets: [],
  dueReturns: [],
  patients,
  contacts: [],
  ...over,
});
const falta = (patient_id: string | null, phone = "96981110001", date = "2026-12-05") => ({
  patient_id,
  patient_name: "Ana Lima",
  patient_phone: phone,
  appointment_date: date,
  cancellation_reason: "Faltou",
});

describe("fila de follow-up", () => {
  it("uma linha por paciente, pelo motivo mais urgente, em ordem de prioridade", () => {
    const items = buildFollowUps(
      base({
        cancelled: [falta("p1")],
        plannedPatientIds: ["p1", "p2"],
        dueReturns: [{ patient_id: "p3", return_alert_date: "2026-11-01" }],
      }),
    );
    expect(items.map((i) => `${i.patientId}:${i.reason}`)).toEqual([
      "p1:falta",
      "p2:tratamento",
      "p3:retorno",
    ]);
  });

  it("quem já tem consulta marcada sai da fila, pelo prontuário ou pelo telefone", () => {
    const items = buildFollowUps(
      base({
        cancelled: [falta("p1"), falta(null, "+55 96 98111-0009")],
        futureAppointments: [
          { patient_id: "p1", patient_phone: "" },
          { patient_id: null, patient_phone: "96981110009" },
        ],
      }),
    );
    expect(items).toEqual([]);
  });

  it("contato registrado esconde por um tempo conforme o resultado", () => {
    const contacts = [
      {
        patient_id: "p1",
        phone_digits: null,
        outcome: "sem_resposta" as const,
        contacted_at: "2026-12-09T15:00:00Z",
      },
      {
        patient_id: "p2",
        phone_digits: null,
        outcome: "sem_resposta" as const,
        contacted_at: "2026-12-01T15:00:00Z",
      },
    ];
    const items = buildFollowUps(base({ plannedPatientIds: ["p1", "p2"], contacts }));
    expect(items.map((i) => i.patientId)).toEqual(["p2"]); // p1 contatado ontem; p2 há 9 dias
  });

  it("agendamento sem prontuário entra pelo telefone; desmarcação separada de falta", () => {
    const items = buildFollowUps(
      base({ cancelled: [{ ...falta(null, "96 99999-1234"), cancellation_reason: "Viagem" }] }),
    );
    expect(items[0]).toMatchObject({ patientId: null, reason: "desmarcou", key: "999991234" });
  });

  it("paciente arquivado (fora do mapa) não aparece", () => {
    expect(buildFollowUps(base({ plannedPatientIds: ["arquivado"] }))).toEqual([]);
  });

  it("mensagem usa o primeiro nome e muda conforme o motivo", () => {
    const [item] = buildFollowUps(base({ cancelled: [falta("p1")] }));
    expect(followUpMessage(item, null, "2026-12-06")).toMatch(
      /^Oi, Ana!.*Sentimos sua falta ontem/,
    );
    expect(phoneKey("12")).toBeNull();
  });
});
