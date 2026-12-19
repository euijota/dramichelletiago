import { describe, expect, it } from "vitest";
import {
  EVIDENCE_AREAS,
  evidenceLinks,
  evidenceReferences,
  evidenceTopics,
} from "./clinical-evidence";

describe("Biblioteca Clínica", () => {
  it("exibe ao menos um tema de estudo nas três áreas", () => {
    for (const area of EVIDENCE_AREAS) {
      expect(evidenceTopics(area).length).toBeGreaterThan(0);
      expect(evidenceTopics(area).every((topic) => topic.area === area)).toBe(true);
    }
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
