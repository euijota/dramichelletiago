import { trimSeconds } from "./clinic";

interface AppointmentCardSource {
  appointment_date: string;
  appointment_time: string;
  appointment_plan?: string | null;
  duration_minutes?: number | null;
}

const weekdayPt = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "UTC",
});

function formatConfirmationDate(date: string): string {
  const [year, month, day] = date.split("-");
  const calendarDate = new Date(`${date}T12:00:00Z`);
  return year && month && day && Number.isFinite(calendarDate.getTime())
    ? `${weekdayPt.format(calendarDate)}, ${day}/${month}/${year}`
    : "Data não informada";
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "hora" : "horas"}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? "minuto" : "minutos"}`);
  return parts.join(" e ");
}

export function confirmationCardDetails(appointment: AppointmentCardSource) {
  const recordedDuration = appointment.duration_minutes;
  const durationMinutes =
    typeof recordedDuration === "number" &&
    Number.isInteger(recordedDuration) &&
    recordedDuration > 0
      ? recordedDuration
      : 60;
  return {
    date: formatConfirmationDate(appointment.appointment_date),
    time: trimSeconds(appointment.appointment_time),
    plan: appointment.appointment_plan?.trim() || "Não informado",
    duration: formatDuration(durationMinutes),
    durationMinutes,
  };
}

export function confirmationPatientActions(
  status: string,
  allowedActions: readonly ("confirm" | "cancel")[],
) {
  return {
    canConfirm: status === "pending" && allowedActions.includes("confirm"),
    canRescheduleOrCancel:
      (status === "pending" || status === "confirmed") && allowedActions.includes("cancel"),
  };
}
