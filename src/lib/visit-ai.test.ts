import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PROCEDURE_CATALOG } from "@/lib/procedures";
import type { VisitReading } from "@/lib/visit-ai";
import { redactVisitText, visitDraftFromReading } from "@/lib/visit-ai-draft";
import { readVisit } from "@/lib/visit-ai.server";

const EMPTY: VisitReading = {
  items: [],
  health_alerts: [],
  return_in: null,
  return_date: null,
  discount: null,
  installments: null,
  paid_today: null,
  doubts: [],
};
const idOf = (pattern: RegExp) => DEFAULT_PROCEDURE_CATALOG.find((c) => pattern.test(c.name))!.id;
const draftOf = (reading: Partial<VisitReading>, original: string) =>
  visitDraftFromReading({ ...EMPTY, ...reading }, original, {
    catalog: DEFAULT_PROCEDURE_CATALOG,
    patientName: "Fernanda Lima",
    todayIso: "2026-12-22",
  });

describe("redactVisitText", () => {
  it("tira nome, documento, telefone e e-mail", () => {
    const sent = redactVisitText(
      "Atendi a Fernanda de Lima Rosa, CPF 123.456.789-09, tel (96) 98111-2222, fe@x.com.br. Cárie no 36.",
      ["Fernanda de Lima Rosa"],
    );
    expect(sent).not.toMatch(/fernanda|lima|rosa|123|98111|fe@x/i);
    expect(sent).toContain("Cárie no 36.");
  });

  it("pega nome sem acento ou minúsculo e não apaga palavras comuns", () => {
    expect(redactVisitText("a jose voltou, falta a coroa do 26", ["José Coroa"])).toBe(
      "a paciente voltou, falta a coroa do 26",
    );
    expect(redactVisitText("dentes 11, 12, 36 e 46, pagou 1.250,50", ["Ana Lima"])).toBe(
      "dentes 11, 12, 36 e 46, pagou 1.250,50",
    );
  });
});

describe("visitDraftFromReading", () => {
  it("usa o preço da tabela e conta as faces por conta própria", () => {
    const draft = draftOf(
      {
        items: [
          {
            tooth: 36,
            surfaces: ["O", "M"],
            procedure_id: idOf(/Resina Composta \(1 Face\)/),
            description: "cárie",
            status: "planned",
          },
        ],
        discount: { value: 10, type: "percent" },
      },
      "Cárie no trinta e seis, oclusal e mesial, 10% de desconto",
    );
    expect(draft.items[0]).toMatchObject({
      procedureName: expect.stringMatching(/2 Faces/),
      cost: 290,
    });
    expect(draft.items[0].warning).toBeUndefined();
    expect(draft.discount).toBe(29);
  });

  it("avisa quando a IA traz um dente que não foi dito", () => {
    const item = {
      surfaces: [],
      procedure_id: null,
      description: "implante",
      status: "planned" as const,
    };
    const draft = draftOf(
      {
        items: [
          { ...item, tooth: 47 },
          { ...item, tooth: 99 },
          { ...item, tooth: 46 },
        ],
      },
      "Falta o implante do 46",
    );
    expect(draft.items[0].warning).toMatch(/não aparece no relato/);
    expect(draft.items[1]).toMatchObject({
      toothNumber: 0,
      warning: expect.stringMatching(/não aparece/),
    });
    expect(draft.items[2]).toMatchObject({
      cost: 0,
      warning: expect.stringMatching(/Fora da tabela/),
    });
  });

  it("mantém a alergia que só as regras locais acharam", () => {
    const draft = draftOf({ health_alerts: ["Asma"] }, "Alérgica a dipirona e tem asma.");
    expect(draft.warnings).toEqual(["Asma", "Alergia: dipirona"]);
  });

  it("calcula o retorno aqui e recusa data passada ou inválida", () => {
    expect(draftOf({ return_in: { amount: 6, unit: "month" } }, "x").returnDate).toBe("2027-06-22");
    expect(draftOf({ return_date: "2027-01-15" }, "x").returnDate).toBe("2027-01-15");
    expect(draftOf({ return_date: "2026-01-15" }, "x").returnDate).toBe("");
    expect(draftOf({ return_date: "2027-13-45" }, "x").returnDate).toBe("");
  });

  it("não presume a forma de pagamento", () => {
    const draft = draftOf({ paid_today: { amount_brl: 180.5, method: null } }, "pagou 180,50");
    expect(draft).toMatchObject({ paidCents: 18050, paymentMethod: null });
  });
});

describe("readVisit", () => {
  const request = { text: "RELATO-SECRETO", catalog: [{ id: "a", name: "Limpeza" }] };
  const parse = vi.fn();
  const client = { beta: { messages: { parse } } } as unknown as Anthropic;
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    parse.mockReset();
    logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("ANTHROPIC_API_KEY", "teste");
    vi.stubEnv("VISIT_AI_ENABLED", "true");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    logged.mockRestore();
  });

  it("não chama a API sem a chave ou sem a autorização", async () => {
    vi.stubEnv("VISIT_AI_ENABLED", "");
    expect(await readVisit(request, client)).toBeNull();
    vi.stubEnv("VISIT_AI_ENABLED", "true");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await readVisit(request, client)).toBeNull();
    expect(parse).not.toHaveBeenCalled();
  });

  it("devolve a leitura e não envia preços", async () => {
    parse.mockResolvedValue({ stop_reason: "end_turn", parsed_output: EMPTY });
    expect(await readVisit(request, client)).toEqual(EMPTY);
    expect(parse.mock.calls[0][0].messages[0].content).toContain("a: Limpeza");
  });

  it.each(["refusal", "max_tokens", "schema_enforcement_failed"])(
    "descarta a resposta com %s",
    async (stop_reason) => {
      parse.mockResolvedValue({ stop_reason, parsed_output: EMPTY });
      expect(await readVisit(request, client)).toBeNull();
    },
  );

  it("em erro, cai para as regras e não registra o relato", async () => {
    parse.mockRejectedValue(
      new Anthropic.APIConnectionError({ message: "falhou em RELATO-SECRETO" }),
    );
    expect(await readVisit(request, client)).toBeNull();
    parse.mockRejectedValue(new Error("RELATO-SECRETO"));
    expect(await readVisit(request, client)).toBeNull();
    expect(JSON.stringify(logged.mock.calls)).not.toContain("SECRETO");
  });
});
