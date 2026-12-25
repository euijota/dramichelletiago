import { readFileSync } from "fs";
import path from "path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  AnamnesisProgress,
  PatientAnamnesisForm,
} from "@/components/clinical/PatientAnamnesisForm";
import { ANAMNESIS_QUESTIONS, type AnamnesisAnswers } from "@/lib/anamnesis";

// Sem servidor nem banco: só a marcação da ficha interessa aqui.
vi.mock("@/lib/anamnesis-server", () => ({ submitPatientAnamnesis: vi.fn() }));

const read = (file: string) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const total = ANAMNESIS_QUESTIONS.length;

const progress = (answers: Partial<AnamnesisAnswers>) =>
  renderToStaticMarkup(createElement(AnamnesisProgress, { answers, announce: true }));
const liveText = (html: string) => /role="status"[^>]*>([^<]*)</.exec(html)?.[1];

describe("progresso da ficha pública", () => {
  it("começa em zero, contando só as perguntas obrigatórias", () => {
    const html = renderToStaticMarkup(createElement(PatientAnamnesisForm, {}));
    expect(html).toContain(`0 de ${total} perguntas obrigatórias respondidas`);
    expect(html).toContain(`max="${total}"`);
    expect(html).toContain("antes da consulta");
  });

  it("segue a mesma validação do envio: notas não contam e detalhe pendente não conta", () => {
    expect(progress({ notes: "medo de agulha" })).toContain(`0 de ${total}`);
    expect(progress({ drugAllergy: "Sim" })).toContain(`0 de ${total}`);
    expect(progress({ drugAllergy: "Sim", drugAllergyDetails: "Dipirona" })).toContain(
      `1 de ${total}`,
    );
  });

  it("anuncia só em marcos, não a cada resposta", () => {
    const keys = ["sensitivity", "bruxism", "habits", "smoking", "drugAllergy", "foodAllergy"];
    const answered = (count: number) =>
      Object.fromEntries(keys.slice(0, count).map((key) => [key, "Não"]));
    expect(liveText(progress(answered(1)))).toBe("");
    expect(liveText(progress(answered(5)))).toBe(liveText(progress(answered(6))));
    expect(liveText(progress(answered(5)))).toContain(`5 de ${total}`);
  });
});

describe("agendamento público: alvos de toque e estado selecionado", () => {
  const modal = read("components/BookingModal.tsx");

  it("setas de data aparecem no celular, têm 44px e não cobrem os cartões", () => {
    for (const label of ["Datas anteriores", "Próximas datas"]) {
      const button = modal.split("<button").find((chunk) => chunk.includes(label));
      const classes = /className="([^"]*)"/.exec(button ?? "")?.[1];
      expect(classes).toContain("h-11 w-11");
      expect(classes).not.toMatch(/\bhidden\b|\babsolute\b/);
    }
  });

  it("meses e dias anunciam a seleção e os meses têm 44px", () => {
    expect(modal).toContain("aria-pressed={isSelected}");
    expect(modal).toContain("aria-pressed={isActive && !isBlockedDay}");
    expect(modal).toContain("flex-none min-h-11 min-w-11");
  });

  it("tipo de atendimento e horários têm 44px", () => {
    expect(modal).toMatch(/id="type" className="[^"]*min-h-11/);
    expect(modal).toMatch(/value="particular" className="min-h-11"/);
    expect(modal).toMatch(/`min-h-11 py-2\.5 px-2/);
  });

  it("respeita movimento reduzido nas rolagens e anuncia o carregamento", () => {
    expect(modal).toContain("prefers-reduced-motion: reduce");
    expect(modal).not.toContain('behavior: "smooth"');
    expect(modal).toContain('role="status"');
    expect(read("routes/anamnese.tsx")).toContain('role="status"');
  });
});

describe("texto do /agendar", () => {
  it("não apresenta a anamnese como parte do agendamento", () => {
    const page = read("routes/agendar.tsx").replace(/\s+/g, " ");
    expect(page).toContain(
      "Escolha o horário, informe os dados do paciente e receba a confirmação pelo WhatsApp",
    );
    expect(page).toContain("<h3>Informe os dados do paciente</h3>");
    expect(page).not.toMatch(/preencha a ficha/i);
    expect(page).toContain("etapa própria");
  });
});
