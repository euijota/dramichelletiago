import { beforeEach, describe, expect, it, vi } from "vitest";
const { from, query } = vi.hoisted(() => {
  const query = Object.fromEntries(
    ["select", "eq", "neq", "not", "lte", "order", "or", "range"].map((name) => [name, vi.fn()]),
  );
  return { from: vi.fn(), query };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
import {
  loadTodayAppointments,
  loadTodayBudgets,
  loadTodayFinance,
  loadTodayReturns,
} from "./today-overview-data";

beforeEach(() => {
  vi.clearAllMocks();
  from.mockReturnValue(query);
  for (const method of Object.values(query)) method.mockReturnValue(query);
  query.range.mockResolvedValue({ data: [], error: null });
});

describe("consultas da visão do dia", () => {
  it("busca somente as consultas do dia e pagina sem perder registros", async () => {
    query.range.mockResolvedValueOnce({ data: [{ id: "a" }], error: null });
    expect(await loadTodayAppointments("2026-12-22")).toEqual([{ id: "a" }]);
    expect(query.eq).toHaveBeenCalledWith("appointment_date", "2026-12-22");
    expect(query.neq).toHaveBeenCalledWith("status", "cancelled");
    expect(query.range).toHaveBeenNthCalledWith(2, 1, 1000);
    expect(query.order).toHaveBeenLastCalledWith("id");
  });

  it("limita a janela de retornos e não carrega o prontuário completo", async () => {
    await loadTodayReturns("2026-12-22");
    expect(query.lte).toHaveBeenCalledWith("return_alert_date", "2027-01-21");
    expect(query.select).toHaveBeenCalledWith(
      "id, name, phone, birth_date, notes, return_alert_date, return_alert_notes",
    );
  });

  it("separa recebimentos mensais das pendências, incluindo baixa de mês anterior", async () => {
    await loadTodayFinance("2026-12-22");
    expect(from).toHaveBeenCalledWith("financial_transactions");
    expect(query.eq).toHaveBeenCalledWith("transaction_type", "income");
    expect(query.or).toHaveBeenCalledWith(
      "status.eq.pending,and(status.eq.paid,paid_on.gte.2026-12-01,paid_on.lte.2026-12-22),and(status.eq.paid,paid_on.is.null,occurred_on.gte.2026-12-01,occurred_on.lte.2026-12-22)",
    );
  });

  it("consulta somente orçamentos e propaga falhas em vez de mostrar zero", async () => {
    const error = new Error("indisponível");
    query.range.mockResolvedValue({ data: null, error });
    await expect(loadTodayBudgets()).rejects.toBe(error);
    expect(query.eq).toHaveBeenCalledWith("record_type", "orcamento");
  });
});
