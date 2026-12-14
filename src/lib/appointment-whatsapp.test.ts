import { describe, expect, it } from "vitest";
import { buildWhatsAppLink } from "./appointment-whatsapp";
import { NO_SHOW_REASON } from "./clinic";
import { QUICK_WHATSAPP_TEMPLATES } from "./message-templates";

const appointment = {
  patient_name: "MARIA TESTE",
  patient_phone: "96999999999",
  service_name: "Avaliação",
  appointment_date: "2026-12-03",
  appointment_time: "15:00:00",
  status: "cancelled",
  cancellation_reason: NO_SHOW_REASON,
};

describe("Botão WhatsApp da agenda", () => {
  it("abre o mesmo texto pós-falta das Mensagens Rápidas, com o link da agenda", () => {
    const message = new URL(buildWhatsAppLink(appointment)).searchParams.get("text");
    const quickMessage = QUICK_WHATSAPP_TEMPLATES.find((t) => t.id === "pos_falta")?.build(
      appointment.patient_name,
      "03/12/2026",
      "15:00",
    );
    expect(message).toContain("https://dramichelletiago.com.br/agendar");
    expect(message).toBe(quickMessage);
  });

  it("não trata um cancelamento comum como falta", () => {
    const message = new URL(
      buildWhatsAppLink({ ...appointment, cancellation_reason: null }),
    ).searchParams.get("text");
    expect(message).toContain("imprevistos acontecem");
    expect(message).not.toContain("Sentimos a sua falta");
  });
});
