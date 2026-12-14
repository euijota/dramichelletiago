import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEMPLATES,
  QUICK_WHATSAPP_TEMPLATES,
  firstNameOf,
  greetingByHour,
  renderTemplate,
} from "./message-templates";

const ANTI_PATTERNS = [
  /passando para lembrar/i,
  /lembrando da sua consulta/i,
  /não esquece do horário/i,
  /não se esqueça de chegar/i,
  /só ligando para confirmar/i,
  /ok,\s*cancelado/i,
  /você faltou ontem/i,
  /caso não poder comparecer/i,
];

describe("Message Templates & Anti No-Show Strategy", () => {
  it("extrai o primeiro nome com fallback seguro e capitalização amigável", () => {
    expect(firstNameOf("Carla Maria Souza")).toBe("Carla");
    expect(firstNameOf("MARIA EDUARDA SILVA")).toBe("Maria");
    expect(firstNameOf("joão carlos")).toBe("João");
    expect(firstNameOf("ANA-CLARA DIAS")).toBe("Ana-Clara");
    expect(firstNameOf("  Pedro  ")).toBe("Pedro");
    expect(firstNameOf("", "Paciente")).toBe("Paciente");
    expect(firstNameOf(null, "tudo bem")).toBe("tudo bem");
  });

  it("gera saudação coerente com a faixa de horário", () => {
    expect(greetingByHour(9)).toBe("Bom dia");
    expect(greetingByHour(14)).toBe("Boa tarde");
    expect(greetingByHour(20)).toBe("Boa noite");
  });

  it("nenhum template padrão contém frases de cobrança ou lembrete passivo", () => {
    expect(DEFAULT_TEMPLATES.length).toBeGreaterThanOrEqual(7);
    for (const tmpl of DEFAULT_TEMPLATES) {
      for (const pattern of ANTI_PATTERNS) {
        expect(tmpl.body, `Template ${tmpl.type} violou ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it("renderiza variáveis modernas, primeiro nome automático e blocos opcionais sem linhas órfãs", () => {
    const reminder = DEFAULT_TEMPLATES.find((t) => t.type === "reminder_24h")!;
    const renderedWithLink = renderTemplate(reminder.body, {
      patient_name: "Carla Dias",
      appointment_date_formatted: "15/08/2026",
      appointment_time: "14:00",
      service_name: "Clareamento Dental",
      clinic_name: "Dra. Michelle Barbosa Tiago",
      clinic_short_name: "Dra. Michelle Tiago",
      clinic_address: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP",
      confirm_url: "https://dramichelletiago.com.br/confirmar/token-assinado",
    });

    expect(renderedWithLink).toContain("Olá, *Carla*!");
    expect(renderedWithLink).toContain("Sua consulta está reservada para *15/08/2026 às 14:00*");
    expect(renderedWithLink).toContain(
      "Esse horário é exclusivo seu. Posso confirmar sua presença?",
    );
    expect(renderedWithLink).toContain("https://dramichelletiago.com.br/confirmar/token-assinado");
    expect(renderedWithLink).not.toMatch(/\n{3,}/);

    const bookingNoLinks = DEFAULT_TEMPLATES.find((t) => t.type === "booking_confirmation")!;
    const renderedWithoutLinks = renderTemplate(bookingNoLinks.body, {
      patient_name: "Bruno Sá",
      appointment_date_formatted: "20/08/2026",
      appointment_time: "16:00",
      service_name: "Avaliação Odontológica",
      protocol: "AG-9988",
      clinic_short_name: "Dra. Michelle Tiago",
      clinic_address: "Travessa Joaquim Pinheiro Borges, 964 — Alvorada, Macapá/AP",
      confirmation_link: "",
      cancellation_link: "",
    });

    expect(renderedWithoutLinks).toContain("Olá, Bruno!");
    expect(renderedWithoutLinks).not.toContain("👉");
    expect(renderedWithoutLinks).not.toMatch(/\n{3,}/);
  });

  it("mantém compatibilidade com placeholders legados e {{patient_name}} enviando apenas o primeiro nome", () => {
    const legacy =
      "Olá [*paciente-nome*] / [paciente-completo] / {{patient_name}}, [data-agendamento] às [hora-agendamento]. Confirme: [link-confirmação] Ficha: [form::ckrmwdthrkctpid::] (Completo: {{patient_full_name}})";
    const out = renderTemplate(legacy, {
      patient_name: "MARIA EDUARDA SILVA",
      appointment_date_formatted: "12/11/2026",
      appointment_time: "15:30",
      confirm_url: "https://dramichelletiago.com.br/confirmar/abc123",
    });

    expect(out).toContain("Olá Maria / Maria / Maria, 12/11/2026 às 15:30.");
    expect(out).toContain("(Completo: MARIA EDUARDA SILVA)");
    expect(out).toContain("https://dramichelletiago.com.br/confirmar/abc123");
    expect(out).toContain("https://dramichelletiago.com.br/anamnese");
  });

  it("oferece a avaliação de pós-consulta com o primeiro nome e o link do Google", () => {
    const template = QUICK_WHATSAPP_TEMPLATES.find((item) => item.id === "avaliacao_google");
    expect(template?.label).toBe("Avaliação no Google");
    const body =
      "Como você está depois da consulta com a Dra. Michelle? Se puder contar como foi sua experiência no Google, ajuda muito a gente: https://g.page/r/CfHvq6i_EJLKEBM/review";
    expect(template?.build("Carla Mendes", "15/08/2026", "14:00")).toBe(`Olá, *Carla*! ${body}`);
    expect(template?.build("  ", "", "")).toBe(`Olá! ${body}`);
  });

  it("oferece remarcação online após falta, usando a data e a hora da consulta original", () => {
    const template = QUICK_WHATSAPP_TEMPLATES.find((item) => item.id === "pos_falta");
    expect(template?.label).toBe("Sentimos sua Falta");
    expect(
      template?.build("MARIA EDUARDA SILVA", "18/12/2026", "16:00", {
        originalDateStr: "15/12/2026",
        originalTimeStr: "14:00",
      }),
    ).toBe(
      "Olá, Maria! Sentimos a sua falta na consulta de *15/12/2026 às 14:00*. Está tudo bem com você? 🤍\n\n" +
        "Quando quiser remarcar, aqui você escolhe o melhor dia e horário entre os que estão livres na agenda da *Dra. Michelle Tiago*:\n" +
        "https://dramichelletiago.com.br/agendar\n\n" +
        "Se preferir, me conta o que aconteceu que a gente te ajuda por aqui.",
    );
  });

  it("todas as Mensagens Rápidas WhatsApp seguem os 6 pilares acolhedores sem anti-padrões", () => {
    expect(QUICK_WHATSAPP_TEMPLATES.map((t) => t.id)).toEqual([
      "confirmar_adulto",
      "confirmar_kids",
      "aguardando_hoje",
      "segunda_tentativa",
      "horario_reservado",
      "imprevisto_reagendar",
      "pos_falta",
      "ajuste_agenda_clinica",
      "remarcar_pela_doutora",
      "avaliacao_google",
    ]);

    for (const tpl of QUICK_WHATSAPP_TEMPLATES) {
      const msg = tpl.build("Carla Mendes", "15/08/2026", "14:00");
      expect(msg).toContain(tpl.id === "pos_falta" ? "Olá, Carla!" : "*Carla*");
      for (const pattern of ANTI_PATTERNS) {
        expect(msg, `Mensagem rápida ${tpl.id} violou ${pattern}`).not.toMatch(pattern);
      }
    }

    const byId = Object.fromEntries(QUICK_WHATSAPP_TEMPLATES.map((t) => [t.id, t]));
    expect(byId.confirmar_adulto.build("Carla Mendes", "15/08/2026", "14:00")).toContain(
      "Posso confirmar sua presença?",
    );
    expect(byId.aguardando_hoje.build("Carla Mendes", "15/08/2026", "14:00")).toContain(
      "Estamos te aguardando hoje às *14:00*",
    );
    expect(byId.segunda_tentativa.build("Carla Mendes", "15/08/2026", "14:00")).toContain(
      "ficamos preocupadas",
    );
    expect(byId.imprevisto_reagendar.build("Carla Mendes", "15/08/2026", "14:00")).toContain(
      "imprevistos acontecem",
    );
    expect(byId.pos_falta.build("Carla Mendes", "15/08/2026", "14:00")).toContain(
      "Está tudo bem com você?",
    );

    expect(
      byId.ajuste_agenda_clinica.build("Claudio Silva", "16/12/2026", "17:00", {
        originalDateStr: "14/12/2026",
        originalTimeStr: "17:00",
      }),
    ).toBe(
      `Olá, *Claudio*, tudo bem? 😊\n\n` +
        `Tivemos um imprevisto na agenda da *Dra. Michelle Tiago* e vamos precisar reagendar a sua consulta que estava reservada para *14/12/2026 às 17:00*.\n\n` +
        `Pedimos desculpas pela mudança e já separamos para você o horário de *16/12/2026 às 17:00* com a *Dra. Michelle Tiago*.\n\n` +
        `Posso confirmar?`,
    );

    expect(
      byId.ajuste_agenda_clinica.build("Claudio Silva", "14/12/2026", "17:00", {
        originalDateStr: "14/12/2026",
        originalTimeStr: "17:00",
      }),
    ).toContain("*[nova data] às [horário]*");
  });
});
