import { CLINIC, buildTimeSlots, formatLongDate, trimSeconds, weekdayOf } from "@/lib/clinic";
import { holidayFor } from "@/lib/holidays";
import { firstNameOf } from "@/lib/message-templates";

/**
 * Protocolo de confirmação em 3 toques (48h, véspera e no dia), adaptado do
 * "Protocolo de Confirmação 48h" (SouEla Academy). A mensagem é pergunta, não lembrete:
 * o paciente precisa responder. Assinatura: equipe da Dra. Michelle.
 */
export type Touch = "48h" | "24h" | "dia";

const TEAM = `da equipe da ${CLINIC.name}`;
export const CLINIC_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  CLINIC.address,
)}`;

export interface TouchAppointment {
  patient_name: string;
  appointment_date: string; // YYYY-MM-DD
  appointment_time: string; // HH:MM[:SS]
  status: string;
  duration_minutes?: number | null;
}

export function firstName(name: string): string {
  return firstNameOf(name, name);
}

/** "sexta-feira, 12/12" — curto para caber bem no WhatsApp. */
export function shortDate(isoDate: string): string {
  const weekday = formatLongDate(isoDate).split(",")[0];
  const [, m, d] = isoDate.split("-");
  return `${weekday}, ${d}/${m}`;
}

function duration(minutes?: number | null): string {
  const m = minutes && minutes > 0 ? minutes : 60;
  if (m < 60) return `${m} minutos`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h${String(rest).padStart(2, "0")}` : h === 1 ? "1 hora" : `${h} horas`;
}

/** Toque 1 — 48h antes: pergunta (com o link para confirmar com um toque). */
export function touch48hMessage(a: TouchAppointment, confirmUrl?: string): string {
  return (
    `Oi, ${firstName(a.patient_name)}! Aqui é ${TEAM}. ` +
    `Sua consulta com a Dra. Michelle está reservada para ${shortDate(a.appointment_date)}, ` +
    `às ${trimSeconds(a.appointment_time)}. Posso confirmar sua presença?` +
    (confirmUrl ? `\n\nÉ só responder aqui ou tocar no link: ${confirmUrl}` : "")
  );
}

/** Toque 2 — véspera, paciente já confirmou: detalhes e prazo para avisar mudança. */
export function touch24hConfirmedMessage(a: TouchAppointment): string {
  const hour = Number(a.appointment_time.slice(0, 2));
  // Consulta à tarde: dá para avisar até o meio-dia do próprio dia; de manhã, até a noite anterior.
  const deadline = hour >= 13 ? "até amanhã ao meio-dia" : "ainda hoje";
  return (
    `Oi, ${firstName(a.patient_name)}! Tudo certo para amanhã, às ${trimSeconds(a.appointment_time)}. ` +
    `A consulta dura em torno de ${duration(a.duration_minutes)}. ` +
    `Se tiver exames anteriores, pode trazer. Esse horário foi reservado só para você. ` +
    `Se algo mudar, me avisa ${deadline}, combinado?`
  );
}

/** Toque 2 — véspera, paciente não respondeu o toque 1 (antes ou no lugar da ligação). */
export function touch24hNoReplyMessage(a: TouchAppointment, confirmUrl?: string): string {
  return (
    `Oi, ${firstName(a.patient_name)}, aqui é ${TEAM}. Te mandamos uma mensagem e ficamos ` +
    `preocupados de não ter chegado. Sua consulta com a Dra. Michelle é amanhã, às ` +
    `${trimSeconds(a.appointment_time)}. Posso confirmar?` +
    (confirmUrl ? `\n\nÉ só responder aqui ou tocar no link: ${confirmUrl}` : "")
  );
}

/** Toque 2 — véspera, depois de ligar e o paciente não atender. */
export function touch24hMissedCallMessage(a: TouchAppointment): string {
  return (
    `Oi, ${firstName(a.patient_name)}! Tentamos te ligar agora para confirmar a sua consulta ` +
    `de amanhã, às ${trimSeconds(a.appointment_time)}. Me confirma por aqui, por favor? ` +
    `Assim garantimos o seu horário.`
  );
}

/** Toque 3 — no dia, algumas horas antes: acolhimento e localização. */
export function touchDayMessage(a: TouchAppointment, now = new Date()): string {
  const greeting = now.getHours() < 12 ? "Bom dia" : "Boa tarde";
  return (
    `${greeting}, ${firstName(a.patient_name)}! Estamos te esperando hoje às ` +
    `${trimSeconds(a.appointment_time)}. Segue a nossa localização: ${CLINIC_MAPS_URL}. ` +
    `Até daqui a pouco!`
  );
}

/** Desmarcação: nunca só "ok, cancelado" — já oferece o próximo horário livre. */
export function rescheduleMessage(
  name: string,
  slot: { date: string; time: string } | null,
): string {
  const offer = slot
    ? `O primeiro horário disponível seria ${shortDate(slot.date)}, às ${slot.time}. Fica bom para você?`
    : "Quer que eu veja um novo horário para você?";
  return `Oi, ${firstName(name)}! Entendo, imprevistos acontecem. ${offer}`;
}

/** Falta: acolhe antes de oferecer novo horário. */
export function noShowMessage(name: string, missedDate: string, today: string): string {
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const when =
    missedDate === yesterday.toISOString().slice(0, 10)
      ? "ontem"
      : `na consulta de ${shortDate(missedDate)}`;
  return (
    `Oi, ${firstName(name)}! Aqui é ${TEAM}. Sentimos sua falta ${when}. ` +
    `Está tudo bem com você? Se quiser, já vejo um novo horário.`
  );
}

/**
 * Primeiro horário do expediente livre a partir de amanhã (sem feriados, recessos e
 * horários ocupados). `occupied` = "YYYY-MM-DD HH:MM" das consultas ativas.
 */
export function nextAvailableSlot(
  fromDate: string,
  occupied: Set<string>,
  recesses: { start_date: string; end_date: string }[] = [],
  days = 30,
): { date: string; time: string } | null {
  const d = new Date(`${fromDate}T12:00:00Z`);
  for (let i = 1; i <= days; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    if (holidayFor(iso)) continue;
    if (recesses.some((r) => iso >= r.start_date && iso <= r.end_date)) continue;
    for (const time of buildTimeSlots(weekdayOf(iso))) {
      if (!occupied.has(`${iso} ${time}`)) return { date: iso, time };
    }
  }
  return null;
}

/** Qual toque cabe para a consulta, pela distância em dias até ela. */
export function touchFor(appointmentDate: string, today: string): Touch | null {
  const diff = Math.round(
    (new Date(`${appointmentDate}T12:00:00Z`).getTime() -
      new Date(`${today}T12:00:00Z`).getTime()) /
      86_400_000,
  );
  return diff === 2 ? "48h" : diff === 1 ? "24h" : diff === 0 ? "dia" : null;
}
