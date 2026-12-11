import { NO_SHOW_REASON } from "@/lib/clinic";
import { noShowMessage, rescheduleMessage } from "@/lib/confirmation-protocol";
import { firstNameOf } from "@/lib/message-templates";

export type FollowUpReason = "falta" | "desmarcou" | "tratamento" | "orcamento" | "retorno";
export type FollowUpOutcome = "agendou" | "retornar" | "sem_resposta" | "sem_interesse";

export const REASON_LABELS: Record<FollowUpReason, string> = {
  falta: "Faltou e não remarcou",
  desmarcou: "Desmarcou e não remarcou",
  tratamento: "Tratamento sem próxima consulta",
  orcamento: "Orçamento em aberto",
  retorno: "Retorno vencido",
};

export const OUTCOME_LABELS: Record<FollowUpOutcome, string> = {
  agendou: "Agendou",
  retornar: "Pediu para retornar depois",
  sem_resposta: "Sem resposta",
  sem_interesse: "Sem interesse",
};

/** Ordem de prioridade: quem já tinha horário e não veio vem primeiro. */
const PRIORITY: FollowUpReason[] = ["falta", "desmarcou", "tratamento", "orcamento", "retorno"];

/** Dias em que a pessoa some da fila depois de um contato registrado. */
const SNOOZE_DAYS: Record<FollowUpOutcome, number> = {
  agendou: 30,
  retornar: 15,
  sem_resposta: 3,
  sem_interesse: 90,
};

export interface FollowUpInput {
  today: string; // YYYY-MM-DD
  futureAppointments: { patient_id: string | null; patient_phone: string }[];
  cancelled: {
    patient_id: string | null;
    patient_name: string;
    patient_phone: string;
    appointment_date: string;
    cancellation_reason: string | null;
  }[];
  plannedPatientIds: string[];
  pendingBudgets: { patient_id: string; record_date: string; title: string | null }[];
  dueReturns: { patient_id: string; return_alert_date: string }[];
  patients: Map<string, { name: string; phone: string | null; record_number: number | null }>;
  contacts: {
    patient_id: string | null;
    phone_digits: string | null;
    outcome: FollowUpOutcome;
    contacted_at: string;
  }[];
}

export interface FollowUpItem {
  key: string; // paciente ou telefone
  patientId: string | null;
  name: string;
  phone: string | null;
  recordNumber: number | null;
  reason: FollowUpReason;
  since: string; // data do fato que gerou o follow-up
  detail: string | null;
}

/** Só os dígitos finais do celular, para casar "(96) 98111-1157" com "+5596981111157". */
export function phoneKey(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 8 ? d.slice(-9) : null;
}

function daysBetween(fromIso: string, toDate: string): number {
  return Math.floor(
    (new Date(`${toDate}T12:00:00Z`).getTime() - new Date(fromIso).getTime()) / 86_400_000,
  );
}

/**
 * Fila de follow-up do dia: uma linha por paciente, pelo motivo mais urgente. Fica de fora
 * quem já tem consulta marcada ou foi contatado há pouco (conforme o resultado registrado).
 */
export function buildFollowUps(input: FollowUpInput): FollowUpItem[] {
  const scheduledIds = new Set(input.futureAppointments.map((a) => a.patient_id).filter(Boolean));
  const scheduledPhones = new Set(
    input.futureAppointments.map((a) => phoneKey(a.patient_phone)).filter(Boolean),
  );
  const snoozed = new Set<string>();
  for (const c of input.contacts) {
    if (daysBetween(c.contacted_at, input.today) < SNOOZE_DAYS[c.outcome]) {
      if (c.patient_id) snoozed.add(c.patient_id);
      if (c.phone_digits) snoozed.add(c.phone_digits);
    }
  }

  const items = new Map<string, FollowUpItem>();
  const offer = (item: FollowUpItem) => {
    const phone = phoneKey(item.phone);
    if (item.patientId && scheduledIds.has(item.patientId)) return;
    if (phone && scheduledPhones.has(phone)) return;
    if (snoozed.has(item.key) || (phone && snoozed.has(phone))) return;
    const current = items.get(item.key);
    const better =
      !current ||
      PRIORITY.indexOf(item.reason) < PRIORITY.indexOf(current.reason) ||
      (item.reason === current.reason && item.since > current.since);
    if (better) items.set(item.key, item);
  };
  const fromPatient = (
    id: string,
    reason: FollowUpReason,
    since: string,
    detail: string | null,
  ) => {
    const p = input.patients.get(id);
    if (!p) return; // arquivado ou sem acesso
    offer({
      key: id,
      patientId: id,
      name: p.name,
      phone: p.phone,
      recordNumber: p.record_number,
      reason,
      since,
      detail,
    });
  };

  for (const a of input.cancelled) {
    const reason: FollowUpReason = a.cancellation_reason === NO_SHOW_REASON ? "falta" : "desmarcou";
    if (a.patient_id && input.patients.has(a.patient_id)) {
      fromPatient(a.patient_id, reason, a.appointment_date, null);
    } else {
      const key = phoneKey(a.patient_phone);
      if (!key) continue;
      offer({
        key,
        patientId: null,
        name: a.patient_name,
        phone: a.patient_phone,
        recordNumber: null,
        reason,
        since: a.appointment_date,
        detail: null,
      });
    }
  }
  for (const id of input.plannedPatientIds) fromPatient(id, "tratamento", input.today, null);
  for (const b of input.pendingBudgets)
    fromPatient(b.patient_id, "orcamento", b.record_date.slice(0, 10), b.title);
  for (const r of input.dueReturns) fromPatient(r.patient_id, "retorno", r.return_alert_date, null);

  return [...items.values()].sort(
    (x, y) =>
      PRIORITY.indexOf(x.reason) - PRIORITY.indexOf(y.reason) || y.since.localeCompare(x.since),
  );
}

/** Mensagem pronta para o WhatsApp, conforme o motivo. */
export function followUpMessage(
  item: FollowUpItem,
  nextSlot: { date: string; time: string } | null = null,
  today = new Date().toISOString().slice(0, 10),
): string {
  const first = firstNameOf(item.name, "tudo bem");
  const hello = `Olá, ${first}! Aqui é da equipe da Dra. Michelle Barbosa Tiago.`;
  switch (item.reason) {
    // Protocolo de confirmação: acolher a falta e, na desmarcação, já oferecer horário.
    case "falta":
      return noShowMessage(item.name, item.since, today);
    case "desmarcou":
      return rescheduleMessage(item.name, nextSlot);
    case "tratamento":
      return `${hello} Estamos acompanhando o seu tratamento e queremos deixar reservado o horário da sua próxima etapa. Qual dia e turno ficam melhores para você?`;
    case "orcamento":
      return `${hello} Como você está? Ficou alguma dúvida sobre o plano de tratamento que a Dra. Michelle preparou para você? Se quiser iniciar, já reservamos um horário exclusivo para o seu atendimento.`;
    case "retorno":
      return `${hello} Chegou o período do seu retorno preventivo para mantermos a saúde do seu sorriso em dia! Qual dia e turno ficam melhores para reservarmos seu horário?`;
  }
}
