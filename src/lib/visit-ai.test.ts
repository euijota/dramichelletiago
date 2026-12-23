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
  const fetcher = vi.fn<typeof fetch>();
  const reply = (body: unknown, status = 200) =>
    fetcher.mockResolvedValue(new Response(JSON.stringify(body), { status }));
  const finished = (text: string, finishReason = "STOP") => ({
    candidates: [
      { finishReason, content: { parts: [{ text: "rascunho", thought: true }, { text }] } },
    ],
  });
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetcher.mockReset();
    logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("GEMINI_API_KEY", "chave-teste");
    vi.stubEnv("VISIT_AI_ENABLED", "true");
  });
  afterEach(() => {
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/SECRETO|chave-teste/);
    vi.unstubAllEnvs();
    logged.mockRestore();
  });

  it("não chama a API sem a chave ou sem a autorização", async () => {
    vi.stubEnv("VISIT_AI_ENABLED", "");
    expect(await readVisit(request, fetcher)).toBeNull();
    vi.stubEnv("VISIT_AI_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await readVisit(request, fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("devolve a leitura, com a chave só no cabeçalho", async () => {
    reply(finished(JSON.stringify(EMPTY)));
    expect(await readVisit(request, fetcher)).toEqual(EMPTY);
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).not.toContain("chave-teste");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("chave-teste");
    const body = JSON.parse(String(init?.body));
    expect(body.contents[0].parts[0].text).toContain("a: Limpeza");
    expect(body.store).toBe(false);
  });

  it.each(["SAFETY", "MAX_TOKENS", "PROHIBITED_CONTENT"])(
    "descarta a resposta com %s",
    async (reason) => {
      reply(finished(JSON.stringify(EMPTY), reason));
      expect(await readVisit(request, fetcher)).toBeNull();
    },
  );

  it("descarta pedido bloqueado e resposta fora do formato", async () => {
    reply({ promptFeedback: { blockReason: "SAFETY" } });
    expect(await readVisit(request, fetcher)).toBeNull();
    reply(finished("RELATO-SECRETO"));
    expect(await readVisit(request, fetcher)).toBeNull();
    reply(finished('{"items":"RELATO-SECRETO"}'));
    expect(await readVisit(request, fetcher)).toBeNull();
  });

  it.each([400, 403, 429, 500])("em erro %s, cai para as regras", async (status) => {
    reply({ error: { message: "RELATO-SECRETO" } }, status);
    expect(await readVisit(request, fetcher)).toBeNull();
  });

  it("em falha de rede, cai para as regras", async () => {
    fetcher.mockRejectedValue(new Error("RELATO-SECRETO"));
    expect(await readVisit(request, fetcher)).toBeNull();
  });
});
