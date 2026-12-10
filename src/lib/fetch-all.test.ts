import { describe, expect, it } from "vitest";
import { fetchAll } from "./fetch-all";

const rows = Array.from({ length: 3297 }, (_, i) => i);
/** Imita a API: nunca devolve mais que `cap` linhas por pedido. */
const api = (cap: number) => (from: number, to: number) =>
  Promise.resolve({ data: rows.slice(from, Math.min(to + 1, from + cap)), error: null });

describe("fetchAll", () => {
  it("traz tudo mesmo com o corte de 1000 linhas", async () => {
    expect(await fetchAll(api(1000))).toEqual(rows);
  });

  it("não perde linhas se o limite do projeto for menor", async () => {
    expect(await fetchAll(api(500))).toEqual(rows);
  });

  it("repassa o erro da consulta", async () => {
    await expect(
      fetchAll(() => Promise.resolve({ data: null, error: new Error("falhou") })),
    ).rejects.toThrow("falhou");
  });
});
