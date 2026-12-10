/** Shared, serialisable clinic constants used by both public and admin views. */

export const BOOKING_URL = "/agendar";

export const CLINIC = {
  name: "Dra. Michelle Barbosa Tiago",
  shortName: "Dra. Michelle Tiago",
  role: "Cirurgiã-Dentista",
  cro: "CRO-AP 596",
  phone: "(96) 98111-1157",
  whatsapp: "5596981111157",
  email: "dramichellebarbosatiago@gmail.com",
  address: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP",
  addressLine: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada",
  cityState: "Macapá/AP",
  city: "Macapá, Amapá",
  hours: "Seg, ter e qui das 15h às 18h · Qua, sex e sáb das 9h às 12h",
} as const;

const WEEKDAY_LABELS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

/** Opening hours per weekday index (0 = domingo). Empty array = fechado. */
const OPENING_HOURS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[15, 18]],
  2: [[15, 18]],
  3: [[9, 12]],
  4: [[15, 18]],
  5: [[9, 12]],
  6: [[9, 12]],
};

export const SCHEDULE_SUMMARY = [
  { day: "Segunda-feira", hours: "15h às 18h" },
  { day: "Terça-feira", hours: "15h às 18h" },
  { day: "Quarta-feira", hours: "9h às 12h" },
  { day: "Quinta-feira", hours: "15h às 18h" },
  { day: "Sexta-feira", hours: "9h às 12h" },
  { day: "Sábado", hours: "9h às 12h" },
  { day: "Domingo", hours: "Fechado" },
] as const;

/** Convênios odontológicos atendidos no consultório. */
export const INSURANCE_PLANS = [
  "BB Dental",
  "Bradesco Dental",
  "Amil Dental",
  "Odonto Santander",
  "Odontoprev",
  "HapVida",
  "SulAmérica",
] as const;

// Nomes que o cadastro gravava antes de usar INSURANCE_PLANS.
const LEGACY_INSURANCE_NAMES: Record<string, string[]> = {
  "Bradesco Dental": ["BRADESCO"],
  PARTICULAR: ["Particular"],
};

/** Valores de `patients.insurance` que contam como o plano escolhido no filtro. */
export function insuranceFilterValues(plan: string): string[] {
  return [...new Set([plan, plan.toUpperCase(), ...(LEGACY_INSURANCE_NAMES[plan] ?? [])])];
}

export const STATUS_LABELS: Record<string, string> = {
  pending: "Agendado",
  confirmed: "Confirmado",
  cancelled: "Desmarcado",
  completed: "Concluído",
};

/** Falta é gravada como cancelamento com este motivo (sem status próprio no banco). */
export const NO_SHOW_REASON = "Faltou";

export function appointmentStatusLabel(appointment: {
  status: string;
  cancellation_reason?: string | null;
}): string {
  if (appointment.status === "cancelled" && appointment.cancellation_reason === NO_SHOW_REASON) {
    return "Faltou";
  }
  return STATUS_LABELS[appointment.status] ?? appointment.status;
}

export interface ClinicService {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
}

/** Fallback estático de serviços para SSR e renderização imediata. */
export const DEFAULT_SERVICES: ClinicService[] = [
  {
    id: "1",
    name: "Esthetic Aligner (Alinhadores Invisíveis)",
    description:
      "Ortodontia estética com alinhadores transparentes sob medida para alinhar os dentes com discrição.",
    duration_minutes: 60,
  },
  {
    id: "2",
    name: "Clareamento Dental",
    description:
      "Técnica combinada (consultório + caseiro) para dentes iluminados de forma segura e duradoura.",
    duration_minutes: 60,
  },
  {
    id: "3",
    name: "Facetas em Resina / Restauração Estética",
    description:
      "Esculpidas manualmente para harmonizar a forma, a cor e a textura dos dentes com naturalidade.",
    duration_minutes: 90,
  },
  {
    id: "4",
    name: "Harmonização Orofacial (HOF / Fios PDO)",
    description:
      "Procedimentos estéticos faciais e fios de sustentação PDO para rejuvenescimento e equilíbrio dos traços.",
    duration_minutes: 60,
  },
  {
    id: "5",
    name: "Laserterapia",
    description:
      "Aplicação de laser terapêutico para alívio de dor, cicatrização acelerada e bioestimulação tecidual.",
    duration_minutes: 45,
  },
  {
    id: "6",
    name: "Avaliação Odontológica (Adultos e Crianças)",
    description:
      "Consulta inicial completa com exame clínico minucioso e plano de tratamento personalizado.",
    duration_minutes: 60,
  },
];

/** 1-hour slots for a given weekday, following the clinic's opening hours. */
export function buildTimeSlots(weekday?: number): string[] {
  const ranges =
    weekday === undefined
      ? ([
          [9, 12],
          [15, 18],
        ] as Array<[number, number]>)
      : (OPENING_HOURS[weekday] ?? []);
  const slots: string[] = [];
  for (const [start, end] of ranges) {
    for (let minutes = start * 60; minutes < end * 60; minutes += 60) {
      const h = String(Math.floor(minutes / 60)).padStart(2, "0");
      const m = String(minutes % 60).padStart(2, "0");
      slots.push(`${h}:${m}`);
    }
  }
  return slots;
}

export type PanelShiftId = "manha" | "tarde" | "noite";

export interface PanelShiftConfig {
  id: PanelShiftId;
  label: string;
  shortLabel: string;
  startMinutes: number;
  endMinutes: number;
}

/** Faixas de turno liberadas exclusivamente no painel administrativo (de 15 em 15 min). */
export const PANEL_SHIFTS: readonly PanelShiftConfig[] = [
  {
    id: "manha",
    label: "Manhã (07h–11h45)",
    shortLabel: "Manhã",
    startMinutes: 7 * 60,
    endMinutes: 11 * 60 + 45,
  },
  {
    id: "tarde",
    label: "Tarde (12h–17h45)",
    shortLabel: "Tarde",
    startMinutes: 12 * 60,
    endMinutes: 17 * 60 + 45,
  },
  {
    id: "noite",
    label: "Noite (18h–21h)",
    shortLabel: "Noite",
    startMinutes: 18 * 60,
    endMinutes: 21 * 60,
  },
] as const;

/** Turno inicial sugerido para o painel conforme o dia da semana (Seg/Ter/Qui = tarde; demais = manhã). */
export function defaultPanelShiftForWeekday(weekday: number): PanelShiftId {
  return weekday === 1 || weekday === 2 || weekday === 4 ? "tarde" : "manha";
}

/**
 * Horários de 15 em 15 minutos disponíveis exclusivamente no painel administrativo
 * para permitir inversão de turnos e encaixes sem alterar a agenda online pública.
 */
export function buildPanelTimeSlots(options?: {
  shift?: PanelShiftId;
  stepMinutes?: number;
  includeTime?: string;
}): string[] {
  const step = options?.stepMinutes && options.stepMinutes > 0 ? options.stepMinutes : 15;
  const shiftConfig = options?.shift
    ? PANEL_SHIFTS.find((item) => item.id === options.shift)
    : undefined;
  const startMinutes = shiftConfig ? shiftConfig.startMinutes : 7 * 60;
  const endMinutes = shiftConfig ? shiftConfig.endMinutes : 21 * 60;

  const slots: string[] = [];
  for (let minutes = startMinutes; minutes <= endMinutes; minutes += step) {
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    slots.push(`${h}:${m}`);
  }

  const rawInclude = options?.includeTime ? trimSeconds(options.includeTime.trim()) : "";
  if (/^\d{2}:\d{2}$/.test(rawInclude) && !slots.includes(rawInclude)) {
    const [ih, im] = rawInclude.split(":").map(Number);
    const total = ih * 60 + im;
    if (!shiftConfig || (total >= startMinutes && total <= endMinutes)) {
      slots.push(rawInclude);
      slots.sort();
    }
  }

  return slots;
}

/** Weekday index (0 = domingo) for an ISO date string, timezone-safe. */
export function weekdayOf(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** "2026-07-30" → "quinta-feira, 30 de julho" */
export function formatLongDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(y, m - 1, d));
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(y, m - 1, d));
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - offset);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function trimSeconds(time: string): string {
  return time.slice(0, 5);
}

/** Gerador de link de sincronização para Google Agenda (Duração 1h). */
export function buildGoogleCalendarUrl(
  title: string,
  isoDate: string,
  timeHHMM: string,
  details: string,
): string {
  const cleanDate = isoDate.replace(/-/g, "");
  const [hStr, mStr] = timeHHMM.split(":");
  const h = Number(hStr);
  const startH = String(h).padStart(2, "0");
  const endH = String(h + 1).padStart(2, "0");
  const m = String(mStr || "00").padStart(2, "0");

  const dates = `${cleanDate}T${startH}${m}00/${cleanDate}T${endH}${m}00`;

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: dates,
    details: details,
    location: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export interface ICSEvent {
  date: string;
  time: string;
  summary: string;
  description?: string;
}

/** Parser para extrair agendamentos de feeds iCal (.ics do Google Agenda).
 *  Converte datas/horas UTC (sufixo Z) para o fuso de Macapá (UTC-3).
 */
export function parseICSFeed(icsData: string): ICSEvent[] {
  const events: ICSEvent[] = [];
  const seen = new Set<string>();

  // Unfold folded lines in iCal format
  const unfolded = icsData.replace(/\r\n\s/g, "").replace(/\n\s/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT");

  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i];

    // Match DTSTART with optional parameters like TZID or VALUE=DATE
    const dtstartMatch = block.match(/DTSTART(?:;[^:]*)?:(\d{8})(?:T(\d{2})(\d{2})(\d{2})(Z?))?/);
    const summaryMatch = block.match(/SUMMARY:(.*)/);
    const descMatch = block.match(/DESCRIPTION:(.*?)(?=\r?\n[A-Z-]+:|$)/s);

    if (dtstartMatch) {
      const rawDate = dtstartMatch[1]; // ex: "20260804"
      const rawH = dtstartMatch[2]; // ex: "18"
      const rawM = dtstartMatch[3]; // ex: "00"
      const isUTC =
        dtstartMatch[5] === "Z" ||
        block.includes("TZID=UTC") ||
        block.includes("Z\n") ||
        block.includes("Z\r");

      const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
      let time = "09:00";

      if (rawH !== undefined && rawM !== undefined) {
        let hInt = parseInt(rawH, 10);
        if (isUTC) {
          // Converte UTC (ex: 18:00Z) → Macapá UTC-3 (15:00)
          hInt = (hInt - 3 + 24) % 24;
        }
        time = `${String(hInt).padStart(2, "0")}:${rawM}`;
      }

      const summary = summaryMatch ? summaryMatch[1].trim() : "Compromisso Google Agenda";
      const description = descMatch
        ? descMatch[1].replace(/\\n/g, "\n").replace(/\\,/g, ",").trim()
        : "";
      const key = `${date}|${time}|${summary}`;

      if (!seen.has(key)) {
        seen.add(key);
        events.push({ date, time, summary, description });
      }
    }
  }

  return events;
}
