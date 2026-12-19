import { describe, expect, it } from "vitest";
import {
  EVIDENCE_AREAS,
  evidenceLinks,
  evidenceSearchHref,
  evidenceReferences,
  evidenceTopics,
} from "./clinical-evidence";

describe("Biblioteca Clínica", () => {
  it("mantém temas opcionais por área e exclui o atalho de terceiro molar", () => {
    for (const area of EVIDENCE_AREAS) {
      expect(evidenceTopics(area).every((topic) => topic.area === area)).toBe(true);
    }
    expect(evidenceTopics("Laserterapia")).toEqual([]);
    expect(evidenceLinks("laser-terceiro-molar")).toBeNull();
  });

  it("envia somente termos predefinidos e filtra a BVS pela BBO", () => {
    const links = evidenceLinks("carie-infantil")!;
    const pubmed = new URL(links.pubmed.href);
    const bbo = new URL(links.bbo.href);
    expect(pubmed.origin).toBe("https://pubmed.ncbi.nlm.nih.gov");
    expect([...pubmed.searchParams.keys()]).toEqual(["term"]);
    expect(pubmed.searchParams.get("term")).toBe(links.pubmed.query);
    expect(bbo.origin).toBe("https://pesquisa.bvsalud.org");
    expect([...bbo.searchParams.keys()]).toEqual(["lang", "filter[db][]", "q"]);
    expect(bbo.searchParams.get("filter[db][]")).toBe("BBO");
    expect(bbo.searchParams.get("q")).toBe(links.bbo.query);
    expect(evidenceLinks("nome-cpf-ou-identificador-de-prontuario")).toBeNull();
  });

  it("envia os termos livres exatamente como digitados, sem filtro obrigatório por área", () => {
    const query = 'fotobiomodulação & ("aftas" OR mucosite)';
    const pubmed = new URL(evidenceSearchHref("pubmed", "  " + query + "  ")!);
    expect(pubmed.origin).toBe("https://pubmed.ncbi.nlm.nih.gov");
    expect([...pubmed.searchParams.entries()]).toEqual([["term", query]]);
    const bbo = new URL(evidenceSearchHref("bbo", query)!);
    expect(bbo.origin).toBe("https://pesquisa.bvsalud.org");
    expect(bbo.searchParams.get("filter[db][]")).toBe("BBO");
    expect(bbo.searchParams.get("q")).toBe(query);
  });

  it("recusa busca vazia, longa demais ou com identificadores óbvios", () => {
    for (const term of [
      "   ",
      "a".repeat(301),
      "teste+ficticio@example.com",
      "000.000.000-00",
      "00000000000",
      "(00) 00000-0000",
      "00 00000-0000",
      "+55 00 00000 0000",
    ]) {
      expect(evidenceSearchHref("pubmed", term)).toBeNull();
      expect(evidenceSearchHref("bbo", term)).toBeNull();
    }
  });

  it("separa diretrizes por área e inclui revisões em todas", () => {
    expect(evidenceReferences("Odontopediatria").map((r) => r.name)).toEqual([
      "AAPD",
      "Cochrane Oral Health",
    ]);
    expect(evidenceReferences("Clínica Geral").map((r) => r.name)).toEqual([
      "Ministério da Saúde",
      "ADA",
      "Cochrane Oral Health",
    ]);
    expect(evidenceReferences("Laserterapia").map((r) => r.name)).toEqual([
      "WALT",
      "Cochrane Oral Health",
    ]);
  });
});
