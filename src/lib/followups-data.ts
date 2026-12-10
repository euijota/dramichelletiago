import { supabase } from "@/integrations/supabase/client";
import { addDays, toISODate } from "@/lib/clinic";
import { fetchAll } from "@/lib/fetch-all";
import { parseOrcamentoInfo } from "@/lib/crc";
import { type FollowUpInput, type FollowUpItem, buildFollowUps } from "@/lib/followups";

const MAX = 4999;

/** Busca no banco tudo o que a fila precisa e monta a lista do dia. */
export async function loadFollowUps(): Promise<FollowUpItem[]> {
  const today = toISODate(new Date());
  const ago = (days: number) => toISODate(addDays(new Date(), -days));

  const [future, cancelled, planned, recentVisits, budgets, returns, contacts] = await Promise.all([
    supabase
      .from("appointments")
      .select("patient_id, patient_phone")
      .gte("appointment_date", today)
      .in("status", ["pending", "confirmed"])
      .range(0, MAX),
    supabase
      .from("appointments")
      .select(
        "patient_id, patient_name, patient_phone, appointment_date, cancellation_reason, service_name",
      )
      .eq("status", "cancelled")
      .gte("appointment_date", ago(60))
      .lt("appointment_date", today)
      .range(0, MAX),
    supabase
      .from("odontogram_procedures")
      .select("odontograms(patient_id)")
      .eq("status", "planned")
      .range(0, MAX),
    // Passa de 1000 linhas em um ano de agenda cheia: precisa paginar.
    fetchAll<{ patient_id: string | null }>((from, to) =>
      supabase
        .from("appointments")
        .select("patient_id")
        .eq("status", "completed")
        .gte("appointment_date", ago(365))
        .not("patient_id", "is", null)
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("clinical_records")
      .select("patient_id, record_date, title, content")
      .eq("record_type", "orcamento")
      .gte("record_date", ago(120))
      .range(0, MAX),
    supabase
      .from("patients")
      .select("id, return_alert_date")
      .lte("return_alert_date", today)
      .range(0, MAX),
    supabase
      .from("crm_followups")
      .select("patient_id, phone_digits, outcome, contacted_at")
      .gte("contacted_at", ago(90))
      .range(0, MAX),
  ]);
  for (const r of [future, cancelled, planned, budgets, returns, contacts]) {
    if (r.error) throw new Error(r.error.message);
  }

  // Tratamento parado: procedimento planejado e paciente atendido no último ano.
  const visited = new Set(recentVisits.map((r) => r.patient_id));
  const plannedPatientIds = [
    ...new Set(
      (planned.data ?? [])
        .map((r) => (r.odontograms as { patient_id: string } | null)?.patient_id)
        .filter((id): id is string => !!id && visited.has(id)),
    ),
  ];
  const pendingBudgets = (budgets.data ?? []).filter(
    (b) => parseOrcamentoInfo(b.title, b.content).status === "pendente",
  );
  const dueReturns = (returns.data ?? []).map((r) => ({
    patient_id: r.id,
    return_alert_date: r.return_alert_date as string,
  }));
  const visits = (cancelled.data ?? []).filter((a) => a.service_name !== "Bloqueio de Agenda");

  const ids = [
    ...new Set([
      ...visits.map((a) => a.patient_id).filter((id): id is string => !!id),
      ...plannedPatientIds,
      ...pendingBudgets.map((b) => b.patient_id),
      ...dueReturns.map((r) => r.patient_id),
    ]),
  ];
  const patients: FollowUpInput["patients"] = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("patients")
      .select("id, name, phone, record_number")
      .in("id", ids.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const p of data ?? []) patients.set(p.id, p);
  }

  return buildFollowUps({
    today,
    futureAppointments: future.data ?? [],
    cancelled: visits,
    plannedPatientIds,
    pendingBudgets,
    dueReturns,
    patients,
    contacts: (contacts.data ?? []) as FollowUpInput["contacts"],
  });
}
