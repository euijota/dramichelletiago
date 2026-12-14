import { describe, expect, it } from "vitest";
import { NO_SHOW_REASON } from "./clinic";
import { buildWhatsAppLink } from "./appointment-whatsapp";
import type { MessageTemplate } from "./message-templates";
import { buildPanelQuickMessages } from "./panel-quick-messages";

function template(id: string, overrides: Partial<MessageTemplate> = {}): MessageTemplate {
  return {
    id,
    name: "Modelo " + id,
    type: "custom",
    channel: "whatsapp",
    is_active: true,
    is_default: false,
    body: "Olá {{patient_first_name}}",
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

const appointment = {
  patient_name: "MARIA TESTE",
  patient_phone: "96999999999",
  service_name: "Avaliação",
  appointment_date: "2026-12-03",
  appointment_time: "15:00:00",
  status: "cancelled",
  cancellation_reason: NO_SHOW_REASON,
};
const context = { ...appointment, selectedDate: "2026-12-10", selectedTime: "17:00" };

describe("Mensagens rápidas do painel", () => {
  it("exibe modelos ativos WhatsApp/ambos, incluindo Pós-atendimento, sem perder os atalhos existentes", () => {
    const messages = buildPanelQuickMessages(
      [
        template("post", { type: "post_appointment", body: "Como foi, {{patient_first_name}}?" }),
        template("mail", { channel: "email" }),
        template("off", { is_active: false }),
        template("both", { channel: "both" }),
      ],
      context,
    );
    expect(messages).toContainEqual({
      id: "post",
      label: "Pós-atendimento",
      message: "Como foi, Maria?",
    });
    expect(messages.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([
        "both",
        "confirmar_kids",
        "ajuste_agenda_clinica",
        "avaliacao_google",
      ]),
    );
    expect(messages.map((entry) => entry.id)).not.toEqual(expect.arrayContaining(["mail"]));
    expect(messages.map((entry) => entry.id)).not.toContain("off");
  });

  it("usa o texto editado no atalho de falta e no botão geral sem mudar a data original", () => {
    const saved = template("missed", {
      name: "Nome editado",
      quick_whatsapp_key: "pos_falta",
      body: "{{patient_first_name}}, {{appointment_date_formatted}} às {{appointment_time}}: {{booking_url}}",
    });
    const expected = "Maria, 03/12/2026 às 15:00: https://dramichelletiago.com.br/agendar";
    const existing = buildPanelQuickMessages([saved], context).find((m) => m.id === "missed");
    expect(existing?.message).toBe(expected);
    expect(new URL(buildWhatsAppLink(appointment, [saved])).searchParams.get("text")).toBe(
      expected,
    );
  });

  it("respeita a desativação e não reapresenta o atalho de falta fixo", () => {
    const saved = template("disabled", { quick_whatsapp_key: "pos_falta", is_active: false });
    expect(buildPanelQuickMessages([saved], context).map((m) => m.id)).not.toContain("pos_falta");
    expect(new URL(buildWhatsAppLink(appointment, [saved])).searchParams.has("text")).toBe(false);
  });

  it("mantém os links de confirmação fora do rascunho quando não há token emitido", () => {
    const saved = template("help", {
      body: "Oi {{patient_first_name}}{{#if confirmation_link}}: {{confirmation_link}}{{/if}}.",
    });
    expect(buildPanelQuickMessages([saved], context).find((m) => m.id === "help")?.message).toBe(
      "Oi Maria.",
    );
  });
});
