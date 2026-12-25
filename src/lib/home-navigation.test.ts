import { describe, expect, it } from "vitest";
import { selectHomeSection, type HomeSection } from "@/lib/home-navigation";
import { TREATMENTS, isExtraService } from "@/lib/site-content";

describe("navegação da home", () => {
  it("acompanha a seção no ponto de leitura, inclusive ao voltar ao topo", () => {
    const sections: { path: HomeSection; top: number }[] = [
      { path: "/", top: 0 },
      { path: "/sobre", top: 700 },
      { path: "/tratamentos", top: 1450 },
      { path: "/sobre", top: 2800 },
      { path: "/contato", top: 4000 },
    ];
    expect(selectHomeSection(sections, 150)).toBe("/");
    expect(selectHomeSection(sections, 700)).toBe("/sobre");
    expect(selectHomeSection(sections, 1550)).toBe("/tratamentos");
    expect(selectHomeSection(sections, 3000)).toBe("/sobre");
    expect(selectHomeSection(sections, 4500)).toBe("/contato");
    expect(selectHomeSection([], 0)).toBe("/");
  });
  it("exibe nome genérico para o tratamento, mantendo a marca no conteúdo e sem duplicar serviços", () => {
    const aligners = TREATMENTS.find((t) => t.name === "Alinhadores invisíveis");
    expect(aligners?.text).toContain("Esthetic Aligner");
    expect(TREATMENTS.map((t) => t.name)).not.toContain("Esthetic Aligner");
    expect(isExtraService("Esthetic Aligner (Alinhadores Invisíveis)")).toBe(false);
    expect(isExtraService("Alinhadores invisíveis")).toBe(false);
    expect(isExtraService("Odontopediatria")).toBe(true);
  });
});
