export type TransactionType = "income" | "expense";

export type PaymentMethod = "pix" | "cash" | "debit" | "credit" | "transfer" | "other";

export type TransactionStatus = "paid" | "pending" | "cancelled";

export interface FinancialTransactionPatient {
  id: string;
  name: string;
  phone: string | null;
  record_number: number;
}

export interface FinancialTransactionRow {
  id: string;
  transaction_type: TransactionType;
  category: string;
  description: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  status: TransactionStatus;
  occurred_on: string;
  paid_on: string | null;
  paid_at: string | null;
  cash_received_cents: number | null;
  patient_id: string | null;
  appointment_id: string | null;
  clinical_record_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  patients?: FinancialTransactionPatient | null;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix (Maquininha)",
  cash: "Dinheiro (Gaveta)",
  debit: "Cartão de Débito",
  credit: "Cartão de Crédito",
  transfer: "Transferência / TED",
  other: "Outro",
};

export const INCOME_CATEGORIES = [
  "Consulta / Procedimento",
  "Orçamento Aprovado",
  "Ortodontia / Manutenção",
  "Clareamento / Estética",
  "Convênio / Reembolso",
  "Outras Receitas",
] as const;

export const EXPENSE_CATEGORIES = [
  "Materiais / Dental",
  "Laboratório / Prótese",
  "Aluguel / Condomínio",
  "Energia / Internet / Água",
  "Folha / Impostos",
  "Manutenção / Equipamentos",
  "Outras Despesas",
] as const;

export function getTodayBelemIso(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Belem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Converte textos de meio de pagamento usados no prontuário/orçamento para o enum do caixa.
 */
export function mapChartPaymentMethod(raw: string | null | undefined): PaymentMethod {
  const normalized = (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!normalized) return "other";
  if (normalized.includes("pix")) return "pix";
  if (normalized.includes("dinheiro")) return "cash";
  if (normalized.includes("debito")) return "debit";
  // O consultório só parcela no cartão: "Parcelado", sozinho, é crédito.
  if (/credito|cartao|parcelad/.test(normalized)) return "credit";
  if (normalized.includes("transfer") || normalized.includes("ted") || normalized.includes("doc")) {
    return "transfer";
  }
  return "other";
}

/**
 * Data real em que o lançamento entra no caixa:
 * quando pago, prioriza `paid_on` (data efetiva da baixa); caso contrário usa `occurred_on`.
 */
export function getEffectiveCashDate(
  tx: Pick<FinancialTransactionRow, "status" | "paid_on" | "occurred_on">,
): string {
  if (tx.status === "paid" && tx.paid_on) {
    return tx.paid_on;
  }
  return tx.occurred_on;
}

/**
 * Converte strings monetárias ("R$ 1.250,50", "1250,50", "1250.50", "250") para centavos inteiros.
 * Retorna null se negativo, zero, vazio ou inválido.
 */
export function parseBRLToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0) return null;
    return Math.round(input * 100);
  }

  const raw = input.trim();
  if (!raw || raw.startsWith("-")) return null;

  const cleaned = raw
    .replace(/r\$/gi, "")
    .replace(/\s+/g, "")
    .replace(/[^\d.,]/g, "");

  if (!cleaned) return null;

  let normalized: string;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot !== -1) {
    const afterDot = cleaned.slice(lastDot + 1);
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount === 1 && afterDot.length <= 2) {
      normalized = cleaned;
    } else if (afterDot.length === 3) {
      normalized = cleaned.replace(/\./g, "");
    } else {
      return null;
    }
  } else {
    normalized = cleaned;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  return Math.round(parsed * 100);
}

export function formatCentsToBRL(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const sign = safe < 0 ? "-" : "";
  const formatted = (Math.abs(safe) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  return `${sign}${formatted}`;
}

export function calculateCashChangeCents(
  amountCents: number,
  receivedCents: number | null | undefined,
): number | null {
  if (!Number.isFinite(amountCents) || amountCents <= 0) return null;
  if (receivedCents === null || receivedCents === undefined || !Number.isFinite(receivedCents)) {
    return null;
  }
  if (receivedCents < amountCents) return null;
  return receivedCents - amountCents;
}

export interface CashboxSummary {
  todayIncomeCents: number;
  todayExpenseCents: number;
  todayNetCents: number;
  todayByMethod: Record<PaymentMethod, number>;
  periodIncomeCents: number;
  periodExpenseCents: number;
  periodNetCents: number;
  pendingReceivablesCents: number;
  pendingPayablesCents: number;
}

export function summarizeCashbox(
  transactions: FinancialTransactionRow[],
  targetDateIso: string,
): CashboxSummary {
  const todayByMethod: Record<PaymentMethod, number> = {
    pix: 0,
    cash: 0,
    debit: 0,
    credit: 0,
    transfer: 0,
    other: 0,
  };

  let todayIncomeCents = 0;
  let todayExpenseCents = 0;
  let periodIncomeCents = 0;
  let periodExpenseCents = 0;
  let pendingReceivablesCents = 0;
  let pendingPayablesCents = 0;

  for (const tx of transactions) {
    if (tx.status === "cancelled") continue;

    if (tx.status === "pending") {
      if (tx.transaction_type === "income") {
        pendingReceivablesCents += tx.amount_cents;
      } else {
        pendingPayablesCents += tx.amount_cents;
      }
      continue;
    }

    const cashDate = getEffectiveCashDate(tx);

    if (tx.transaction_type === "income") {
      periodIncomeCents += tx.amount_cents;
      if (cashDate === targetDateIso) {
        todayIncomeCents += tx.amount_cents;
        todayByMethod[tx.payment_method] =
          (todayByMethod[tx.payment_method] || 0) + tx.amount_cents;
      }
    } else {
      periodExpenseCents += tx.amount_cents;
      if (cashDate === targetDateIso) {
        todayExpenseCents += tx.amount_cents;
      }
    }
  }

  return {
    todayIncomeCents,
    todayExpenseCents,
    todayNetCents: todayIncomeCents - todayExpenseCents,
    todayByMethod,
    periodIncomeCents,
    periodExpenseCents,
    periodNetCents: periodIncomeCents - periodExpenseCents,
    pendingReceivablesCents,
    pendingPayablesCents,
  };
}

export interface DailyXRayAppointmentInput {
  id: string;
  patient_id?: string | null;
  patient_name: string;
  patient_phone?: string | null;
  appointment_date: string;
  appointment_time: string;
  service_name: string;
  status: string;
}

export interface DailyXRayBudgetInput {
  amountCents: number | null;
  status: "pendente" | "aprovado" | "recusado";
}

export interface DailyXRayResult {
  receivedTodayCents: number;
  confirmedTodayCount: number;
  pendingTodayAppointments: DailyXRayAppointmentInput[];
  openBudgetsCount: number;
  openBudgetsTotalCents: number;
  pendingReceivablesCents: number;
  moneyAtRiskCents: number;
}

export function computeDailyXRay(params: {
  todayIso: string;
  todayAppointments: DailyXRayAppointmentInput[];
  transactions: FinancialTransactionRow[];
  pendingBudgets: DailyXRayBudgetInput[];
}): DailyXRayResult {
  const cashbox = summarizeCashbox(params.transactions, params.todayIso);

  let confirmedTodayCount = 0;
  const pendingTodayAppointments: DailyXRayAppointmentInput[] = [];

  for (const appt of params.todayAppointments) {
    if (appt.appointment_date !== params.todayIso || appt.status === "cancelled") continue;
    if (appt.status === "confirmed" || appt.status === "completed") {
      confirmedTodayCount += 1;
    } else if (appt.status === "pending") {
      pendingTodayAppointments.push(appt);
    }
  }

  let openBudgetsCount = 0;
  let openBudgetsTotalCents = 0;
  for (const budget of params.pendingBudgets) {
    if (budget.status !== "pendente") continue;
    openBudgetsCount += 1;
    if (budget.amountCents && budget.amountCents > 0) {
      openBudgetsTotalCents += budget.amountCents;
    }
  }

  return {
    receivedTodayCents: cashbox.todayIncomeCents,
    confirmedTodayCount,
    pendingTodayAppointments,
    openBudgetsCount,
    openBudgetsTotalCents,
    pendingReceivablesCents: cashbox.pendingReceivablesCents,
    moneyAtRiskCents: openBudgetsTotalCents + cashbox.pendingReceivablesCents,
  };
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const trimmedStart = raw.replace(/^\s+/, "");
  const safe = trimmedStart.length > 0 && /^[=+\-@\t\r]/.test(trimmedStart) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatIsoDateBR(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function buildFinanceCsv(transactions: FinancialTransactionRow[]): string {
  const headers = [
    "Data do Caixa (Pago em)",
    "Data de Referência",
    "Tipo",
    "Status",
    "Categoria",
    "Descrição",
    "Meio de Pagamento",
    "Valor (R$)",
    "Paciente",
    "Observações",
  ];

  const statusLabels: Record<TransactionStatus, string> = {
    paid: "Pago",
    pending: "Pendente",
    cancelled: "Cancelado",
  };

  const rows = transactions.map((tx) => {
    const amountFormatted = (tx.amount_cents / 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const cashDate = tx.status === "paid" ? formatIsoDateBR(getEffectiveCashDate(tx)) : "";
    return [
      sanitizeCsvCell(cashDate),
      sanitizeCsvCell(formatIsoDateBR(tx.occurred_on)),
      sanitizeCsvCell(tx.transaction_type === "income" ? "Entrada" : "Saída"),
      sanitizeCsvCell(statusLabels[tx.status] ?? tx.status),
      sanitizeCsvCell(tx.category),
      sanitizeCsvCell(tx.description),
      sanitizeCsvCell(PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method),
      sanitizeCsvCell(amountFormatted),
      sanitizeCsvCell(tx.patients?.name ?? ""),
      sanitizeCsvCell(tx.notes ?? ""),
    ].join(";");
  });

  return `\uFEFF${[headers.map(sanitizeCsvCell).join(";"), ...rows].join("\r\n")}`;
}

export function downloadFinanceCsv(
  transactions: FinancialTransactionRow[],
  filename = `financeiro-dra-michelle-${getTodayBelemIso()}.csv`,
): void {
  const csv = buildFinanceCsv(transactions);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
