import { describe, expect, it } from "vitest";
import { DEFAULT_PROCEDURE_CATALOG } from "@/lib/procedures";
import {
  addToIsoDate,
  budgetItemsOf,
  buildVisitMessage,
  parseVisitNarrative,
  type OpenProcedure,
} from "@/lib/visit-narrative";

const parse = (text: string, openProcedures: OpenProcedure[] = [], patientName = "Fernanda Lima") =>
  parseVisitNarrative(text, {
    catalog: DEFAULT_PROCEDURE_CATALOG,
    patientName,
    openProcedures,
    todayIso: "2026-12-22",
  });
const brief = (text: string, open?: OpenProcedure[]) =>
  parse(text, open).items.map((i) => [i.toothNumber, i.catalogItemId, i.surfaces.join(""), i.kind]);

describe("parseVisitNarrative", () => {
  it("separa achados, o que foi feito e o que já existia", () => {
    const text =
      "Atendi a Fernanda Lima, alérgica a dipirona. Cárie no 36 oclusal e no 15 mesial. O 26 já tem canal e falta a coroa. Fiz limpeza hoje, pagou 180 no pix. Orçamento em 4 vezes, voltar em 6 meses.";
    expect(brief(text)).toEqual([
      [36, "proc-restauracao-resina-1f", "O", "planned"],
      [15, "proc-restauracao-resina-1f", "M", "planned"],
      [26, "proc-endo-multirradicular", "", "preexisting"],
      [26, "proc-coroa-total", "", "planned"],
      [0, "proc-profilaxia-atf", "", "completed"],
    ]);
    const draft = parse(text);
    expect(draft).toMatchObject({
      warnings: ["Alergia: dipirona"],
      returnDate: "2027-06-22",
      installments: 4,
      paidCents: 18000,
      paymentMethod: "pix",
      otherPatientName: null,
    });
    expect(draft.items[2].cost).toBe(0);
  });

  it("entende ditado sem pontuação e números por extenso", () => {
    const text =
      "alérgica a dipirona cárie no trinta e seis oclusal o vinte e seis já tem canal e falta a coroa fiz limpeza voltar em quinze dias";
    expect(brief(text)).toEqual([
      [36, "proc-restauracao-resina-1f", "O", "planned"],
      [26, "proc-endo-multirradicular", "", "preexisting"],
      [26, "proc-coroa-total", "", "planned"],
      [0, "proc-profilaxia-atf", "", "completed"],
    ]);
    expect(parse(text)).toMatchObject({
      warnings: ["Alergia: dipirona"],
      returnDate: "2027-01-06",
    });
  });

  it("escolhe a restauração pela quantidade de faces", () => {
    expect(brief("Fiz a restauração do 36 oclusal e mesial")).toEqual([
      [36, "proc-restauracao-resina-2f", "OM", "completed"],
    ]);
  });

  it("não confunde idade, prazo, parcela, valor, hora e data com dente", () => {
    expect(
      brief(
        "Cárie. Paciente de 34 anos, voltar em 15 dias às 14h, dia 22/12, em 12x, pagou R$ 85,00",
      ),
    ).toEqual([]);
  });

  it("não registra o que foi negado", () => {
    const draft = parse("Nega alergia a penicilina, não é hipertensa, sem cárie. Extração do 48.");
    expect(draft.warnings).toEqual([]);
    expect(draft.items.map((i) => i.toothNumber)).toEqual([48]);
    expect(draft.items[0].procedureName).toMatch(/^Exodontia/);
  });

  it("liga ao procedimento em aberto em vez de duplicar", () => {
    const open: OpenProcedure[] = [
      {
        id: "p1",
        tooth_number: 36,
        procedure_name: "Restauração em Resina Composta (1 Face)",
        status: "planned",
      },
      {
        id: "p2",
        tooth_number: 46,
        procedure_name: "Coroa Total (Porcelana / Zircônia / E-max)",
        status: "planned",
      },
      {
        id: "p3",
        tooth_number: 15,
        procedure_name: "Restauração em Resina Composta (1 Face)",
        status: "completed",
      },
    ];
    const draft = parse(
      "Fiz a restauração do 36 oclusal e mesial. Mandei a coroa do 46 para o laboratório. Cárie no 15 distal.",
      open,
    );
    expect(draft.items.map((i) => [i.kind, i.matchedProcedureId])).toEqual([
      ["completed", "p1"],
      ["in_progress", "p2"],
      ["planned", undefined],
    ]);
    expect(budgetItemsOf(draft.items).map((i) => i.toothNumber)).toEqual([15]);
  });

  it("respeita o material da restauração dito antes ou depois do dente", () => {
    const materials = (text: string) =>
      parse(text).items.map((i) => [i.toothNumber, i.catalogItemId.split("-").slice(2).join("-")]);
    expect(materials("Fiz restauração em ionômero no 36 oclusal e no 75 mesial")).toEqual([
      [36, "ionomero-1f"],
      [75, "ionomero-1f"],
    ]);
    expect(materials("Restaurei o 36 oclusal e mesial com ionômero de vidro")).toEqual([
      [36, "ionomero-2f"],
    ]);
    expect(
      materials("Fiz restauração em resina no 36 oclusal e em ionômero no 37 oclusal"),
    ).toEqual([
      [36, "resina-1f"],
      [37, "ionomero-1f"],
    ]);
    expect(materials("Restaurei o 36 oclusal com resina e o 37 oclusal com ionômero")).toEqual([
      [36, "resina-1f"],
      [37, "ionomero-1f"],
    ]);
    expect(materials("Cárie no 36 oclusal, fiz curativo com ionômero")).toEqual([
      [36, "resina-1f"],
    ]);
  });

  it("implante fora da tabela não vira restauração", () => {
    const [item] = parse("Implante no 46").items;
    expect(item).toMatchObject({ procedureName: "Implante", catalogItemId: "", cost: 0 });
    expect(item.warning).toMatch(/tabela/);
  });

  it("avisa quando o relato cita outra pessoa", () => {
    expect(parse("Atendi a Juliana Prado. Fiz limpeza.").otherPatientName).toBe("Juliana");
    expect(parse("Atendi a Fernanda. Fiz limpeza.").otherPatientName).toBeNull();
  });

  it("não inventa a forma de pagamento e lê milhar", () => {
    const draft = parse("Pagou R$ 1.250,50. Coroa no 26 com desconto de 10%");
    expect(draft).toMatchObject({ paidCents: 125050, paymentMethod: null });
    expect(draft.discount).toBeCloseTo(draft.items[0].cost / 10);
  });

  it("texto sem nada reconhecível devolve rascunho vazio", () => {
    expect(parse("Conversamos sobre o tratamento")).toMatchObject({
      items: [],
      warnings: [],
      returnDate: "",
      paidCents: null,
    });
  });
});

describe("addToIsoDate", () => {
  it("não estoura o fim do mês", () => {
    expect(addToIsoDate("2026-08-31", 6, "month")).toBe("2027-02-28");
    expect(addToIsoDate("2026-12-22", 15, "day")).toBe("2027-01-06");
  });
});

describe("buildVisitMessage", () => {
  it("fala com o responsável e só mostra orçamento quando pedido", () => {
    const { items } = parse("Cárie no 75 oclusal");
    const base = {
      recipientName: "Ana Souza",
      patientName: "Pedro Souza",
      clinicName: "Dra. Michelle",
      items,
      discount: 0,
      installments: 2,
      returnDate: "2027-01-06",
    };
    const full = buildVisitMessage({ ...base, includeBudget: true });
    expect(full).toMatch(/^Olá, Ana!/);
    expect(full).toContain("com Pedro");
    expect(full).toMatch(/Total: R\$ .* em 2x/);
    expect(full).toContain("06/01/2027");
    expect(buildVisitMessage({ ...base, includeBudget: false })).not.toContain("R$");
  });
});
