import { describe, expect, it, vi } from "vitest";
import { parseOrcamentoInfo } from "@/lib/crc";
import { DEFAULT_PROCEDURE_CATALOG } from "@/lib/procedures";
import { parseVisitNarrative } from "@/lib/visit-narrative";
import {
  buildVisitEvolution,
  saveVisit,
  type VisitSaveDeps,
  type VisitSavePlan,
} from "@/lib/visit-narrative-save";

type Call = { op: string; table: string; data: unknown };

/** `fail` recebe a operação e devolve o erro a simular. */
function fakeDeps(fail: (op: string) => { code?: string; message: string } | null = () => null) {
  const calls: Call[] = [];
  const run = (op: string, table: string, data: unknown) => {
    const error = fail(`${op}:${table}`);
    if (!error) calls.push({ op, table, data });
    return { error };
  };
  const db = {
    from: (table: string) => ({
      insert: async (data: unknown) => run("insert", table, data),
      update: (data: unknown) => ({ eq: async () => run("update", table, data) }),
    }),
    rpc: async (name: string, data: unknown) => run("rpc", name, data),
  };
  const deps = {
    db: db as unknown as VisitSaveDeps["db"],
    ensureOdontogramId: vi.fn(async () => "odo-1"),
    addWarnings: vi.fn(async () => ""),
  };
  return { calls, deps };
}

function planFor(text: string, patch: Partial<VisitSavePlan> = {}): VisitSavePlan {
  const draft = parseVisitNarrative(text, {
    catalog: DEFAULT_PROCEDURE_CATALOG,
    patientName: "Fernanda Lima",
    todayIso: "2026-12-22",
    openProcedures: [
      {
        id: "open-46",
        tooth_number: 46,
        procedure_name: "Coroa Total (Porcelana / Zircônia / E-max)",
        status: "planned",
      },
    ],
  });
  return {
    ...draft,
    patientId: "pat-1",
    funnelStage: "triagem",
    todayIso: "2026-12-22",
    createBudget: true,
    insuranceTable: "PARTICULAR",
    ids: { evolution: "ev-1", budget: "bu-1", payment: "pay-1" },
    ...patch,
  };
}

const FULL =
  "Alérgica a dipirona. Cárie no 36 oclusal. Fiz limpeza, pagou 180 no pix. Mandei a coroa do 46 para o laboratório. Voltar em 15 dias.";

describe("saveVisit", () => {
  it("grava alerta, odontograma, evolução, orçamento, caixa e retorno", async () => {
    const { calls, deps } = fakeDeps();
    await saveVisit(planFor(FULL), new Set(), deps);
    expect(deps.addWarnings).toHaveBeenCalledWith("pat-1", ["Alergia: dipirona"]);
    expect(calls.map((c) => `${c.op}:${c.table}`)).toEqual([
      "insert:odontogram_procedures",
      "update:odontogram_procedures",
      "insert:clinical_records",
      "insert:clinical_records",
      "rpc:clinical_record_patient_payment",
      "update:patients",
    ]);
    expect(calls[1].data).toMatchObject({
      status: "in_progress",
      notes: "No laboratório desde 22/12/2026",
    });
    expect(calls[4].data).toMatchObject({ p_amount_cents: 18000, p_idempotency_key: "pay-1" });
    expect(calls[5].data).toMatchObject({
      return_alert_date: "2027-01-06",
      funnel_stage: "tratamento",
    });
  });

  it("grava o orçamento no formato que o CRC lê", async () => {
    const { calls, deps } = fakeDeps();
    await saveVisit(planFor("Cárie no 36 oclusal, em 3x"), new Set(), deps);
    const budget = calls.filter((c) => c.table === "clinical_records")[1].data as {
      title: string;
      content: string;
    };
    expect(budget.title).toContain("[Aberto]");
    expect(budget.content).toContain("Parcelado em 3x no cartão");
    expect(parseOrcamentoInfo(budget.title, budget.content).amount).toBeTruthy();
    expect(calls.at(-1)?.data).toEqual({ funnel_stage: "orcamento" });
  });

  it("depois de uma falha, continua de onde parou sem repetir", async () => {
    let broken = true;
    const { calls, deps } = fakeDeps((op) =>
      broken && op.startsWith("rpc:") ? { message: "sem rede" } : null,
    );
    const plan = planFor(FULL);
    const done = new Set<string>();
    await expect(saveVisit(plan, done, deps)).rejects.toThrow("sem rede");
    broken = false;
    await saveVisit(plan, done, deps);
    expect(calls).toHaveLength(6);
    expect(deps.addWarnings).toHaveBeenCalledTimes(1);
  });

  it("trata id repetido como já gravado, mas não esconde outros erros", async () => {
    const duplicated = fakeDeps((op) =>
      op.startsWith("insert:") ? { code: "23505", message: "duplicate key" } : null,
    );
    await expect(saveVisit(planFor(FULL), new Set(), duplicated.deps)).resolves.toBeUndefined();
    const denied = fakeDeps((op) =>
      op.startsWith("insert:") ? { code: "42501", message: "Acesso negado" } : null,
    );
    await expect(saveVisit(planFor(FULL), new Set(), denied.deps)).rejects.toThrow("Acesso negado");
  });

  it("se o alerta de saúde falhar, nada mais é gravado", async () => {
    const { calls, deps } = fakeDeps();
    deps.addWarnings.mockRejectedValueOnce(new Error("falhou"));
    await expect(saveVisit(planFor(FULL), new Set(), deps)).rejects.toThrow("falhou");
    expect(calls).toEqual([]);
  });
});

describe("buildVisitEvolution", () => {
  it("limpeza só planejada não vai ao título, para não disparar o retorno de 6 meses", () => {
    expect(buildVisitEvolution(planFor("Precisa de limpeza")).title).toBe("Relato do atendimento");
    expect(buildVisitEvolution(planFor("Fiz limpeza")).title).toMatch(/Profilaxia/);
  });

  it("não acrescenta passos clínicos que não foram relatados", () => {
    expect(buildVisitEvolution(planFor("Fiz limpeza")).content).not.toMatch(/Descrição Clínica/);
  });
});
