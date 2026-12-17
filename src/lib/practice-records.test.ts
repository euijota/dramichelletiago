import { describe, expect, it } from "vitest";
import {
  compareLogs,
  comparisonText,
  deadlineState,
  importV13Backup,
  nextWeeklyTest,
  notificationDeadline,
  notificationStatus,
  parseAutoclaveLog,
  visibleBooks,
  type PracticeRecord,
} from "./practice-records";

let n = 0;
const rec = (over: Partial<PracticeRecord>): PracticeRecord => ({
  id: String(++n),
  kind: "carga",
  book: null,
  occurred_on: "2026-12-14",
  lote: `L${n}`,
  data: {},
  file_path: null,
  imported_from: null,
  created_at: `2026-12-14T10:00:0${n % 10}Z`,
  created_by_name: "ASB",
  annulled_at: null,
  annulled_by_name: null,
  annul_reason: null,
  ...over,
});

describe("teste semanal da autoclave (art. 89)", () => {
  it("é a última carga aprovada com IB + 7 dias; anulada e reprovada não contam", () => {
    expect(nextWeeklyTest([])).toBeNull();
    const rs = [
      rec({ occurred_on: "2026-12-07", data: { ib: true, resultado: "Aprovado" } }),
      rec({
        occurred_on: "2026-12-14",
        data: { ib: true, resultado: "Aprovado" },
        annulled_at: "x",
      }),
      rec({ occurred_on: "2026-12-15", data: { ib: true, resultado: "Reprovado" } }),
      rec({ occurred_on: "2026-12-16", data: { ib: false, resultado: "Aprovado" } }),
    ];
    expect(nextWeeklyTest(rs)).toBe("2026-12-14");
    expect(
      nextWeeklyTest([
        rec({ occurred_on: "2026-12-28", data: { ib: true, resultado: "Aprovado" } }),
      ]),
    ).toBe("2027-01-04");
  });
});

describe("notificação de eventos adversos (art. 120)", () => {
  it("prazo é o 15º dia útil do mês seguinte", () => {
    expect(notificationDeadline(2026, 11)).toBe("2026-12-21");
    expect(notificationDeadline(2027, 0)).toBe("2027-01-21");
  });

  it("pendente, atrasada ou registrada; anulada não vale", () => {
    expect(notificationStatus([], "2026-12-17")).toEqual({
      competencia: "2026-11",
      deadline: "2026-12-21",
      state: "pendente",
    });
    expect(notificationStatus([], "2026-12-22").state).toBe("atrasada");
    const r = rec({
      kind: "livro",
      book: "notificacao",
      lote: null,
      data: { competencia: "2026-11" },
    });
    expect(notificationStatus([r], "2026-12-22").state).toBe("registrada");
    expect(notificationStatus([{ ...r, annulled_at: "x" }], "2026-12-22").state).toBe("atrasada");
    // Janeiro olha dezembro do ano anterior.
    expect(notificationStatus([], "2027-01-05").competencia).toBe("2026-12");
  });
});

describe("log do pen-drive da autoclave", () => {
  const log = [
    "128 0 1 0 0 1",
    "128 0 2 0 0 2",
    "159 6 2 1 0 3",
    "32 0 2 1 2 5", // pulou o 4 e a soma bate
    "32 0 2 1 1 3", // caiu
    "190 0 2 2 1 6", // soma 5 ≠ 6
  ].join("\n");

  it("conta códigos, alarmes e irregularidades", () => {
    const r = parseAutoclaveLog(log)!;
    expect(r.total).toBe(6);
    expect(r.contadores).toEqual([2, 2, 1]);
    expect(r.porCodigo).toEqual({ "128": 2, "159": 1, "32": 2, "190": 1 });
    expect(r.alarmes).toEqual([{ linha: 3, ciclo: 3, codigo: 159, alarme: 6 }]);
    expect(r.irreg).toHaveLength(5); // linha 5: soma errada e total caiu
    expect(r.irreg[0]).toMatch(/pulou de 3 para 5/);
  });

  it("recusa arquivo fora do formato", () => {
    expect(parseAutoclaveLog("")).toBeNull();
    expect(parseAutoclaveLog("1 2 3\n")).toBeNull();
    expect(parseAutoclaveLog("a b c d e f")).toBeNull();
  });

  it("compara ciclos novos com cargas do período", () => {
    const logA = rec({ kind: "log", lote: null, occurred_on: "2026-12-10", data: { total: 100 } });
    const logB = rec({ kind: "log", lote: null, occurred_on: "2026-12-17", data: { total: 103 } });
    const carga = rec({ occurred_on: "2026-12-12" });
    const antes = rec({ occurred_on: "2026-12-10" });
    const c = compareLogs([logA, logB, carga, antes])!;
    expect(c).toEqual({ de: "2026-12-10", ate: "2026-12-17", zerou: false, ciclos: 3, cargas: 1 });
    expect(comparisonText(c)).toMatch(/2 ciclo\(s\) sem registro/);
    expect(compareLogs([logA, { ...logB, annulled_at: "x" }])).toBeNull();
    expect(compareLogs([logA, { ...logB, data: { total: 5 } }])).toMatchObject({ zerou: true });
  });
});

describe("validades e livros", () => {
  it("situação da validade", () => {
    expect(deadlineState(null, "2026-12-17").tone).toBe("none");
    expect(deadlineState("2026-12-16", "2026-12-17").text).toBe("Vencido há 1 dia(s)");
    expect(deadlineState("2026-12-17", "2026-12-17").text).toBe("Vence hoje");
    expect(deadlineState("2027-01-16", "2026-12-17").tone).toBe("warn");
    expect(deadlineState("2027-01-17", "2026-12-17").tone).toBe("ok");
  });

  it("livros de imersão e tecido só aparecem pelo perfil", () => {
    expect(visibleBooks({}).map((b) => b.id)).not.toContain("imersao");
    expect(visibleBooks({ imersao: "sim", tecido: "sim" })).toHaveLength(11);
  });
});

describe("importação do backup do Kit RDC v13", () => {
  it("converte cargas, livros, logs e validades, mantendo anulações", () => {
    const r = importV13Backup({
      perfil: { vacuo: "sim", raiox: "nao" },
      cargas: [
        {
          data: "2026-12-14",
          lote: " L0 ",
          equip: "Autoclave",
          resultado: "Aprovado",
          ib: true,
          operador: "Ana",
          anulado: { em: "2026-12-15T10:00:00Z", motivo: "lote errado", por: "Dra." },
        },
        { data: "", lote: "L9" },
      ],
      registros: [
        {
          livro: "pragas",
          data: "2026-12-01",
          executor: "Dedetiza",
          documento: "123",
          registradoEm: "x",
        },
        { livro: "inexistente", data: "2026-12-01" },
      ],
      logsAutoclave: [
        { nome: "ACT_LOG.TXT", importadoEm: "2026-12-16T12:00:00Z", total: 1261, alarmes: [] },
      ],
      validades: [
        { id: "v1", nome: "Licença sanitária", data: "2027-03-01" },
        { id: "v2", nome: "Teste semanal", data: "2026-12-21" },
      ],
      migracao: 12,
    })!;
    expect(r.profile).toEqual({ vacuo: "sim", imersao: "nao", tecido: "nao", raiox: "nao" });
    expect(r.rows.map((x) => x.kind)).toEqual(["carga", "livro", "log"]);
    expect(r.rows[0]).toMatchObject({
      lote: "L0",
      created_by_name: "Ana",
      annul_reason: "lote errado",
      annulled_by_name: "Dra.",
    });
    expect(r.rows[1].data).toMatchObject({ executor: "Dedetiza", documento: "123", validade: "" });
    expect(r.rows[2]).toMatchObject({ occurred_on: "2026-12-16", data: { total: 1261 } });
    expect(r.deadlines).toEqual([{ name: "Licença sanitária", due_on: "2027-03-01" }]);
    expect(r.skipped).toHaveLength(2);
  });

  it("recusa o que não é backup", () => {
    expect(importV13Backup(null)).toBeNull();
    expect(importV13Backup([])).toBeNull();
    expect(importV13Backup({ cargas: "x" })).toBeNull();
  });
});
