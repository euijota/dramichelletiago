/**
 * Message Templates & Quick WhatsApp Messages
 * Estratégia de comunicação acolhedora (anti no-show):
 * - Horário reservado com exclusividade em vez de "passando para lembrar"
 * - Pergunta fechada de confirmação em vez de aviso passivo
 * - Acolhimento + sugestão ativa de novo horário em desmarcações e faltas
 */

import { CLINIC } from "@/lib/clinic";

export type TemplateType =
  | "booking_confirmation" // Enviado ao receber solicitação de agendamento (com links de confirmar/remarcar)
  | "booking_confirmed" // Enviado quando o consultório confirma a consulta
  | "booking_cancelled" // Enviado quando a consulta é desmarcada (conduz ao reagendamento)
  | "reminder_24h" // Confirmação na véspera (24h antes)
  | "reminder_1h" // Acolhimento no dia da consulta ("estamos te aguardando hoje")
  | "post_appointment" // Pós-consulta / cuidado e avaliação
  | "custom"; // Envio personalizado / ficha pré-consulta

export interface MessageTemplate {
  id: string;
  type: TemplateType;
  name: string; // Display name in admin
  channel: "whatsapp" | "email" | "both";
  subject?: string; // For email
  body: string; // Template with placeholders
  is_active: boolean;
  is_default: boolean; // System default (only one per type)
  quick_whatsapp_key?: "manual" | "pos_falta" | null;
  created_at: string;
  updated_at: string;
}

export interface TemplateVariables {
  // Patient info
  patient_name: string;
  patient_first_name?: string;
  patient_full_name?: string;
  patient_phone: string;
  patient_email: string;
  // Appointment info
  appointment_date: string; // YYYY-MM-DD
  appointment_time: string; // HH:MM
  appointment_date_formatted: string; // DD/MM/YYYY
  service_name: string;
  appointment_plan?: string;
  plan?: string;
  protocol: string;
  // Links
  confirmation_link?: string;
  confirm_url?: string;
  cancellation_link?: string;
  clinic_whatsapp_link?: string;
  anamnesis_link?: string;
  google_review_link?: string;
  // Clinic info
  clinic_name: string;
  clinic_short_name: string;
  clinic_phone: string;
  clinic_address: string;
  clinic_whatsapp: string;
  // Custom
  notes?: string;
  dentist_name?: string;
}

/**
 * Extrai o primeiro nome do paciente com fallback seguro e capitalização amigável
 * (ex.: "MARIA EDUARDA SILVA" -> "Maria", "joão silva" -> "João", "McDonald" -> "McDonald").
 */
export function firstNameOf(fullName: string | null | undefined, fallback = "tudo bem"): string {
  const cleaned = (fullName ?? "").trim();
  if (!cleaned) return fallback;
  const rawToken = cleaned.split(/\s+/)[0];
  if (!rawToken) return fallback;

  const isAllUpper =
    rawToken === rawToken.toLocaleUpperCase("pt-BR") &&
    rawToken !== rawToken.toLocaleLowerCase("pt-BR");
  const isAllLower =
    rawToken === rawToken.toLocaleLowerCase("pt-BR") &&
    rawToken !== rawToken.toLocaleUpperCase("pt-BR");

  if (!isAllUpper && !isAllLower) {
    return rawToken;
  }

  return rawToken
    .split(/([-'])/)
    .map((part) => {
      if (part === "-" || part === "'" || !part) return part;
      return part.charAt(0).toLocaleUpperCase("pt-BR") + part.slice(1).toLocaleLowerCase("pt-BR");
    })
    .join("");
}

/** Saudação contextual conforme o horário local ("Bom dia", "Boa tarde", "Boa noite"). */
export function greetingByHour(hour: number = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

/** Templates padrão do sistema (usados como fallback e no botão "Restaurar padrões"). */
export const DEFAULT_TEMPLATES: Omit<MessageTemplate, "id" | "created_at" | "updated_at">[] = [
  {
    type: "booking_confirmation",
    name: "Reserva de Consulta (Paciente)",
    channel: "whatsapp",
    body: `Olá, {{patient_first_name}}! 😊

Sua consulta com a *{{clinic_short_name}}* está reservada para *{{appointment_date_formatted}} às {{appointment_time}}*:

🩺 *Atendimento:* {{service_name}}
📍 *Local:* {{clinic_address}}
{{#if protocol}}📌 *Protocolo:* {{protocol}}{{/if}}

{{#if confirmation_link}}Esse horário foi reservado exclusivamente para você. Posso confirmar sua presença?
👉 {{confirmation_link}}{{/if}}

{{#if cancellation_link}}Se surgir algum imprevisto, avise ou remarque com antecedência por aqui:
{{cancellation_link}}{{/if}}

Estamos preparando tudo para te receber! 🦷

— {{clinic_short_name}}`,
    is_active: true,
    is_default: true,
  },
  {
    type: "booking_confirmed",
    name: "Consulta Confirmada (Paciente)",
    channel: "whatsapp",
    body: `Olá, {{patient_first_name}}! ✅

Tudo certo! Seu horário está reservado exclusivamente para você:

📅 *{{appointment_date_formatted}} às {{appointment_time}}*
🩺 *Atendimento:* {{service_name}}
🏥 *{{clinic_name}}*
📍 {{clinic_address}}

Se algo mudar na sua rotina, pode nos avisar com antecedência? Estamos te aguardando! 😊

— {{clinic_short_name}}`,
    is_active: true,
    is_default: true,
  },
  {
    type: "booking_cancelled",
    name: "Desmarcação com Reagendamento (Paciente)",
    channel: "whatsapp",
    body: `Olá, {{patient_first_name}}!

Entendemos perfeitamente, imprevistos acontecem — já liberamos o horário de *{{appointment_date_formatted}} às {{appointment_time}}* ({{service_name}}).

{{#if notes}}Observação: {{notes}}{{/if}}

Para você não ficar sem o seu acompanhamento, qual dia e turno ficam melhores para reservarmos um novo horário para você?

Se preferir, escolha um novo horário por aqui:
👉 {{clinic_whatsapp_link}}

— {{clinic_short_name}}`,
    is_active: true,
    is_default: true,
  },
  {
    type: "reminder_24h",
    name: "Confirmação na Véspera — 24h (Paciente)",
    channel: "whatsapp",
    body: `🦷 *Confirmação de Consulta — {{clinic_name}}*

Olá, *{{patient_first_name}}*!

Sua consulta está reservada para *{{appointment_date_formatted}} às {{appointment_time}}*:

🩺 *Atendimento:* {{service_name}}
📍 *Local:* {{clinic_address}}

Esse horário é exclusivo seu. Posso confirmar sua presença?
{{#if confirmation_link}}👉 *Toque no link abaixo para Confirmar ou Reagendar:*
{{confirmation_link}}{{/if}}

Se algo mudar, por favor nos avise com antecedência para organizarmos a agenda. Estamos te esperando! 😊

— {{clinic_short_name}}`,
    is_active: true,
    is_default: true,
  },
  {
    type: "reminder_1h",
    name: "Acolhimento no Dia da Consulta (Paciente)",
    channel: "whatsapp",
    body: `Olá, *{{patient_first_name}}*! 😊

Estamos te aguardando hoje às *{{appointment_time}}* aqui no consultório da *{{clinic_short_name}}* para o seu atendimento ({{service_name}}).

📍 {{clinic_address}}

Até já! 🦷`,
    is_active: false,
    is_default: true,
  },
  {
    type: "post_appointment",
    name: "Pós-Consulta / Cuidado e Avaliação (Paciente)",
    channel: "whatsapp",
    body: `Olá, {{patient_first_name}}! 😊

Foi um prazer cuidar do seu sorriso hoje! Como você está se sentindo após o atendimento?

{{#if google_review_link}}Se puder contar como foi sua experiência conosco no Google, ficaremos muito felizes:
👉 {{google_review_link}}{{/if}}

Qualquer dúvida, estamos por aqui! 🤍

— {{clinic_short_name}}`,
    is_active: false,
    is_default: true,
  },
  {
    type: "custom",
    name: "Ficha Pré-Consulta / Sobre Você (Paciente)",
    channel: "whatsapp",
    body: `Olá, {{patient_first_name}}! 😊

Agora que seu horário está reservado para *{{appointment_date_formatted}} às {{appointment_time}}*, você pode preencher nossa ficha rápida de saúde pré-atendimento? Leva menos de 2 minutinhos e ajuda a *{{clinic_short_name}}* a preparar tudo especialmente para você:

👉 {{anamnesis_link}}

Estamos te aguardando! 🦷

— {{clinic_short_name}}`,
    is_active: true,
    is_default: true,
  },
];

export interface QuickWhatsAppOrigin {
  originalDateStr?: string;
  originalTimeStr?: string;
}

export interface QuickWhatsAppTemplate {
  id: string;
  label: string;
  build: (name: string, dateStr: string, timeStr: string, origin?: QuickWhatsAppOrigin) => string;
}

export function buildPostNoShowMessage(
  name: string,
  dateStr: string,
  timeStr: string,
  origin?: QuickWhatsAppOrigin,
) {
  const first = firstNameOf(name, "");
  const greeting = first ? `Olá, ${first}!` : "Olá!";
  const missedDate = origin?.originalDateStr || dateStr;
  const missedTime = origin?.originalTimeStr || timeStr;
  return (
    `${greeting} Sentimos a sua falta na consulta de *${missedDate} às ${missedTime}*. Está tudo bem com você? 🤍\n\n` +
    `Quando quiser remarcar, aqui você escolhe o melhor dia e horário entre os que estão livres na agenda da *${CLINIC.shortName}*:\n` +
    "https://dramichelletiago.com.br/agendar\n\n" +
    "Se preferir, me conta o que aconteceu que a gente te ajuda por aqui."
  );
}

/**
 * Mensagens Rápidas WhatsApp do Painel (AppointmentSheet).
 * Seguem os 6 pilares anti-falta:
 * 1. Horário reservado + "Posso confirmar?" (em vez de "Passando para lembrar")
 * 2. Exclusividade do horário + pedido gentil de aviso prévio (sem bronca em caixa alta)
 * 3. 2ª tentativa acolhedora ("ficamos preocupadas por não termos retorno")
 * 4. Desmarcação humanizada ("imprevistos acontecem") + convite imediato para novo dia/turno
 * 5. Dia da consulta ("Estamos te aguardando hoje às...")
 * 6. Pós-falta sem julgamento ("Sentimos a sua falta... Está tudo bem com você?")
 */
export const QUICK_WHATSAPP_TEMPLATES: readonly QuickWhatsAppTemplate[] = [
  {
    id: "confirmar_adulto",
    label: "Confirmar Consulta",
    build: (name: string, dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá, *${first}*! 😊\n\n` +
        `Sua consulta com a *${CLINIC.shortName}* está reservada para *${dateStr} às ${timeStr}*.\n\n` +
        `Esse horário é exclusivo seu. Posso confirmar sua presença? Se algo mudar, pode nos avisar com antecedência?\n\n` +
        `📍 ${CLINIC.address}`
      );
    },
  },
  {
    id: "confirmar_kids",
    label: "Confirmar Kids",
    build: (name: string, dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá! 😊\n\n` +
        `O horário da consulta do(a) *${first}* com a *${CLINIC.shortName}* está reservado exclusivamente para *${dateStr} às ${timeStr}*.\n\n` +
        `Posso confirmar a presença de vocês? Se surgir algum imprevisto, pode nos avisar com antecedência?\n\n` +
        `📍 ${CLINIC.address}`
      );
    },
  },
  {
    id: "aguardando_hoje",
    label: "Hoje: Estamos Aguardando",
    build: (name: string, _dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      const greeting = greetingByHour();
      return (
        `${greeting}, *${first}*! 😊\n\n` +
        `Estamos te aguardando hoje às *${timeStr}* aqui no consultório da *${CLINIC.shortName}*!\n\n` +
        `📍 ${CLINIC.address}`
      );
    },
  },
  {
    id: "segunda_tentativa",
    label: "2ª Tentativa (Sem Resposta)",
    build: (name: string, dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá, *${first}*! Te enviamos uma mensagem sobre a sua consulta e ficamos preocupadas por não termos seu retorno.\n\n` +
        `Te esperamos em *${dateStr} às ${timeStr}* aqui no consultório da *${CLINIC.shortName}*?`
      );
    },
  },
  {
    id: "horario_reservado",
    label: "Horário Reservado (Agendado)",
    build: (name: string, dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá, *${first}*! Tudo certo por aqui ✅\n\n` +
        `Deixamos seu horário reservado exclusivamente para *${dateStr} às ${timeStr}* no consultório da *${CLINIC.shortName}*.\n\n` +
        `Se precisar ajustar algo antes do dia, é só nos avisar com antecedência. Estamos te esperando! 🦷\n\n` +
        `📍 ${CLINIC.address}`
      );
    },
  },
  {
    id: "imprevisto_reagendar",
    label: "Imprevisto / Reagendar",
    build: (name: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá, *${first}*! Entendemos perfeitamente, imprevistos acontecem.\n\n` +
        `Para você não ficar sem o seu acompanhamento com a *${CLINIC.shortName}*, qual dia e turno desta semana ficam melhores para reservarmos um novo horário?`
      );
    },
  },
  {
    id: "pos_falta",
    label: "Sentimos sua Falta",
    build: buildPostNoShowMessage,
  },
  {
    id: "ajuste_agenda_clinica",
    label: "Sugerir Novo Horário (Clínica)",
    build: (name: string, dateStr: string, timeStr: string, origin?: QuickWhatsAppOrigin) => {
      const first = firstNameOf(name, name);
      const origDate = origin?.originalDateStr || dateStr;
      const origTime = origin?.originalTimeStr || timeStr;
      const hasNewSlot =
        Boolean(origin?.originalDateStr || origin?.originalTimeStr) &&
        (origDate !== dateStr || origTime !== timeStr);
      const newSlot = hasNewSlot ? `${dateStr} às ${timeStr}` : "[nova data] às [horário]";

      return (
        `Olá, *${first}*, tudo bem? 😊\n\n` +
        `Tivemos um imprevisto na agenda da *${CLINIC.shortName}* e vamos precisar reagendar a sua consulta que estava reservada para *${origDate} às ${origTime}*.\n\n` +
        `Pedimos desculpas pela mudança e já separamos para você o horário de *${newSlot}* com a *${CLINIC.shortName}*.\n\n` +
        `Posso confirmar?`
      );
    },
  },
  {
    id: "remarcar_pela_doutora",
    label: "Remarcar pela Dra. (Escolher Dia)",
    build: (name: string, dateStr: string, timeStr: string) => {
      const first = firstNameOf(name, name);
      return (
        `Olá, *${first}*, tudo bem? 😊\n\n` +
        `Tivemos um imprevisto na agenda da *${CLINIC.shortName}* e vamos precisar reagendar a sua consulta que estava reservada para *${dateStr} às ${timeStr}*.\n\n` +
        `Pedimos desculpas pela mudança! Qual dia e turno ficam melhores para você para já deixarmos seu novo horário reservado com prioridade?`
      );
    },
  },
  {
    id: "avaliacao_google",
    label: "Avaliação no Google",
    build: (name: string) => {
      const first = firstNameOf(name, "");
      const greeting = first ? `Olá, *${first}*!` : "Olá!";
      return (
        `${greeting} Como você está depois da consulta com a Dra. Michelle? ` +
        "Se puder contar como foi sua experiência no Google, ajuda muito a gente: https://g.page/r/CfHvq6i_EJLKEBM/review"
      );
    },
  },
];

/** Render template with variables (supports both {{var}} and Consultório.me [var] syntax) */
export function renderTemplate(
  template: string,
  vars: TemplateVariables | Record<string, string | undefined>,
): string {
  const raw = vars as Record<string, string | undefined>;
  const resolvedConfirmLink = raw.confirmation_link || raw.confirm_url || "";
  const resolvedWhatsappLink = raw.clinic_whatsapp_link || `https://wa.me/${CLINIC.whatsapp}`;
  const resolvedAnamnesisLink = raw.anamnesis_link || "https://dramichelletiago.com.br/anamnese";
  const fullPatientName = (raw.patient_full_name || raw.patient_name || "").trim();
  const resolvedFirstName = raw.patient_first_name
    ? firstNameOf(raw.patient_first_name, raw.patient_first_name)
    : firstNameOf(fullPatientName, fullPatientName);

  // Por padrão de acolhimento e privacidade, {{patient_name}} e {{patient_first_name}}
  // enviam apenas o primeiro nome; {{patient_full_name}} permanece disponível se necessário.
  const normalized: Record<string, string | undefined> = {
    ...raw,
    patient_name: resolvedFirstName,
    patient_first_name: resolvedFirstName,
    patient_full_name: fullPatientName,
    confirmation_link: resolvedConfirmLink,
    confirm_url: resolvedConfirmLink,
    clinic_whatsapp_link: resolvedWhatsappLink,
    anamnesis_link: resolvedAnamnesisLink,
  };

  // 1. Evaluate {{#if variable}}...{{/if}} blocks first so empty blocks don't leave dangling labels
  let result = template.replace(
    /\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_match, key: string, content: string) => {
      const val = normalized[key];
      return val && val.trim().length > 0 ? content : "";
    },
  );

  // 2. Simple {{variable}} replacement
  Object.entries(normalized).forEach(([key, value]) => {
    const placeholder = new RegExp(`\\{\\{${key}\\}\\}`, "g");
    result = result.replace(placeholder, value ?? "");
  });

  // 3. Consultório.me legacy bracket placeholders from messages_170952.json (sempre primeiro nome)
  const cmeMap: Array<[RegExp, string]> = [
    [/\[\*?paciente-nome\*?\]/gi, resolvedFirstName],
    [/\[\*?paciente-completo\*?\]/gi, resolvedFirstName],
    [
      /\[\*?data-agendamento\*?\]/gi,
      normalized.appointment_date_formatted ?? normalized.appointment_date ?? "",
    ],
    [/\[\*?hora-agendamento\*?\]/gi, normalized.appointment_time ?? ""],
    [/\[link-confirmação\]/gi, resolvedConfirmLink || "https://dramichelletiago.com.br/agendar"],
    [/\[\*?profissional-nome\s*\*?\]/gi, normalized.clinic_short_name ?? CLINIC.shortName],
    [/\[clínica-nome\]/gi, normalized.clinic_name ?? `Consultório ${CLINIC.shortName}`],
    [/\[clínica-endereço\]/gi, normalized.clinic_address ?? CLINIC.addressLine],
    [/\[clínica-localidade\]/gi, CLINIC.cityState],
    [/\[form::ckrmwdthrkctpid::\]/gi, resolvedAnamnesisLink],
    [/\[form::ckrmwdtcssmtpid::\]/gi, resolvedAnamnesisLink],
  ];
  for (const [regex, replacement] of cmeMap) {
    result = result.replace(regex, replacement);
  }

  // Collapse 3+ consecutive blank lines left by removed optional blocks
  return result.replace(/\n{3,}/g, "\n\n").trim();
}
