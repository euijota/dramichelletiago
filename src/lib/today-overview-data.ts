import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "./fetch-all";
import type {
  TodayAppointment,
  TodayBudget,
  TodayReturn,
  TodayTransaction,
} from "./today-overview";

export const TODAY_QUERY_KEY = ["consultation_today"] as const;

export async function loadTodayAppointments(today: string) {
  return fetchAll<TodayAppointment>((from, to) =>
    supabase
      .from("appointments")
      .select(
        "id, patient_id, patient_name, service_name, appointment_date, appointment_time, status",
      )
      .eq("appointment_date", today)
      .neq("status", "cancelled")
      .order("appointment_time")
      .order("id")
      .range(from, to),
  );
}

export async function loadTodayReturns(today: string) {
  const end = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000);
  return fetchAll<TodayReturn>((from, to) =>
    supabase
      .from("patients")
      .select("id, name, phone, birth_date, notes, return_alert_date, return_alert_notes")
      .not("return_alert_date", "is", null)
      .lte("return_alert_date", end.toISOString().slice(0, 10))
      .order("return_alert_date")
      .order("id")
      .range(from, to),
  );
}

export async function loadTodayBudgets() {
  return fetchAll<TodayBudget>((from, to) =>
    supabase
      .from("clinical_records")
      .select("id, patient_id, title, content, record_date, patients(name)")
      .eq("record_type", "orcamento")
      .order("record_date")
      .order("id")
      .range(from, to),
  );
}

export async function loadTodayFinance(today: string) {
  const month = `${today.slice(0, 7)}-01`;
  return fetchAll<TodayTransaction>((from, to) =>
    supabase
      .from("financial_transactions")
      .select(
        "id, patient_id, transaction_type, status, amount_cents, occurred_on, paid_on, description, patients(name)",
      )
      .eq("transaction_type", "income")
      .or(
        `status.eq.pending,and(status.eq.paid,paid_on.gte.${month},paid_on.lte.${today}),and(status.eq.paid,paid_on.is.null,occurred_on.gte.${month},occurred_on.lte.${today})`,
      )
      .order("occurred_on")
      .order("id")
      .range(from, to),
  );
}
