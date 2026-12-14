import { describe, expect, it } from "vitest";
import { buildAgendaConfirmationWhatsAppUrl } from "./agenda-confirmation-message";

const appt = {
  patient_name: "MARIA EDUARDA TESTE",
  patient_phone: "96000000000",
  appointment_date: "2026-12-16",
  appointment_time: "17:00:00",
  service_name: "Avaliação (Plano: OdontoPrev)",
};
const link = "https://dramichelletiago.com.br/confirmar/token-ficticio";

describe("Confirmação manual da agenda", () => {
  it("preenche o texto exato pedido e usa apenas o link seguro recebido", () => {
    const url = buildAgendaConfirmationWhatsAppUrl(appt, link);
    expect(new URL(url).searchParams.get("text"))
      .toBe(`Oi, *Maria*! Aqui é da equipe da Dra. Michelle Barbosa Tiago. 🦷

Sua consulta está reservada para:
📅 *16/12/2026*, às *17:00*
🩺 Plano: OdontoPrev
📍 Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP

Esse horário é exclusivo seu, e nossa agenda está bem procurada. *Posso confirmar sua presença ainda hoje?* É só responder aqui ou tocar no link:
${link}

Se não conseguir vir, me avise por aqui para liberarmos o horário para outro paciente que está aguardando. 🤍`);
  });

  it("não inventa plano ou usa o nome do serviço como substituto", () => {
    expect(
      new URL(
        buildAgendaConfirmationWhatsAppUrl({ ...appt, service_name: "Avaliação" }, link),
      ).searchParams.get("text"),
    ).toContain("Plano: Não informado");
    expect(
      new URL(
        buildAgendaConfirmationWhatsAppUrl({ ...appt, service_name: "Plano: Uniodonto" }, link),
      ).searchParams.get("text"),
    ).toContain("Plano: Uniodonto");
  });

  it("recusa URL sem token, em outro domínio ou para uma rota diferente", () => {
    for (const invalid of [
      "",
      "https://dramichelletiago.com.br/agendar",
      "https://outro.example/confirmar/171",
      "https://dramichelletiago.com.br/confirmar/",
    ]) {
      expect(() => buildAgendaConfirmationWhatsAppUrl(appt, invalid)).toThrow();
    }
  });

  it("usa o modelo manual editado e mantém o link quando o texto não o inclui", () => {
    expect(
      new URL(
        buildAgendaConfirmationWhatsAppUrl(
          appt,
          link,
          "Oi {{patient_first_name}}, plano {{appointment_plan}}.",
        ),
      ).searchParams.get("text"),
    ).toBe(`Oi Maria, plano OdontoPrev.\n\n${link}`);
  });
});
