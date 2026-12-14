import { CLINIC, NO_SHOW_REASON, formatLongDate, trimSeconds } from "./clinic";
import { buildWhatsAppUniversalUrl } from "./crc";
import { buildPostNoShowMessage, firstNameOf } from "./message-templates";
import { formatBrazilianDate, formatServiceNameForMessage } from "./reminders";

interface WhatsAppAppointment {
  patient_name: string;
  patient_phone: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  status: string;
  cancellation_reason?: string | null;
}

export function buildWhatsAppLink(appointment: WhatsAppAppointment) {
  const timeShort = trimSeconds(appointment.appointment_time);
  if (appointment.status === "cancelled" && appointment.cancellation_reason === NO_SHOW_REASON) {
    return buildWhatsAppUniversalUrl(
      appointment.patient_phone,
      buildPostNoShowMessage(
        appointment.patient_name,
        formatBrazilianDate(appointment.appointment_date),
        timeShort,
      ),
    );
  }

  const first = firstNameOf(appointment.patient_name, appointment.patient_name);
  const serviceName = formatServiceNameForMessage(appointment.service_name);
  const dateLong = formatLongDate(appointment.appointment_date);

  let message: string;
  if (appointment.status === "cancelled") {
    message = `Olá, *${first}*! Entendemos perfeitamente, imprevistos acontecem. Para você não ficar sem o seu acompanhamento com a *${CLINIC.shortName}*, qual dia e turno ficam melhores para reservarmos um novo horário?`;
  } else if (appointment.status === "confirmed") {
    message = `Olá, *${first}*! Tudo certo por aqui ✅ Seu horário para *${serviceName}* com a *${CLINIC.shortName}* está confirmado e reservado exclusivamente para *${dateLong} às ${timeShort}*. Se algo mudar, pode nos avisar com antecedência? Estamos te aguardando em ${CLINIC.address}!`;
  } else {
    message = `Olá, *${first}*! 😊 Sua consulta de *${serviceName}* com a *${CLINIC.shortName}* está reservada para *${dateLong} às ${timeShort}*. Esse horário é exclusivo seu — posso confirmar sua presença? (Endereço: ${CLINIC.address})`;
  }

  return buildWhatsAppUniversalUrl(appointment.patient_phone, message);
}
