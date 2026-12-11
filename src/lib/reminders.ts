/**
 * Reminder system utilities
 * Templates and helpers for appointment reminders
 */

import { firstNameOf } from "@/lib/message-templates";

export interface ReminderData {
  patientName: string;
  appointmentDate: string;
  appointmentTime: string;
  serviceName: string;
  appointmentId?: string;
  confirmationToken?: string;
  cancellationToken?: string;
  confirmUrl?: string;
}

export function buildConfirmationLinks(
  appointmentId?: string,
  confirmationToken?: string,
  cancellationToken?: string,
) {
  const baseUrl = "https://dramichelletiago.com.br";
  // Links de ação só existem com token assinado emitido pelo servidor.
  // Sem token, nunca montar um link a partir do ID da consulta.
  void appointmentId;
  const confirmToken = confirmationToken || "";
  const cancelToken = cancellationToken || "";
  return {
    confirmUrl: confirmToken ? `${baseUrl}/confirmar/${confirmToken}` : `${baseUrl}/agendar`,
    cancelUrl: cancelToken ? `${baseUrl}/cancelar/${cancelToken}` : `${baseUrl}/agendar`,
    rescheduleUrl: `${baseUrl}/agendar`,
  };
}

/**
 * Remove "(Plano: )" vazio que pode existir em registros antigos de agendamento
 */
export function formatServiceNameForMessage(serviceName: string): string {
  return serviceName
    .replace(/\s*\(\s*Plano:\s*\)\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Builds WhatsApp reminder message (24h before appointment) with a SINGLE confirmation link
 */
export function buildWhatsAppReminderMessage(data: ReminderData): string {
  const firstName = firstNameOf(data.patientName, data.patientName);
  const dateFormatted = formatBrazilianDate(data.appointmentDate);
  const serviceName = formatServiceNameForMessage(data.serviceName);
  const confirmUrl =
    data.confirmUrl ||
    buildConfirmationLinks(data.appointmentId, data.confirmationToken, data.cancellationToken)
      .confirmUrl;

  return (
    // Protocolo de confirmação: é pergunta, não lembrete — o paciente precisa responder.
    `Oi, *${firstName}*! Aqui é da equipe da Dra. Michelle Barbosa Tiago. 🦷\n\n` +
    `Sua consulta está reservada para:\n` +
    `📅 *${dateFormatted}*, às *${data.appointmentTime}*\n` +
    `🩺 ${serviceName}\n` +
    `📍 Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP\n\n` +
    `Esse horário é exclusivo seu. *Posso confirmar sua presença?* É só responder aqui ou tocar no link:\n` +
    `${confirmUrl}`
  );
}

/**
 * Builds email reminder message (24h before appointment)
 */
export function buildEmailReminderMessage(data: ReminderData): string {
  const firstName = firstNameOf(data.patientName, data.patientName);
  const dateFormatted = formatBrazilianDate(data.appointmentDate);
  const serviceName = formatServiceNameForMessage(data.serviceName);

  return (
    `🦷 LEMBRETE DE CONSULTA\n\n` +
    `Olá, ${firstName}!\n\n` +
    `Sua consulta está reservada exclusivamente para amanhã — estamos preparando tudo para receber você:\n\n` +
    `📅 Data: ${dateFormatted}\n` +
    `⏰ Horário: ${data.appointmentTime}\n` +
    `🩺 Serviço: ${serviceName}\n\n` +
    `🏥 Local: Consultório Dra. Michelle Barbosa Tiago\n` +
    `📍 Macapá, Amapá\n\n` +
    `⚠️ IMPORTANTE:\n` +
    `- Recomendamos chegar com 10 minutos de antecedência\n` +
    `- Traga seus documentos e carteirinha do convênio (se aplicável)\n` +
    `- Esse horário é exclusivo seu: se algum imprevisto acontecer, por favor nos avise com antecedência para reagendarmos\n\n` +
    `Estamos te aguardando! Qualquer dúvida, fale conosco.\n\n` +
    `Atenciosamente,\n` +
    `Dra. Michelle Barbosa Tiago\n` +
    `Cirurgiã-Dentista`
  );
}

/**
 * Builds WhatsApp reminder URL
 */
export function buildWhatsAppReminderUrl(phone: string, data: ReminderData): string {
  const message = buildWhatsAppReminderMessage(data);
  const cleanPhone = phone.replace(/\D/g, ""); // Remove non-digits
  const fullPhone = cleanPhone.length > 11 ? cleanPhone : `55${cleanPhone}`;
  // Link universal do WhatsApp: abre o app no celular e o WhatsApp Web no
  // desktop (web.whatsapp.com direto abriria o QR até no celular — ver
  // buildWhatsAppUniversalUrl em src/lib/crc.ts).
  return `https://api.whatsapp.com/send?phone=${fullPhone}&text=${encodeURIComponent(message)}`;
}

/**
 * Formats ISO date (YYYY-MM-DD) to Brazilian format (DD/MM/YYYY)
 */
export function formatBrazilianDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Checks if an appointment should receive a reminder
 * (24h before, not yet sent, status pending/confirmed)
 */
export function shouldSendReminder(
  appointmentDate: string,
  reminderSentAt: string | null,
  status: string,
): boolean {
  // Only send for pending/confirmed appointments
  if (!["pending", "confirmed"].includes(status)) {
    return false;
  }

  // Already sent reminder
  if (reminderSentAt) {
    return false;
  }

  // Check if appointment is tomorrow
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split("T")[0];

  return appointmentDate === tomorrowStr;
}
