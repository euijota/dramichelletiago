import { describe, expect, it } from "vitest";
import {
  buildFinanceCsv,
  calculateCashChangeCents,
  computeDailyXRay,
  formatCentsToBRL,
  getEffectiveCashDate,
  mapChartPaymentMethod,
  parseBRLToCents,
  summarizeCashbox,
  type FinancialTransactionRow,
} from "./finance";

function makeTx(
  overrides: Partial<FinancialTransactionRow> & { id: string },
): FinancialTransactionRow {
  return {
    transaction_type: "income",
    category: "Consulta / Procedimento",
    description: "Avaliação odontológica",
    amount_cents: 20000,
    payment_method: "pix",
    status: "paid",
    occurred_on: "2026-12-09",
    paid_on: "2026-12-09",
    paid_at: "2026-12-09T14:00:00Z",
    cash_received_cents: null,
    patient_id: null,
    appointment_id: null,
    clinical_record_id: null,
    notes: null,
    created_at: "2026-12-09T14:00:00Z",
    updated_at: "2026-12-09T14:00:00Z",
    ...overrides,
  };
}

describe("finance pure utilities", () => {
  describe("parseBRLToCents", () => {
    it("parses Brazilian, dot-decimal, and integer currency values into cents", () => {
      expect(parseBRLToCents("R$ 1.250,50")).toBe(125050);
      expect(parseBRLToCents("1250,50")).toBe(125050);
      expect(parseBRLToCents("1250.50")).toBe(125050);
      expect(parseBRLToCents("250")).toBe(25000);
      expect(parseBRLToCents("1.500")).toBe(150000);
      expect(parseBRLToCents(99.9)).toBe(9990);
    });

    it("rejects zero, negative, empty, or malformed values", () => {
      expect(parseBRLToCents("")).toBeNull();
      expect(parseBRLToCents("   ")).toBeNull();
      expect(parseBRLToCents("0")).toBeNull();
      expect(parseBRLToCents("0,00")).toBeNull();
      expect(parseBRLToCents("-150,00")).toBeNull();
      expect(parseBRLToCents(-10)).toBeNull();
      expect(parseBRLToCents("abc")).toBeNull();
      expect(parseBRLToCents(null)).toBeNull();
    });
  });

  describe("mapChartPaymentMethod", () => {
    it("maps chart and budget payment labels to structured payment methods", () => {
      expect(mapChartPaymentMethod("PIX")).toBe("pix");
      expect(mapChartPaymentMethod("PIX / À vista")).toBe("pix");
      expect(mapChartPaymentMethod("Parcelado")).toBe("credit");
      expect(mapChartPaymentMethod("Parcelado em 4x no cartão")).toBe("credit");
      expect(mapChartPaymentMethod("Dinheiro")).toBe("cash");
      expect(mapChartPaymentMethod("Cartão de Débito")).toBe("debit");
      expect(mapChartPaymentMethod("Cartão de Crédito")).toBe("credit");
      expect(mapChartPaymentMethod("Transferência")).toBe("transfer");
      expect(mapChartPaymentMethod("Convênio")).toBe("other");
      expect(mapChartPaymentMethod(null)).toBe("other");
    });
  });

  describe("formatCentsToBRL", () => {
    it("formats positive, zero, and negative values in BRL", () => {
      expect(formatCentsToBRL(125050).replace(/\u00a0/g, " ")).toBe("R$ 1.250,50");
      expect(formatCentsToBRL(0).replace(/\u00a0/g, " ")).toBe("R$ 0,00");
      expect(formatCentsToBRL(-12000).replace(/\u00a0/g, " ")).toBe("-R$ 120,00");
    });
  });

  describe("calculateCashChangeCents", () => {
    it("returns change when received >= amount and null otherwise", () => {
      expect(calculateCashChangeCents(18000, 18000)).toBe(0);
      expect(calculateCashChangeCents(18000, 20000)).toBe(2000);
      expect(calculateCashChangeCents(18000, 15000)).toBeNull();
      expect(calculateCashChangeCents(18000, null)).toBeNull();
    });
  });

  describe("summarizeCashbox & paid_on settlement", () => {
    it("counts a previously pending transaction settled today (paid_on = today) in today's cashbox", () => {
      const txs: FinancialTransactionRow[] = [
        // Lançamento antigo (01/12) que foi marcado como pago hoje (09/12)
        makeTx({
          id: "settled-today",
          amount_cents: 35000,
          payment_method: "pix",
          status: "paid",
          occurred_on: "2026-12-01",
          paid_on: "2026-12-09",
        }),
        // Lançamento feito e pago em 05/12 não entra no caixa de hoje (09/12)
        makeTx({
          id: "old-paid",
          amount_cents: 30000,
          payment_method: "pix",
          status: "paid",
          occurred_on: "2026-12-05",
          paid_on: "2026-12-05",
        }),
        // Dinheiro hoje
        makeTx({
          id: "cash-today",
          amount_cents: 15000,
          payment_method: "cash",
          occurred_on: "2026-12-09",
          paid_on: "2026-12-09",
        }),
        // Saída hoje
        makeTx({
          id: "expense-today",
          transaction_type: "expense",
          amount_cents: 10000,
          payment_method: "debit",
          occurred_on: "2026-12-09",
          paid_on: "2026-12-09",
        }),
        // Pendente a receber
        makeTx({
          id: "pending-income",
          amount_cents: 50000,
          payment_method: "pix",
          status: "pending",
          occurred_on: "2026-12-12",
          paid_on: null,
          paid_at: null,
        }),
        // Cancelado hoje (ignorado)
        makeTx({
          id: "cancelled-today",
          amount_cents: 99900,
          payment_method: "pix",
          status: "cancelled",
          occurred_on: "2026-12-09",
          paid_on: "2026-12-09",
        }),
      ];

      expect(getEffectiveCashDate(txs[0])).toBe("2026-12-09");

      const summary = summarizeCashbox(txs, "2026-12-09");
      expect(summary.todayIncomeCents).toBe(50000); // 350,00 (baixado hoje) + 150,00
      expect(summary.todayExpenseCents).toBe(10000);
      expect(summary.todayNetCents).toBe(40000);
      expect(summary.todayByMethod.pix).toBe(35000);
      expect(summary.todayByMethod.cash).toBe(15000);
      expect(summary.periodIncomeCents).toBe(80000);
      expect(summary.pendingReceivablesCents).toBe(50000);
    });
  });

  describe("computeDailyXRay", () => {
    it("computes today confirmed/pending appointments, received today (including settled), and money at risk", () => {
      const xray = computeDailyXRay({
        todayIso: "2026-12-09",
        todayAppointments: [
          {
            id: "a1",
            patient_name: "Ana",
            appointment_date: "2026-12-09",
            appointment_time: "09:00:00",
            service_name: "Limpeza",
            status: "confirmed",
          },
          {
            id: "a2",
            patient_name: "Bruno",
            appointment_date: "2026-12-09",
            appointment_time: "10:00:00",
            service_name: "Avaliação",
            status: "pending",
          },
          {
            id: "a3",
            patient_name: "Carla",
            appointment_date: "2026-12-09",
            appointment_time: "11:00:00",
            service_name: "Restauração",
            status: "cancelled",
          },
        ],
        transactions: [
          makeTx({
            id: "t1",
            amount_cents: 30000,
            occurred_on: "2026-12-01",
            paid_on: "2026-12-09",
          }),
          makeTx({
            id: "t2",
            amount_cents: 45000,
            status: "pending",
            occurred_on: "2026-12-10",
            paid_on: null,
          }),
        ],
        pendingBudgets: [
          { status: "pendente", amountCents: 120000 },
          { status: "aprovado", amountCents: 80000 },
        ],
      });

      expect(xray.receivedTodayCents).toBe(30000);
      expect(xray.confirmedTodayCount).toBe(1);
      expect(xray.pendingTodayAppointments).toHaveLength(1);
      expect(xray.pendingTodayAppointments[0].id).toBe("a2");
      expect(xray.openBudgetsCount).toBe(1);
      expect(xray.openBudgetsTotalCents).toBe(120000);
      expect(xray.pendingReceivablesCents).toBe(45000);
      expect(xray.moneyAtRiskCents).toBe(165000);
    });
  });

  describe("buildFinanceCsv", () => {
    it("includes UTF-8 BOM, paid_on cash date, and neutralizes spreadsheet formula injection", () => {
      const csv = buildFinanceCsv([
        makeTx({
          id: "csv-1",
          occurred_on: "2026-12-01",
          paid_on: "2026-12-09",
          description: "=SUM(A1:A10)",
          notes: "+cmd|' /C calc'!A0",
          amount_cents: 15025,
          patients: { id: "p1", name: "Maria", phone: null, record_number: 10 },
        }),
      ]);

      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain('"09/12/2026";"01/12/2026";"Entrada";"Pago"');
      expect(csv).toContain('"\'=SUM(A1:A10)"');
      expect(csv).toContain("\"'+cmd|' /C calc'!A0\"");
      expect(csv).toContain('"150,25"');
    });
  });
});
