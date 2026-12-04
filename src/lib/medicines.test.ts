import { describe, expect, it } from "vitest";
import { MEDICINE_CATALOG, catalogInstructions } from "./medicines";

describe("lista de medicamentos", () => {
  it("nomes únicos, para a escolha trazer a posologia certa", () => {
    const names = MEDICINE_CATALOG.map((m) => m.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("nome exato traz a posologia; texto livre não", () => {
    expect(catalogInstructions("Azitromicina 500mg (1 cx)")).toMatch(/3 dias/);
    expect(catalogInstructions("Amoxi")).toBeUndefined();
  });
});
