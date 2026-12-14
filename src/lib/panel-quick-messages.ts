import { formatAppointmentPlan } from "./appointment-plan";
import { CLINIC } from "./clinic";
import {
  DEFAULT_TEMPLATES,
  QUICK_WHATSAPP_TEMPLATES,
  buildPostNoShowMessage,
  renderTemplate,
  type MessageTemplate,
} from "./message-templates";
import { formatBrazilianDate } from "./reminders";

export const MESSAGE_TEMPLATES_QUERY_KEY = ["message-templates"] as const;
const BOOKING_LINK = "https://dramichelletiago.com.br/agendar";

export const NO_SHOW_TEMPLATE_BODY = `Olá, {{patient_first_name}}! Sentimos a sua falta na consulta de *{{appointment_date_formatted}} às {{appointment_time}}*. Está tudo bem com você? 🤍

Quando quiser remarcar, aqui você escolhe o melhor dia e horário entre os que estão livres na agenda da *{{clinic_short_name}}*:
{{booking_url}}

Se preferir, me conta o que aconteceu que a gente te ajuda por aqui.`;

export type AppointmentMessageContext = {
  patient_name: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  selectedDate?: string;
  selectedTime?: string;
  confirmToken?: string;
};

function normalizeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isNoShowTemplate(template: MessageTemplate) {
  return (
    template.quick_whatsapp_key === "pos_falta" ||
    ["sentimos sua falta", "sentimos a sua falta", "pos falta"].includes(
      normalizeName(template.name),
    )
  );
}

function isWhatsAppTemplate(template: MessageTemplate) {
  return template.channel === "whatsapp" || template.channel === "both";
}

function renderForAppointment(
  template: Pick<MessageTemplate, "body">,
  context: AppointmentMessageContext,
  useOriginal = false,
) {
  const originalDate = context.appointment_date;
  const originalTime = context.appointment_time.slice(0, 5);
  const date = (useOriginal ? originalDate : context.selectedDate) || originalDate;
  const time = (useOriginal ? originalTime : context.selectedTime?.slice(0, 5)) || originalTime;
  const plan = formatAppointmentPlan(null, context.service_name);
  return renderTemplate(template.body, {
    patient_name: context.patient_name,
    appointment_date: date,
    appointment_date_formatted: formatBrazilianDate(date),
    appointment_time: time,
    original_appointment_date_formatted: formatBrazilianDate(originalDate),
    original_appointment_time: originalTime,
    service_name: context.service_name,
    appointment_plan: plan,
    plan,
    confirmation_link: context.confirmToken
      ? `https://dramichelletiago.com.br/confirmar/${encodeURIComponent(context.confirmToken)}`
      : "",
    cancellation_link: "",
    protocol: "",
    notes: "",
    clinic_name: CLINIC.name,
    clinic_short_name: CLINIC.shortName,
    clinic_phone: CLINIC.phone,
    clinic_address: CLINIC.address,
    clinic_whatsapp: CLINIC.whatsapp,
    booking_url: BOOKING_LINK,
    google_review_link: "https://g.page/r/CfHvq6i_EJLKEBM/review",
  });
}

function selectNoShowTemplates(templates: readonly MessageTemplate[]) {
  const matches = templates.filter(isNoShowTemplate);
  const dedicated = matches.filter((t) => t.quick_whatsapp_key === "pos_falta");
  return dedicated.length ? dedicated : matches;
}

/** undefined means the clinic disabled its no-show model, so open chat without a draft. */
export function renderPanelNoShow(
  templates: readonly MessageTemplate[],
  context: AppointmentMessageContext,
): string | undefined {
  const models = selectNoShowTemplates(templates);
  const active = models.find((t) => t.is_active && isWhatsAppTemplate(t));
  if (active) return renderForAppointment(active, context, true) || undefined;
  if (models.length) return undefined;
  return buildPostNoShowMessage(
    context.patient_name,
    formatBrazilianDate(context.appointment_date),
    context.appointment_time.slice(0, 5),
  );
}

export function buildPanelQuickMessages(
  templates: readonly MessageTemplate[],
  context: AppointmentMessageContext,
) {
  const noShow = selectNoShowTemplates(templates);
  const alreadyAdded = new Set<string>();
  const quick: Array<{ id: string; label: string; message: string }> = [];
  const active = templates.filter((t) => t.is_active && isWhatsAppTemplate(t));
  const add = (t: MessageTemplate, label = t.name, useOriginal = false) => {
    if (alreadyAdded.has(t.id)) return;
    alreadyAdded.add(t.id);
    const message = renderForAppointment(t, context, useOriginal);
    if (message) quick.push({ id: t.id, label, message });
  };

  for (const fallback of QUICK_WHATSAPP_TEMPLATES) {
    const models =
      fallback.id === "pos_falta"
        ? noShow
        : templates.filter((t) => normalizeName(t.name) === normalizeName(fallback.label));
    if (models.length) {
      models
        .filter((t) => t.is_active && isWhatsAppTemplate(t))
        .forEach((t) => {
          add(
            t,
            fallback.id === "pos_falta" ? fallback.label : t.name,
            fallback.id === "pos_falta",
          );
        });
      continue;
    }
    const message = fallback.build(
      context.patient_name,
      formatBrazilianDate(context.selectedDate || context.appointment_date),
      (context.selectedTime || context.appointment_time).slice(0, 5),
      {
        originalDateStr: formatBrazilianDate(context.appointment_date),
        originalTimeStr: context.appointment_time.slice(0, 5),
      },
    );
    quick.push({ id: fallback.id, label: fallback.label, message });
  }

  const post = active.filter((t) => t.type === "post_appointment" && !isNoShowTemplate(t));
  post.forEach((t, i) => add(t, i === 0 ? "Pós-atendimento" : t.name, true));
  if (!templates.some((t) => t.type === "post_appointment" && !isNoShowTemplate(t))) {
    const fallback = DEFAULT_TEMPLATES.find((t) => t.type === "post_appointment");
    if (fallback) {
      quick.push({
        id: "pos_atendimento",
        label: "Pós-atendimento",
        message: renderForAppointment(fallback, context, true),
      });
    }
  }
  active.filter((t) => !isNoShowTemplate(t)).forEach((t) => add(t));

  return quick;
}
