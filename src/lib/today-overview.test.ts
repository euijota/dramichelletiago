import { describe, expect, it } from "vitest";
import {
  budgetAmountCents,
  budgetDay,
  buildRecallMessage,
  buildTodayOverview,
  daysFromToday,
  type TodayAppointment,
  type TodayBudget,
  type TodayReturn,
  type TodayTransaction,
} from "./today-overview";

const today = "2026-12-22";
const appointment: TodayAppointment = {
  id: "a",
  patient_id: "p",
  patient_name: "Paciente fictício",
  service_name: "Revisão",
  appointment_date: today,
  appointment_time: "10:00:00",
  status: "confirmed",
};
const recall: TodayReturn = {
  birth_date: null,
  notes: null,
  id: "p",
  name: "Paciente fictício",
  phone: null,
  return_alert_date: today,
  return_alert_notes: null,
};
const budget: TodayBudget = {
  id: "b",
  patient_id: "p",
  title: "Plano",
  content: "Valor Total: R$ 1.200,00\nStatus: Em Aberto",
  record_date: today,
  patients: null,
};
const tx: TodayTransaction = {
  id: "t",
  patient_id: "p",
  transaction_type: "income",
  status: "pending",
  amount_cents: 10000,
  occurred_on: today,
  paid_on: null,
  description: "Parcela",
  patients: null,
};

describe("visão do dia", () => {
  it("separa consultas concluídas, canceladas e de outro dia sem alterar a entrada", () => {
    const rows = Object.freeze([
      Object.freeze({ ...appointment, id: "tarde", appointment_time: "15:00" }),
      Object.freeze({ ...appointment, id: "feito", status: "completed" as const }),
      Object.freeze({ ...appointment, id: "cancelado", status: "cancelled" as const }),
      Object.freeze({ ...appointment, id: "amanha", appointment_date: "2026-12-23" }),
    ]);
    const result = buildTodayOverview(today, rows, [], [], []);
    expect(result.schedule.map((row) => row.id)).toEqual(["feito", "tarde"]);
    expect(result.remaining).toBe(1);
    expect(rows[0].id).toBe("tarde");
  });

  it("inclui retornos vencidos e o limite de 30 dias, sem datas inválidas", () => {
    const rows = [
      { ...recall, id: "limite", return_alert_date: "2027-01-21" },
      { ...recall, id: "vencido", return_alert_date: "2026-12-10" },
      { ...recall, id: "futuro", return_alert_date: "2027-01-22" },
      { ...recall, id: "sem", return_alert_date: null },
      { ...recall, id: "invalido", return_alert_date: "inválido" },
    ];
    expect(buildTodayOverview(today, [], rows, [], []).recalls.map((row) => row.id)).toEqual([
      "vencido",
      "limite",
    ]);
    expect(daysFromToday("2027-01-01", "2026-12-31")).toBe(1);
  });

  it("não trata orçamento aprovado, executado ou recusado como pendente", () => {
    const budgets = [
      budget,
      ...["Aprovado pelo Paciente", "Executado", "Recusado", "Cancelado"].map((status) => ({
        ...budget,
        id: status,
        content: `Valor Total: R$ 1.200,00\nStatus: ${status}`,
      })),
    ];
    expect(
      buildTodayOverview(today, [], [], budgets, []).waitingBudgets.map((row) => row.id),
    ).toEqual(["b"]);
  });

  it("usa a data efetiva da baixa e mantém valores pendentes fora das entradas", () => {
    const transactions = [
      {
        ...tx,
        id: "antigo-pago-agora",
        status: "paid",
        occurred_on: "2026-11-01",
        paid_on: "2026-12-02",
      },
      { ...tx, id: "pago-sem-baixa", status: "paid" },
      { ...tx, id: "baixado-antes", status: "paid", paid_on: "2026-11-30" },
      { ...tx, id: "pago-futuro", status: "paid", paid_on: "2026-12-23" },
      { ...tx, id: "despesa", transaction_type: "expense", status: "paid" },
      { ...tx, id: "cancelado", status: "cancelled" },
      { ...tx, id: "atraso", occurred_on: "2026-12-21" },
      { ...tx, id: "vence-hoje" },
      { ...tx, id: "futura", occurred_on: "2027-01-01" },
      { ...tx, id: "invalido", amount_cents: Number.NaN },
      { ...tx, id: "negativo", amount_cents: -1 },
      { ...tx, id: "fracionario", amount_cents: 10.5 },
    ];
    const result = buildTodayOverview(today, [], [], [], transactions);
    expect(result.receivedMonthCents).toBe(20000);
    expect(result.receivableCents).toBe(30000);
    expect(result.overdue.map((row) => row.id)).toEqual(["atraso"]);
  });

  it("trata uma base vazia sem inventar valores", () => {
    const result = buildTodayOverview(today, [], [], [], []);
    expect(result.receivableCents).toBe(0);
    expect(result.receivedMonthCents).toBe(0);
    expect(result.remaining).toBe(0);
  });
});

describe("valor do orçamento", () => {
  it.each([
    ["Restauração R$ 280,00\nCoroa R$ 1.400,00\nValor Total: R$ 1.680,00", 168000],
    ["Total líquido: R$ 900,00", 90000],
    ["Limpeza R$ 250,00", 25000],
    ["Limpeza R$ 250,00\nRestauração R$ 300,00", null],
    ["Sem valor informado", null],
  ])("extrai o total com segurança: %s", (content, expected) => {
    expect(budgetAmountCents({ title: "Plano", content })).toBe(expected);
  });
});

describe("dados como vêm do banco", () => {
  it("lê a data com hora do orçamento no dia de Belém", () => {
    expect(budgetDay({ record_date: "2026-12-23T01:30:00.123+00:00" })).toBe("2026-12-22");
    expect(budgetDay({ record_date: "2026-12-22T15:00:00+00:00" })).toBe("2026-12-22");
  });

  it("chama o responsável quando o paciente é menor", () => {
    const child = {
      name: "Pedro Souza",
      birth_date: "2020-05-10",
      notes: "[RESPONSÁVEL LEGAL] Nome: Ana Souza | Parentesco: Mãe",
    };
    expect(buildRecallMessage(child)).toMatch(/^Olá, Ana Souza!.*o retorno de Pedro Souza\?$/);
    expect(buildRecallMessage({ ...child, notes: null })).toMatch(/^Olá, Pedro Souza!/);
    expect(buildRecallMessage({ ...child, birth_date: "1990-01-01" })).toMatch(/seu retorno/);
  });
});
