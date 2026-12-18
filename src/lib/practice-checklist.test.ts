import { describe, expect, it } from "vitest";
import {
  CHECKLIST_ITEMS,
  ORDERED,
  autoNaReason,
  checklistStats,
  isSuspended,
} from "./practice-checklist";

describe("checklist da RDC", () => {
  it("51 itens com id único, numerados em sequência por bloco", () => {
    expect(CHECKLIST_ITEMS).toHaveLength(51);
    expect(new Set(CHECKLIST_ITEMS.map((i) => i.id)).size).toBe(51);
    expect(ORDERED.map((i) => i.num)).toEqual(Array.from({ length: 51 }, (_, i) => i + 1));
    // Blocos contíguos.
    const seq = ORDERED.map((i) => i.bloco).filter((b, i, a) => b !== a[i - 1]);
    expect(new Set(seq).size).toBe(seq.length);
  });

  it("perfil marca não se aplica sozinho", () => {
    const p = {
      dentistas: "1",
      consultorios: "1",
      raiox: "nao" as const,
      processamento: "interno" as const,
    };
    for (const id of [39, 48, 49, 50, 51, 31, 16, 27]) expect(autoNaReason(id, p)).not.toBeNull();
    expect(autoNaReason(39, { dentistas: "2" })).toBeNull();
    expect(autoNaReason(48, { raiox: "sim" })).toBeNull();
    // Sem perfil preenchido: valores padrão (1 dentista, 1 consultório, interno, com raio-X).
    expect(autoNaReason(39, {})).not.toBeNull();
    expect(autoNaReason(48, {})).toBeNull();
    // Campo apagado no formulário conta como 1.
    expect(autoNaReason(39, { dentistas: "" })).not.toBeNull();
    expect(autoNaReason(16, { consultorios: "" })).not.toBeNull();
  });

  it("porcentagem só conta itens aplicáveis; liminar tira os suspensos", () => {
    const answers = { 1: "ok", 3: "ok", 2: "bad", 6: "ok" } as const;
    const base = checklistStats(answers, { raiox: "sim" });
    expect(base).toMatchObject({ ok: 3, bad: 1, susp: 0 });
    expect(base.aplicaveis).toBe(51 - base.na);
    const lim = checklistStats(answers, { raiox: "sim", anterior: "sim" });
    expect(lim.susp).toBe(8);
    expect(lim.ok).toBe(2); // o 6 (suspenso) sai da conta
    expect(lim.bad).toBe(0);
    expect(lim.aplicaveis).toBe(51 - lim.na - 8);
    expect(isSuspended(2, answers, { anterior: "sim" })).toBe(true);
    // Item suspenso que também é N/A pelo perfil conta como N/A.
    expect(isSuspended(2, answers, { anterior: "nao" })).toBe(false);
  });

  it("marcação manual de N/A conta como não se aplica", () => {
    const s = checklistStats(
      { 1: "na" },
      { raiox: "sim", dentistas: "2", consultorios: "2", processamento: "terceirizado" },
    );
    expect(s.na).toBe(1);
    expect(s.pend).toBe(50);
  });
});
