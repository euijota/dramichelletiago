import { formatAppointmentPlan } from "./appointment-plan";
import { CLINIC, trimSeconds } from "./clinic";
import { buildWhatsAppUniversalUrl } from "./crc";
import { renderTemplate, type MessageTemplate } from "./message-templates";
import { formatBrazilianDate } from "./reminders";

// Slot fixo, separado do template de lembretes automáticos já existente.
export const AGENDA_CONFIRMATION_TEMPLATE_ID = "ec4c86e2-6cf9-49d3-b56f-2bd6cbf86778";
export const AGENDA_CONFIRMATION_TEMPLATE_NAME = "Confirmação na Véspera — 24h (Agenda manual)";
export const AGENDA_CONFIRMATION_BODY = `Oi, *{{patient_first_name}}*! Aqui é da equipe da Dra. Michelle Barbosa Tiago. 🦷

Sua consulta está reservada para:
📅 *{{appointment_date_formatted}}*, às *{{appointment_time}}*
🩺 Plano: {{appointment_plan}}
📍 {{clinic_address}}

Esse horário é exclusivo seu, e nossa agenda está bem procurada. *Posso confirmar sua presença ainda hoje?* É só responder aqui ou tocar no link:
{{confirmation_link}}

Se não conseguir vir, me avise por aqui para liberarmos o horário para outro paciente que está aguardando. 🤍`;

export const AGENDA_CONFIRMATION_TEMPLATE: MessageTemplate = {
  id: AGENDA_CONFIRMATION_TEMPLATE_ID,
  name: AGENDA_CONFIRMATION_TEMPLATE_NAME,
  type: "reminder_24h",
  channel: "whatsapp",
  body: AGENDA_CONFIRMATION_BODY,
  is_active: true,
  is_default: false,
  quick_whatsapp_key: "manual",
  created_at: "",
  updated_at: "",
};

type AppointmentDraftSource = {
  patient_name: string;
  patient_phone: string | null;
  appointment_date: string;
  appointment_time: string;
  service_name: string;
};

export function buildAgendaConfirmationWhatsAppUrl(
  appointment: AppointmentDraftSource,
  confirmationLink: string,
  body = AGENDA_CONFIRMATION_BODY,
): string {
  const link = new URL(confirmationLink);
  if (
    link.origin !== "https://dramichelletiago.com.br" ||
    !/^\/confirmar\/[A-Za-z0-9_-]+$/.test(link.pathname) ||
    link.search ||
    link.hash
  ) {
    throw new Error("Link de confirmação inválido.");
  }
  const plan = formatAppointmentPlan(null, appointment.service_name);
  const message = renderTemplate(body, {
    patient_name: appointment.patient_name,
    appointment_date: appointment.appointment_date,
    appointment_date_formatted: formatBrazilianDate(appointment.appointment_date),
    appointment_time: trimSeconds(appointment.appointment_time),
    original_appointment_date_formatted: formatBrazilianDate(appointment.appointment_date),
    original_appointment_time: trimSeconds(appointment.appointment_time),
    appointment_plan: plan,
    plan,
    service_name: appointment.service_name,
    clinic_name: CLINIC.name,
    clinic_short_name: CLINIC.shortName,
    clinic_address: CLINIC.address,
    clinic_phone: CLINIC.phone,
    clinic_whatsapp: CLINIC.whatsapp,
    confirmation_link: confirmationLink,
    cancellation_link: `${link.origin}${link.pathname.replace(/^\/confirmar\//, "/cancelar/")}`,
    protocol: "",
    notes: "",
    booking_url: "https://dramichelletiago.com.br/agendar",
    google_review_link: "https://g.page/r/CfHvq6i_EJLKEBM/review",
  });
  const draft = message.includes(confirmationLink) ? message : `${message}\n\n${confirmationLink}`;
  const url = buildWhatsAppUniversalUrl(appointment.patient_phone, draft);
  if (url === "#") throw new Error("Telefone não disponível.");
  return url;
}
