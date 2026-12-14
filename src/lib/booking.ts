import { z } from "zod";
import { getPatientAge, isMinorPatient } from "@/lib/patient-guardians";

/** Versão do aviso de privacidade mostrado no agendamento (data da política em /privacidade). */
export const PRIVACY_NOTICE_VERSION = "2026-12-14";

const BOOKING_PROTOCOL_PATTERN = /^AG-[0-9A-Za-z]{6,12}$/;

const bookingProtocolSchema = z.string().regex(BOOKING_PROTOCOL_PATTERN, "Protocolo inválido");

const patientEmailSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || null : value),
  z.string().email("E-mail inválido").nullable(),
);

/** Data de nascimento possível: existe no calendário, não é futura e não passa de 120 anos. */
export function isValidBirthDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const age = getPatientAge(value);
  return age !== null && age <= 120;
}

export const bookingSchema = z
  .object({
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
    appointmentTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Horário inválido (HH:MM)"),
    patientName: z.string().min(2, "Nome muito curto").max(120),
    patientBirthDate: z
      .string()
      .refine(isValidBirthDate, "Data de nascimento inválida. Confira o dia, o mês e o ano."),
    /** Obrigatório quando o paciente tem menos de 18 anos; descartado nos demais casos. */
    guardianName: z.string().trim().max(120).nullish(),
    patientPhone: z.string().min(8, "Telefone inválido").max(20),
    patientEmail: patientEmailSchema,
    serviceName: z.string().min(2).max(120),
    notes: z.string().max(1000).optional().default(""),
    protocol: bookingProtocolSchema,
    // Ciência do aviso (não é "consentimento para tudo"): o servidor grava versão e data/hora.
    privacyNoticeVersion: z.literal(PRIVACY_NOTICE_VERSION),
  })
  .refine(
    (booking) =>
      !isMinorPatient(booking.patientBirthDate) || (booking.guardianName ?? "").length >= 3,
    {
      path: ["guardianName"],
      message: "Para menor de 18 anos, informe o nome do responsável legal.",
    },
  )
  .transform((booking) => ({
    ...booking,
    guardianName: isMinorPatient(booking.patientBirthDate) ? booking.guardianName || null : null,
  }));

export type BookingPayload = z.infer<typeof bookingSchema>;

export function isBookingProtocol(value: string): boolean {
  return BOOKING_PROTOCOL_PATTERN.test(value);
}

export function generateBookingProtocol(
  generateUuid: () => string = () => crypto.randomUUID(),
): string {
  const suffix = generateUuid().replace(/-/g, "").slice(0, 8).toUpperCase();
  const protocol = `AG-${suffix}`;

  return bookingProtocolSchema.parse(protocol);
}

export function normalizePatientEmail(value: string): string | null {
  return patientEmailSchema.parse(value);
}

function timeToMinutes(timeHHMM: string): number {
  const [hh, mm] = timeHHMM.split(":").map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

export function doAppointmentsOverlap(
  startA: string,
  durationA: number = 60,
  startB: string,
  durationB: number = 60,
): boolean {
  const minStartA = timeToMinutes(startA);
  const minEndA = minStartA + durationA;

  const minStartB = timeToMinutes(startB);
  const minEndB = minStartB + durationB;

  return minStartA < minEndB && minEndA > minStartB;
}
