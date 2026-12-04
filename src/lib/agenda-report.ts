import { NO_SHOW_REASON, buildTimeSlots } from "@/lib/clinic";
import { holidayFor } from "@/lib/holidays";

export const BLOCK_SERVICE = "Bloqueio de Agenda";

export interface ReportAppointment {
  appointment_date: string; // YYYY-MM-DD
  appointment_time: string; // HH:MM[:SS]
  status: string;
  cancellation_reason: string | null;
  confirmed_at: string | null;
  patient_id: string | null;
  service_name: string;
}

export interface AgendaReport {
  scheduled: number; // consultas marcadas (sem bloqueios)
  completed: number;
  noShows: number;
  noShowsAfterConfirming: number; // confirmou e não veio
  cancellations: number; // desmarcou
  confirmed: number; // confirmou pelo link/painel
  firstVisits: number;
  slots: number; // horários de atendimento no período (sem feriados e bloqueios)
  occupied: number; // horários do expediente com consulta que não foi desmarcada
  outsideHours: number; // consultas marcadas fora do expediente (não entram na ocupação)
}

/** Percentual inteiro, sem dividir por zero. */
export function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  const d = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  for (; d <= last; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  return days;
}

/** Horários de atendimento do consultório entre as datas (inclusive), sem feriados. */
export function countSlots(start: string, end: string): number {
  return eachDay(start, end).reduce((sum, day) => {
    if (holidayFor(day)) return sum;
    return sum + buildTimeSlots(new Date(`${day}T12:00:00Z`).getUTCDay()).length;
  }, 0);
}

/**
 * Índices da agenda no período. `earlierPatients` são os pacientes que já tinham
 * consulta (não desmarcada) antes do início — o que sobra é primeira consulta.
 */
export function computeAgendaReport(
  appointments: ReportAppointment[],
  start: string,
  end: string,
  earlierPatients: Set<string>,
): AgendaReport {
  const inRange = appointments.filter(
    (a) => a.appointment_date >= start && a.appointment_date <= end,
  );
  const blocks = inRange.filter((a) => a.service_name === BLOCK_SERVICE).length;
  const visits = inRange.filter((a) => a.service_name !== BLOCK_SERVICE);
  const isNoShow = (a: ReportAppointment) =>
    a.status === "cancelled" && a.cancellation_reason === NO_SHOW_REASON;

  const noShows = visits.filter(isNoShow);
  const seen = new Set<string>();
  let firstVisits = 0;
  for (const a of [...visits].sort((x, y) =>
    x.appointment_date.localeCompare(y.appointment_date),
  )) {
    if (!a.patient_id || a.status === "cancelled" || earlierPatients.has(a.patient_id)) continue;
    if (seen.has(a.patient_id)) continue;
    seen.add(a.patient_id);
    firstVisits++;
  }

  return {
    scheduled: visits.length,
    completed: visits.filter((a) => a.status === "completed").length,
    noShows: noShows.length,
    noShowsAfterConfirming: noShows.filter((a) => a.confirmed_at).length,
    cancellations: visits.filter((a) => a.status === "cancelled" && !isNoShow(a)).length,
    confirmed: visits.filter((a) => a.confirmed_at || a.status === "confirmed").length,
    firstVisits,
    slots: Math.max(0, countSlots(start, end) - blocks),
    ...occupancy(visits.filter((a) => a.status !== "cancelled")),
  };
}

/** Horários do expediente ocupados (cada hora conta uma vez) e consultas fora dele. */
function occupancy(active: ReportAppointment[]) {
  const used = new Set<string>();
  let outsideHours = 0;
  for (const a of active) {
    const hour = `${a.appointment_time.slice(0, 2)}:00`;
    const slots = buildTimeSlots(new Date(`${a.appointment_date}T12:00:00Z`).getUTCDay());
    if (slots.includes(hour) && !holidayFor(a.appointment_date)) {
      used.add(`${a.appointment_date} ${hour}`);
    } else {
      outsideHours++;
    }
  }
  return { occupied: used.size, outsideHours };
}

/** Primeiro e último dia do mês ("2026-12" → ["2026-12-01", "2026-12-31"]). */
export function monthRange(month: string): [string, string] {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, "0")}`];
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
}
