import { CLINIC } from "@/lib/clinic";

export interface PatientAppointmentIcsInput {
  calendarUid?: string | null;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM ou HH:MM:SS
  durationMinutes?: number;
  serviceName?: string | null;
  protocol?: string;
  location?: string;
  clinicPhone?: string;
  sequence?: number;
  status?: "TENTATIVE" | "CONFIRMED";
  dtstamp?: Date;
}

const escapeIcsText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const formatUtcStamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** Macapá (America/Belem) é UTC-3 fixo, sem horário de verão. */
function belemToUtcStamp(date: string, time: string, plusMinutes = 0): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return formatUtcStamp(new Date(Date.UTC(y, mo - 1, d, h + 3, mi + plusMinutes)));
}

/** Dobra linhas em 75 octetos UTF-8 (RFC 5545 §3.1) sem depender de Buffer Node. */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;

  const out: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + (out.length ? 74 : 75), bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    out.push(decoder.decode(bytes.subarray(start, end)));
    start = end;
  }
  return out.join("\r\n ");
}

/**
 * Gera UID fixo baseado em `calendarUid` do agendamento (resistente a remarcações),
 * usando data+hora apenas como fallback quando `calendarUid` não estiver disponível.
 */
export function buildPatientAppointmentIcsUid(input: {
  calendarUid?: string | null;
  date: string;
  time: string;
}): string {
  const uidRaw = (input.calendarUid || "").trim().toLowerCase();
  if (uidRaw) {
    return `appt-${uidRaw}@dramichelletiago.com.br`;
  }
  const cleanDate = input.date.replace(/[^0-9]/g, "");
  const cleanTime = input.time.slice(0, 5).replace(/[^0-9]/g, "");
  return `consulta-${cleanDate}-${cleanTime}@dramichelletiago.com.br`;
}

export function buildPatientAppointmentIcs(input: PatientAppointmentIcsInput): string {
  const service = (input.serviceName || "").trim() || "Consulta Odontológica";
  const location = (input.location || "").trim() || CLINIC.address;
  const clinicPhone = (input.clinicPhone || "").trim() || CLINIC.phone;
  const duration = input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : 60;
  const cleanTime = input.time.slice(0, 5);
  const uid = buildPatientAppointmentIcsUid({
    calendarUid: input.calendarUid,
    date: input.date,
    time: cleanTime,
  });
  const sequence =
    Number.isInteger(input.sequence) && (input.sequence ?? 0) >= 0 ? input.sequence! : 0;
  const status = input.status ?? "CONFIRMED";

  const descriptionParts = [
    `Serviço: ${service}`,
    input.protocol ? `Protocolo: ${input.protocol}` : null,
    `Telefone/WhatsApp do consultório: ${clinicPhone}`,
    "Dica: chegue com 10 minutos de antecedência e traga um documento com foto.",
  ].filter(Boolean);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dra. Michelle Barbosa Tiago//Agenda Paciente//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${formatUtcStamp(input.dtstamp ?? new Date())}`,
    `DTSTART:${belemToUtcStamp(input.date, cleanTime)}`,
    `DTEND:${belemToUtcStamp(input.date, cleanTime, duration)}`,
    `SUMMARY:${escapeIcsText(`Consulta Odontológica — ${CLINIC.shortName}`)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
    `STATUS:${status}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Lembrete: sua consulta odontológica é amanhã.",
    "TRIGGER:-PT24H",
    "END:VALARM",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Lembrete: sua consulta odontológica começa em 30 minutos.",
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function downloadPatientAppointmentIcs(input: PatientAppointmentIcsInput): void {
  const ics = buildPatientAppointmentIcs(input);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `consulta-dra-michelle-${input.date}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
