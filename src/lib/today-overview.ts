import { parseOrcamentoInfo } from "./crc";
import { getEffectiveCashDate, getTodayBelemIso, parseBRLToCents } from "./finance";
import { isMinorPatient, parsePatientNotes } from "./patient-guardians";

export interface TodayAppointment {
  id: string;
  patient_id: string | null;
  patient_name: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
}

export interface TodayReturn {
  id: string;
  name: string;
  phone: string | null;
  birth_date: string | null;
  notes: string | null;
  return_alert_date: string | null;
  return_alert_notes: string | null;
}

export interface TodayBudget {
  id: string;
  patient_id: string;
  title: string | null;
  content: string;
  /** Data com hora, em UTC. */
  record_date: string;
  patients: { name: string } | null;
}

export interface TodayTransaction {
  id: string;
  patient_id: string | null;
  transaction_type: string;
  status: string;
  amount_cents: number;
  occurred_on: string;
  paid_on: string | null;
  description: string;
  patients: { name: string } | null;
}

export function daysFromToday(date: string, today: string): number {
  return Math.round(
    (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000,
  );
}

/** Dia do orçamento em Belém: às 22h daqui, em UTC já é o dia seguinte. */
export function budgetDay(budget: Pick<TodayBudget, "record_date">): string {
  return getTodayBelemIso(new Date(budget.record_date));
}

/** Menor de idade: a conversa é com o responsável, se ele estiver no cadastro. */
export function buildRecallMessage(row: Pick<TodayReturn, "name" | "birth_date" | "notes">) {
  const guardian = isMinorPatient(row.birth_date)
    ? parsePatientNotes(row.notes, row.birth_date).guardianName
    : "";
  return `Olá, ${guardian || row.name}! Aqui é do consultório da Dra. Michelle. Vamos agendar ${guardian ? `o retorno de ${row.name}` : "seu retorno"}?`;
}

export function budgetAmountCents(budget: Pick<TodayBudget, "title" | "content">): number | null {
  // Planos têm preços por item antes do total. Nunca somar o primeiro item como total.
  const total = budget.content.match(
    /(?:valor\s+total|total\s+(?:final|líquido))\s*:\s*R\$\s*([\d.,]+)/i,
  );
  if (total) return parseBRLToCents(total[1]);
  const amounts = budget.content.match(/R\$\s*[\d.,]+/gi) ?? [];
  if (amounts.length > 1) return null;
  return parseBRLToCents(parseOrcamentoInfo(budget.title, budget.content).amount);
}

export function buildTodayOverview(
  today: string,
  appointments: readonly TodayAppointment[],
  returns: readonly TodayReturn[],
  budgets: readonly TodayBudget[],
  transactions: readonly TodayTransaction[],
) {
  const schedule = appointments
    .filter((row) => row.appointment_date === today && row.status !== "cancelled")
    .sort((a, b) => a.appointment_time.localeCompare(b.appointment_time));
  const recalls = returns
    .filter((row) => row.return_alert_date && daysFromToday(row.return_alert_date, today) <= 30)
    .sort((a, b) => a.return_alert_date!.localeCompare(b.return_alert_date!));
  const waitingBudgets = budgets
    .filter(
      (row) =>
        !/^Status:\s*(?:executado|aprovado|recusado|cancelado)/im.test(row.content) &&
        parseOrcamentoInfo(row.title, row.content).status === "pendente",
    )
    .sort((a, b) => a.record_date.localeCompare(b.record_date));
  const income = transactions.filter(
    (row) =>
      row.transaction_type === "income" &&
      Number.isSafeInteger(row.amount_cents) &&
      row.amount_cents > 0,
  );
  const receivedMonthCents = income
    .filter((row) => {
      if (row.status !== "paid") return false;
      const effectiveDate = getEffectiveCashDate({ ...row, status: "paid" });
      return effectiveDate.slice(0, 7) === today.slice(0, 7) && effectiveDate <= today;
    })
    .reduce((total, row) => total + row.amount_cents, 0);
  const receivables = income.filter((row) => row.status === "pending");
  return {
    schedule,
    remaining: schedule.filter((row) => row.status !== "completed").length,
    recalls,
    waitingBudgets,
    receivedMonthCents,
    receivableCents: receivables.reduce((total, row) => total + row.amount_cents, 0),
    overdue: receivables
      .filter((row) => row.occurred_on < today)
      .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)),
  };
}

export type TodayOverviewData = ReturnType<typeof buildTodayOverview>;
