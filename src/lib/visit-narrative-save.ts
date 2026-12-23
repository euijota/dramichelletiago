import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { formatCentsToBRL, PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/finance";
import {
  calculateTreatmentPlanTotals,
  formatBRLValue,
  formatBudgetRecordContent,
  formatProcedureTarget,
  type TreatmentPlanItemInput,
} from "@/lib/procedures";
import { budgetItemsOf, formatIsoDateBr, type VisitItem } from "@/lib/visit-narrative";

export interface VisitSavePlan {
  patientId: string;
  funnelStage: string | null;
  todayIso: string;
  text: string;
  items: VisitItem[];
  warnings: string[];
  returnDate: string;
  createBudget: boolean;
  discount: number;
  installments: number;
  insuranceTable: string;
  paidCents: number | null;
  paymentMethod: PaymentMethod | null;
  /** Gerados ao abrir a revisão: repetir o salvamento não duplica nada no banco. */
  ids: { evolution: string; budget: string; payment: string };
}

export interface VisitSaveDeps {
  db: SupabaseClient<Database>;
  ensureOdontogramId: (patientId: string) => Promise<string>;
  addWarnings: (patientId: string, warnings: string[]) => Promise<string>;
}

const UNIQUE_VIOLATION = "23505";

const describeItem = (item: VisitItem) =>
  `${item.procedureName} — ${formatProcedureTarget(item.toothNumber, item.surfaces)}`;

/** Só entra o que foi dito: o texto-modelo da tabela descreve passos que a Dra. não relatou. */
export function buildVisitEvolution(plan: VisitSavePlan): { title: string; content: string } {
  const of = (kind: VisitItem["kind"]) => plan.items.filter((i) => i.kind === kind);
  const done = of("completed");
  const lines = [plan.text.trim()];
  for (const [label, items] of [
    ["Realizado", done],
    ["Em andamento (laboratório)", of("in_progress")],
    ["A fazer", of("planned")],
    ["Já existente", of("preexisting")],
  ] as const) {
    if (items.length > 0) lines.push("", `${label}:`, ...items.map((i) => `• ${describeItem(i)}`));
  }
  if (plan.returnDate) lines.push("", `Retorno previsto: ${formatIsoDateBr(plan.returnDate)}`);
  return {
    // O gatilho de retorno de 6 meses procura "profilaxia" no título: aqui só vai o que foi feito.
    title: done.length > 0 ? done.map((i) => i.procedureName).join(" · ") : "Relato do atendimento",
    content: lines.join("\n"),
  };
}

/**
 * Grava a revisão em etapas. `done` guarda as que já deram certo; se uma falhar, chamar de novo
 * com o mesmo plano continua dali. Os ids fixos cobrem a resposta perdida no meio do caminho.
 */
export async function saveVisit(
  plan: VisitSavePlan,
  done: Set<string>,
  { db, ensureOdontogramId, addWarnings }: VisitSaveDeps,
): Promise<void> {
  const step = async (name: string, run: () => Promise<void>) => {
    if (done.has(name)) return;
    await run();
    done.add(name);
  };
  const check = (error: { code?: string; message: string } | null, idempotentInsert = false) => {
    if (!error || (idempotentInsert && error.code === UNIQUE_VIOLATION)) return;
    throw new Error(error.message);
  };

  // Alerta de saúde primeiro: se ele falhar, nada mais é gravado e a Dra. fica sabendo.
  await step("warnings", async () => {
    if (plan.warnings.length > 0) await addWarnings(plan.patientId, plan.warnings);
  });

  await step("procedures", async () => {
    const fresh = plan.items.filter((i) => !i.matchedProcedureId);
    if (fresh.length === 0) return;
    const odontogramId = await ensureOdontogramId(plan.patientId);
    const { error } = await db.from("odontogram_procedures").insert(
      fresh.map((item) => ({
        id: item.id,
        odontogram_id: odontogramId,
        tooth_number: item.toothNumber,
        surfaces: item.surfaces,
        procedure_name: item.procedureName,
        status: item.kind === "preexisting" ? ("completed" as const) : item.kind,
        cost: item.cost > 0 ? item.cost : null,
        notes:
          item.kind === "in_progress"
            ? `${item.notes || "Em andamento"} desde ${formatIsoDateBr(plan.todayIso)}`
            : item.notes || null,
      })),
    );
    check(error, true);
  });

  for (const item of plan.items) {
    const id = item.matchedProcedureId;
    if (!id || (item.kind !== "completed" && item.kind !== "in_progress")) continue;
    await step(`procedure:${id}`, async () => {
      const { error } = await db
        .from("odontogram_procedures")
        .update(
          item.kind === "in_progress"
            ? {
                status: "in_progress",
                notes: `${item.notes || "Em andamento"} desde ${formatIsoDateBr(plan.todayIso)}`,
              }
            : { status: "completed" },
        )
        .eq("id", id);
      check(error);
    });
  }

  await step("evolution", async () => {
    const { error } = await db.from("clinical_records").insert({
      id: plan.ids.evolution,
      patient_id: plan.patientId,
      record_type: "evolucao",
      record_date: new Date().toISOString(),
      ...buildVisitEvolution(plan),
      metadata: {
        kind: "visit_narrative",
        procedures: plan.items.map((i) => ({
          procedureName: i.procedureName,
          toothNumber: i.toothNumber,
          surfaces: i.surfaces,
          kind: i.kind,
          odontogramProcedureId: i.matchedProcedureId ?? i.id,
        })),
      } as unknown as Json,
    });
    check(error, true);
  });

  const budgetItems = plan.createBudget ? budgetItemsOf(plan.items) : [];
  await step("budget", async () => {
    if (budgetItems.length === 0) return;
    const items: TreatmentPlanItemInput[] = budgetItems.map((i) => ({
      id: i.id,
      procedureId: i.catalogItemId || undefined,
      procedureName: i.procedureName,
      toothNumber: i.toothNumber,
      surfaces: i.surfaces,
      cost: i.cost,
      notes: i.notes || undefined,
      odontogramProcedureId: i.id,
    }));
    const totals = calculateTreatmentPlanTotals(items, plan.discount);
    const paymentForm =
      plan.installments > 1 ? `Parcelado em ${plan.installments}x no cartão` : "A combinar";
    const { error } = await db.from("clinical_records").insert({
      id: plan.ids.budget,
      patient_id: plan.patientId,
      record_type: "orcamento",
      record_date: new Date().toISOString(),
      title: `Planejamento Clínico [Aberto] — ${items.length} ${items.length === 1 ? "proc." : "procs."} — R$ ${formatBRLValue(totals.total)}`,
      content: formatBudgetRecordContent({
        items,
        discount: totals.discount,
        paymentForm,
        status: "Aberto",
        insuranceTable: plan.insuranceTable,
      }),
      metadata: {
        kind: "treatment_plan_budget",
        insuranceTable: plan.insuranceTable,
        paymentForm,
        status: "Aberto",
        subtotal: totals.subtotal,
        discount: totals.discount,
        total: totals.total,
        items,
      } as unknown as Json,
    });
    check(error, true);
  });

  await step("payment", async () => {
    if (!plan.paidCents || !plan.paymentMethod) return;
    const amount = formatCentsToBRL(plan.paidCents);
    const description =
      plan.items
        .filter((i) => i.kind === "completed")
        .map((i) => i.procedureName)
        .join(", ") || "Atendimento";
    const { error } = await db.rpc("clinical_record_patient_payment", {
      p_patient_id: plan.patientId,
      p_title: `Pagamento no atendimento — ${amount}`,
      p_content: `Valor: ${amount}\nForma de Pagamento: ${PAYMENT_METHOD_LABELS[plan.paymentMethod]}\nReferente a: ${description}`,
      p_description: description,
      p_amount_cents: plan.paidCents,
      p_payment_method: plan.paymentMethod,
      p_status: "paid",
      p_category: "Consulta / Procedimento",
      p_promote_stage: "tratamento",
      p_idempotency_key: plan.ids.payment,
    });
    check(error);
  });

  // Depois da evolução: a data dita pela Dra. vale mais que a automática de 6 meses.
  await step("patient", async () => {
    const treated = plan.items.some((i) => i.kind === "completed" || i.kind === "in_progress");
    const early = !plan.funnelStage || ["triagem", "anamnese"].includes(plan.funnelStage);
    const stage = treated ? "tratamento" : budgetItems.length > 0 && early ? "orcamento" : null;
    const patch = {
      ...(plan.returnDate
        ? {
            return_alert_date: plan.returnDate,
            return_alert_notes: `Retorno combinado no atendimento de ${formatIsoDateBr(plan.todayIso)}`,
          }
        : {}),
      ...(stage && plan.funnelStage !== "tratamento" ? { funnel_stage: stage } : {}),
    };
    if (Object.keys(patch).length === 0) return;
    const { error } = await db.from("patients").update(patch).eq("id", plan.patientId);
    check(error);
  });
}
