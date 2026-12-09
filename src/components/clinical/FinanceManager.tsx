import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Banknote,
  Calculator,
  Check,
  CreditCard,
  DollarSign,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Smartphone,
  User,
  Wallet,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  calculateCashChangeCents,
  downloadFinanceCsv,
  formatCentsToBRL,
  getEffectiveCashDate,
  getTodayBelemIso,
  parseBRLToCents,
  summarizeCashbox,
  type FinancialTransactionRow,
  type PaymentMethod,
  type TransactionStatus,
  type TransactionType,
} from "@/lib/finance";
import { parseOrcamentoInfo } from "@/lib/crc";
import { cn } from "@/lib/utils";

export interface LegacyClinicalFinanceRecord {
  id: string;
  patient_id: string;
  record_type: string;
  record_date: string;
  title: string | null;
  content: string;
  patients?: { id: string; name: string; phone: string | null; record_number: number } | null;
}

interface FinancePatientOption {
  id: string;
  name: string;
  phone: string | null;
  record_number: number;
}

export interface FinanceManagerProps {
  legacyRecords: LegacyClinicalFinanceRecord[];
  onOpenPatientChart: (patientId: string) => void;
  onOpenLegacyExport: () => void;
}

type PeriodFilter = "today" | "7d" | "month" | "all";

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatIsoDateBR(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function FinanceManager({
  legacyRecords,
  onOpenPatientChart,
  onOpenLegacyExport,
}: FinanceManagerProps) {
  const queryClient = useQueryClient();
  const todayIso = useMemo(() => getTodayBelemIso(), []);

  const [period, setPeriod] = useState<PeriodFilter>("month");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | TransactionStatus>("all");
  const [search, setSearch] = useState("");
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Modal Novo Lançamento
  const [modalOpen, setModalOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>("income");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState<string>(INCOME_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso);
  const [status, setStatus] = useState<TransactionStatus>("paid");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [notes, setNotes] = useState("");
  const [patientQuery, setPatientQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<FinancePatientOption | null>(null);
  const txIdempotencyKeyRef = useRef<string>(crypto.randomUUID());

  function resetTxIdempotencyKey() {
    txIdempotencyKeyRef.current = crypto.randomUUID();
  }

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["financial_transactions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_transactions")
        .select(
          "id, transaction_type, category, description, amount_cents, payment_method, status, occurred_on, paid_on, paid_at, cash_received_cents, patient_id, appointment_id, clinical_record_id, notes, created_at, updated_at, patients(id, name, phone, record_number)",
        )
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      return (data || []) as FinancialTransactionRow[];
    },
  });

  const { data: rawOpenBudgets = [] } = useQuery({
    queryKey: ["finance_open_budgets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clinical_records")
        .select("id, title, content")
        .eq("record_type", "orcamento")
        .order("record_date", { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data || []) as Array<{ id: string; title: string | null; content: string }>;
    },
  });

  const { data: patientOptions = [] } = useQuery({
    queryKey: ["finance_patient_search", patientQuery],
    enabled: modalOpen && patientQuery.trim().length >= 2 && !selectedPatient,
    queryFn: async () => {
      const term = patientQuery.trim();
      const { data, error } = await supabase
        .from("patients")
        .select("id, name, phone, record_number")
        .or(`name.ilike.%${term}%,phone.ilike.%${term}%`)
        .order("name")
        .limit(6);
      if (error) return [];
      return (data || []) as FinancePatientOption[];
    },
  });

  const openBudgetsSummary = useMemo(() => {
    let count = 0;
    let totalCents = 0;
    for (const row of rawOpenBudgets) {
      const info = parseOrcamentoInfo(row.title, row.content);
      if (info.status === "pendente") {
        count += 1;
        const cents = parseBRLToCents(info.amount);
        if (cents) totalCents += cents;
      }
    }
    return { count, totalCents };
  }, [rawOpenBudgets]);

  const periodFilteredForSummary = useMemo(() => {
    const start7d = shiftIsoDate(todayIso, -6);
    const monthPrefix = todayIso.slice(0, 7);
    return transactions.filter((tx) => {
      const effectiveDate = getEffectiveCashDate(tx);
      if (period === "today") return effectiveDate === todayIso;
      if (period === "7d") return effectiveDate >= start7d && effectiveDate <= todayIso;
      if (period === "month") return effectiveDate.startsWith(monthPrefix);
      return true;
    });
  }, [transactions, period, todayIso]);

  const globalCashbox = useMemo(
    () => summarizeCashbox(transactions, todayIso),
    [transactions, todayIso],
  );
  const periodCashbox = useMemo(
    () => summarizeCashbox(periodFilteredForSummary, todayIso),
    [periodFilteredForSummary, todayIso],
  );

  const visibleTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return periodFilteredForSummary.filter((tx) => {
      if (typeFilter !== "all" && tx.transaction_type !== typeFilter) return false;
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (term) {
        const hay = [tx.description, tx.category, tx.patients?.name, tx.notes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [periodFilteredForSummary, typeFilter, statusFilter, search]);

  // Evita exibir na seção legada os registros de clinical_records que já possuem transação unificada
  const unlinkedLegacyRecords = useMemo(() => {
    const linkedIds = new Set(
      transactions.map((t) => t.clinical_record_id).filter((id): id is string => Boolean(id)),
    );
    return legacyRecords.filter((rec) => !linkedIds.has(rec.id));
  }, [legacyRecords, transactions]);

  const parsedAmountCents = useMemo(() => parseBRLToCents(amountInput), [amountInput]);
  const parsedCashReceivedCents = useMemo(
    () => parseBRLToCents(cashReceivedInput),
    [cashReceivedInput],
  );
  const cashChangeCents = useMemo(() => {
    if (txType !== "income" || paymentMethod !== "cash" || status !== "paid") return null;
    if (!parsedAmountCents || !parsedCashReceivedCents) return null;
    return calculateCashChangeCents(parsedAmountCents, parsedCashReceivedCents);
  }, [txType, paymentMethod, status, parsedAmountCents, parsedCashReceivedCents]);

  const createTransactionMutation = useMutation({
    mutationFn: async () => {
      if (!parsedAmountCents || parsedAmountCents <= 0) {
        throw new Error("Informe um valor válido maior que zero.");
      }
      if (!description.trim()) {
        throw new Error("Informe a descrição do lançamento.");
      }

      const cashReceived =
        txType === "income" &&
        paymentMethod === "cash" &&
        status === "paid" &&
        parsedCashReceivedCents !== null
          ? parsedCashReceivedCents
          : null;

      if (cashReceived !== null && cashReceived < parsedAmountCents) {
        throw new Error("O valor recebido em dinheiro não pode ser menor que o valor cobrado.");
      }

      const effectiveDate = occurredOn || todayIso;
      const isPaid = status === "paid";

      const { error } = await supabase.from("financial_transactions").insert({
        transaction_type: txType,
        category: category.trim() || "Consulta / Procedimento",
        description: description.trim(),
        amount_cents: parsedAmountCents,
        payment_method: paymentMethod,
        status,
        occurred_on: effectiveDate,
        paid_on: isPaid ? effectiveDate : null,
        paid_at: isPaid ? new Date().toISOString() : null,
        cash_received_cents: cashReceived,
        patient_id: selectedPatient?.id ?? null,
        idempotency_key: txIdempotencyKeyRef.current,
        notes: notes.trim() || null,
      });
      if (error) {
        if (error.code === "23505") {
          return { idempotent: true };
        }
        throw error;
      }
      return { idempotent: false };
    },
    onSuccess: (res) => {
      toast.success(
        res?.idempotent
          ? "Lançamento já estava registrado (duplicidade evitada)."
          : "Lançamento financeiro registrado.",
      );
      setModalOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["financial_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["xray_financial_transactions"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Não foi possível salvar o lançamento.");
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: async (id: string) => {
      const cashDay = getTodayBelemIso();
      const { error } = await supabase
        .from("financial_transactions")
        .update({
          status: "paid",
          paid_on: cashDay,
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Lançamento baixado no Caixa de Hoje.");
      queryClient.invalidateQueries({ queryKey: ["financial_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["xray_financial_transactions"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao baixar lançamento.");
    },
  });

  const cancelTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("financial_transactions")
        .update({
          status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Lançamento cancelado.");
      setConfirmCancelId(null);
      queryClient.invalidateQueries({ queryKey: ["financial_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["xray_financial_transactions"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao cancelar lançamento.");
    },
  });

  function resetForm() {
    resetTxIdempotencyKey();
    setTxType("income");
    setAmountInput("");
    setCategory(INCOME_CATEGORIES[0]);
    setDescription("");
    setOccurredOn(todayIso);
    setStatus("paid");
    setPaymentMethod("pix");
    setCashReceivedInput("");
    setNotes("");
    setPatientQuery("");
    setSelectedPatient(null);
  }

  function handleTypeChange(nextType: TransactionType) {
    resetTxIdempotencyKey();
    setTxType(nextType);
    setCategory(nextType === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  }

  const periodLabel =
    period === "today"
      ? "Hoje"
      : period === "7d"
        ? "Últimos 7 dias"
        : period === "month"
          ? "Mês atual"
          : "Todo o histórico";

  const statusBadge: Record<TransactionStatus, { label: string; cls: string }> = {
    paid: {
      label: "Pago",
      cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    },
    pending: {
      label: "Pendente",
      cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25",
    },
    cancelled: {
      label: "Cancelado",
      cls: "bg-muted text-muted-foreground border-border",
    },
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card border border-border rounded-3xl p-6 shadow-petal">
        <div>
          <h1 className="font-display text-2xl font-normal text-foreground flex items-center gap-2.5">
            <DollarSign className="h-5 w-5 text-primary" />
            <span>Gestão Financeira e Caixa do Dia</span>
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Controle de entradas, despesas, fechamento diário por forma de pagamento (maquininha /
            dinheiro) e recebíveis em aberto.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="min-h-11 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-deep text-primary-foreground text-xs font-semibold flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Lançamento</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (visibleTransactions.length === 0) {
                toast.info("Nenhum lançamento no filtro atual para exportar.");
                return;
              }
              downloadFinanceCsv(visibleTransactions);
              toast.success("CSV financeiro exportado.");
            }}
            className="min-h-11 px-4 py-2.5 rounded-full border border-border bg-background hover:bg-accent/60 text-xs font-semibold text-foreground flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenLegacyExport}
            className="min-h-11 px-4 py-2.5 rounded-full border border-border bg-background hover:bg-accent/60 text-xs font-semibold text-foreground flex items-center gap-2 cursor-pointer"
          >
            <Download className="h-4 w-4 text-muted-foreground" />
            <span>Relatório Clínico</span>
          </button>
        </div>
      </div>

      {/* 4 KPIs reais em R$ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
          <span className="text-xs font-semibold text-muted-foreground">
            Caixa de Hoje (Entradas)
          </span>
          <div className="font-display text-3xl sm:text-4xl font-light text-emerald-700 dark:text-emerald-400 mt-2">
            {formatCentsToBRL(globalCashbox.todayIncomeCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Saídas hoje: {formatCentsToBRL(globalCashbox.todayExpenseCents)} · Líquido:{" "}
            {formatCentsToBRL(globalCashbox.todayNetCents)}
          </p>
        </div>

        <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
          <span className="text-xs font-semibold text-muted-foreground">Saldo — {periodLabel}</span>
          <div
            className={cn(
              "font-display text-3xl sm:text-4xl font-light mt-2",
              periodCashbox.periodNetCents >= 0
                ? "text-foreground"
                : "text-rose-600 dark:text-rose-400",
            )}
          >
            {formatCentsToBRL(periodCashbox.periodNetCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            +{formatCentsToBRL(periodCashbox.periodIncomeCents)} / −
            {formatCentsToBRL(periodCashbox.periodExpenseCents)}
          </p>
        </div>

        <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
          <span className="text-xs font-semibold text-muted-foreground">A Receber (Pendentes)</span>
          <div className="font-display text-3xl sm:text-4xl font-light text-amber-700 dark:text-amber-400 mt-2">
            {formatCentsToBRL(globalCashbox.pendingReceivablesCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Contas a pagar pendentes: {formatCentsToBRL(globalCashbox.pendingPayablesCents)}
          </p>
        </div>

        <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
          <span className="text-xs font-semibold text-muted-foreground">
            Orçamentos em Aberto (CRC)
          </span>
          <div className="font-display text-3xl sm:text-4xl font-light text-primary mt-2">
            {formatCentsToBRL(openBudgetsSummary.totalCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            {openBudgetsSummary.count}{" "}
            {openBudgetsSummary.count === 1 ? "orçamento pendente" : "orçamentos pendentes"}
          </p>
        </div>
      </div>

      {/* Fechamento do Caixa de Hoje por Meio de Pagamento */}
      <div className="rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-petal space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            <span>Fechamento do Caixa de Hoje ({formatIsoDateBR(todayIso)})</span>
          </h2>
          <span className="text-xs text-muted-foreground">
            Conciliação rápida entre maquininha, Pix e gaveta
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Pix (Maquininha)</span>
              <Smartphone className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="font-display text-2xl font-normal text-foreground mt-1.5">
              {formatCentsToBRL(globalCashbox.todayByMethod.pix)}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Dinheiro (Gaveta)</span>
              <Banknote className="h-4 w-4 text-amber-600" />
            </div>
            <div className="font-display text-2xl font-normal text-foreground mt-1.5">
              {formatCentsToBRL(globalCashbox.todayByMethod.cash)}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Débito</span>
              <CreditCard className="h-4 w-4 text-primary" />
            </div>
            <div className="font-display text-2xl font-normal text-foreground mt-1.5">
              {formatCentsToBRL(globalCashbox.todayByMethod.debit)}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-background/70 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Crédito</span>
              <CreditCard className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="font-display text-2xl font-normal text-foreground mt-1.5">
              {formatCentsToBRL(globalCashbox.todayByMethod.credit)}
            </div>
          </div>
        </div>

        {(globalCashbox.todayByMethod.transfer > 0 || globalCashbox.todayByMethod.other > 0) && (
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-1">
            {globalCashbox.todayByMethod.transfer > 0 && (
              <span>
                Transferência / TED:{" "}
                <strong className="text-foreground">
                  {formatCentsToBRL(globalCashbox.todayByMethod.transfer)}
                </strong>
              </span>
            )}
            {globalCashbox.todayByMethod.other > 0 && (
              <span>
                Outro:{" "}
                <strong className="text-foreground">
                  {formatCentsToBRL(globalCashbox.todayByMethod.other)}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filtros + Lista de Lançamentos */}
      <div className="rounded-3xl border border-border bg-card shadow-petal overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-border bg-muted/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "today", label: "Hoje" },
                { id: "7d", label: "7 dias" },
                { id: "month", label: "Mês atual" },
                { id: "all", label: "Tudo" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={cn(
                  "min-h-10 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer",
                  period === opt.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-background border border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar descrição, categoria ou paciente..."
                className="w-full min-h-10 pl-8 pr-8 py-1.5 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | TransactionType)}
              className="min-h-10 px-3 py-1.5 rounded-xl border border-border bg-background text-xs text-foreground cursor-pointer"
              aria-label="Filtrar por tipo"
            >
              <option value="all">Entradas e Saídas</option>
              <option value="income">Somente Entradas</option>
              <option value="expense">Somente Despesas</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | TransactionStatus)}
              className="min-h-10 px-3 py-1.5 rounded-xl border border-border bg-background text-xs text-foreground cursor-pointer"
              aria-label="Filtrar por situação"
            >
              <option value="all">Todas as situações</option>
              <option value="paid">Pagos</option>
              <option value="pending">Pendentes</option>
              <option value="cancelled">Cancelados</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-border">
          {isLoading ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Carregando lançamentos financeiros...
            </div>
          ) : visibleTransactions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                Nenhum lançamento encontrado para os filtros selecionados.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setModalOpen(true);
                }}
                className="min-h-10 px-4 py-2 rounded-full bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 cursor-pointer"
              >
                Registrar primeiro lançamento
              </button>
            </div>
          ) : (
            visibleTransactions.map((tx) => {
              const badge = statusBadge[tx.status];
              const isIncome = tx.transaction_type === "income";
              const cashDate = getEffectiveCashDate(tx);
              const settledLater =
                tx.status === "paid" && tx.paid_on !== null && tx.paid_on !== tx.occurred_on;
              const change =
                isIncome && tx.payment_method === "cash" && tx.cash_received_cents !== null
                  ? calculateCashChangeCents(tx.amount_cents, tx.cash_received_cents)
                  : null;

              return (
                <div
                  key={tx.id}
                  className={cn(
                    "p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs",
                    tx.status === "cancelled" && "opacity-60",
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border",
                          isIncome
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
                        )}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {isIncome ? "Entrada" : "Saída"}
                      </span>

                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                          badge.cls,
                        )}
                      >
                        {badge.label}
                      </span>

                      <span className="font-bold text-foreground text-sm">{tx.description}</span>
                    </div>

                    <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
                      <span className="font-mono">
                        {settledLater
                          ? `Pago em ${formatIsoDateBR(cashDate)} (ref. ${formatIsoDateBR(tx.occurred_on)})`
                          : formatIsoDateBR(cashDate)}
                      </span>
                      <span>· {tx.category}</span>
                      <span>· {PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}</span>
                      {tx.patients && (
                        <span className="inline-flex items-center gap-1 text-foreground font-medium">
                          · <User className="h-3 w-3 text-primary" />
                          {tx.patients.name} (#{tx.patients.record_number})
                        </span>
                      )}
                      {change !== null && change > 0 && (
                        <span className="text-amber-700 dark:text-amber-300 font-medium">
                          · Troco: {formatCentsToBRL(change)}
                        </span>
                      )}
                    </div>

                    {tx.notes && <p className="text-muted-foreground/90 pt-0.5">{tx.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <span
                      className={cn(
                        "font-display text-lg font-medium mr-2",
                        tx.status === "cancelled"
                          ? "line-through text-muted-foreground"
                          : isIncome
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                      )}
                    >
                      {isIncome ? "+" : "−"} {formatCentsToBRL(tx.amount_cents)}
                    </span>

                    {tx.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => markPaidMutation.mutate(tx.id)}
                        disabled={markPaidMutation.isPending}
                        className="min-h-10 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Marcar como Pago</span>
                      </button>
                    )}

                    {tx.patient_id && (
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart(tx.patient_id!)}
                        className="min-h-10 px-3.5 py-1.5 rounded-full border border-primary/25 bg-primary/8 hover:bg-primary/15 font-semibold text-primary cursor-pointer"
                      >
                        Abrir Prontuário
                      </button>
                    )}

                    {tx.status !== "cancelled" &&
                      (confirmCancelId === tx.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => cancelTransactionMutation.mutate(tx.id)}
                            disabled={cancelTransactionMutation.isPending}
                            className="min-h-10 px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="min-h-10 px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            Voltar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(tx.id)}
                          className="min-h-10 px-3 py-1.5 rounded-full border border-border hover:border-rose-500/40 hover:text-rose-600 text-muted-foreground font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Cancelar lançamento"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Cancelar</span>
                        </button>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Registros legados anteriores à unificação */}
      <div className="rounded-3xl border border-border bg-card shadow-petal divide-y divide-border overflow-hidden">
        <div className="p-4 px-6 bg-muted/30 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span>Registros no Prontuário (Orçamentos e Histórico Anterior)</span>
          <span>{unlinkedLegacyRecords.length} registros</span>
        </div>
        {unlinkedLegacyRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Nenhum registro pendente de vínculo ou legado anterior encontrado.
          </div>
        ) : (
          unlinkedLegacyRecords.slice(0, 20).map((rec) => (
            <div
              key={rec.id}
              className="p-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase",
                      rec.record_type === "pagamento"
                        ? "bg-emerald-500/15 text-emerald-700"
                        : "bg-primary/12 text-primary",
                    )}
                  >
                    {rec.record_type === "pagamento" ? "Recebimento" : "Orçamento"}
                  </span>
                  <span className="font-bold text-foreground">
                    {rec.patients?.name || "Paciente"} — {rec.title}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 whitespace-pre-line">{rec.content}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-muted-foreground">
                  {new Date(rec.record_date).toLocaleDateString("pt-BR")}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenPatientChart(rec.patient_id)}
                  className="min-h-10 px-4 py-2 rounded-full border border-primary/25 bg-primary/8 hover:bg-primary/15 font-semibold text-primary cursor-pointer"
                >
                  Abrir Prontuário
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Novo Lançamento */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open && !createTransactionMutation.isPending) {
            setModalOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-primary" />
              <span>Novo Lançamento Financeiro</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Registre entradas de consultas/procedimentos ou despesas do consultório.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTransactionMutation.mutate();
            }}
            className="space-y-4 text-xs"
          >
            {/* Alternador Entrada / Saída */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-muted/60 border border-border">
              <button
                type="button"
                onClick={() => handleTypeChange("income")}
                className={cn(
                  "min-h-10 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  txType === "income"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>Entrada (Receita)</span>
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange("expense")}
                className={cn(
                  "min-h-10 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                  txType === "expense"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ArrowUpRight className="h-4 w-4" />
                <span>Saída (Despesa)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="fin-amount" className="font-semibold text-foreground block">
                  Valor (R$) *
                </label>
                <input
                  id="fin-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    resetTxIdempotencyKey();
                    setAmountInput(e.target.value);
                  }}
                  placeholder="Ex.: 250,00"
                  required
                  className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="fin-date" className="font-semibold text-foreground block">
                  Data *
                </label>
                <input
                  id="fin-date"
                  type="date"
                  value={occurredOn}
                  onChange={(e) => {
                    resetTxIdempotencyKey();
                    setOccurredOn(e.target.value);
                  }}
                  required
                  className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="fin-category" className="font-semibold text-foreground block">
                  Categoria
                </label>
                <select
                  id="fin-category"
                  value={category}
                  onChange={(e) => {
                    resetTxIdempotencyKey();
                    setCategory(e.target.value);
                  }}
                  className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  {(txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="fin-status" className="font-semibold text-foreground block">
                  Situação
                </label>
                <select
                  id="fin-status"
                  value={status}
                  onChange={(e) => {
                    resetTxIdempotencyKey();
                    setStatus(e.target.value as TransactionStatus);
                  }}
                  className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="paid">Pago / Recebido</option>
                  <option value="pending">Pendente (A receber / pagar)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="fin-description" className="font-semibold text-foreground block">
                Descrição *
              </label>
              <input
                id="fin-description"
                type="text"
                value={description}
                onChange={(e) => {
                  resetTxIdempotencyKey();
                  setDescription(e.target.value);
                }}
                placeholder="Ex.: Avaliação + Profilaxia, Aluguel consultório..."
                required
                className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="fin-method" className="font-semibold text-foreground block">
                Forma de Pagamento
              </label>
              <select
                id="fin-method"
                value={paymentMethod}
                onChange={(e) => {
                  resetTxIdempotencyKey();
                  setPaymentMethod(e.target.value as PaymentMethod);
                }}
                className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((methodKey) => (
                  <option key={methodKey} value={methodKey}>
                    {PAYMENT_METHOD_LABELS[methodKey]}
                  </option>
                ))}
              </select>
            </div>

            {/* Calculadora de troco para Entrada em Dinheiro */}
            {txType === "income" && paymentMethod === "cash" && status === "paid" && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-3.5 space-y-2">
                <label
                  htmlFor="fin-cash-received"
                  className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>Valor entregue em dinheiro (opcional — calcula troco)</span>
                </label>
                <input
                  id="fin-cash-received"
                  type="text"
                  inputMode="decimal"
                  value={cashReceivedInput}
                  onChange={(e) => {
                    resetTxIdempotencyKey();
                    setCashReceivedInput(e.target.value);
                  }}
                  placeholder="Ex.: 300,00"
                  className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
                {parsedAmountCents && parsedCashReceivedCents !== null && (
                  <div className="text-xs font-semibold">
                    {cashChangeCents !== null ? (
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Troco a devolver: {formatCentsToBRL(cashChangeCents)}
                      </span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400">
                        Valor entregue é menor que {formatCentsToBRL(parsedAmountCents)}.
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Vínculo opcional com paciente */}
            <div className="space-y-1.5">
              <label htmlFor="fin-patient-search" className="font-semibold text-foreground block">
                Vincular Paciente (opcional)
              </label>
              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3 py-2">
                  <span className="font-semibold text-foreground">
                    #{selectedPatient.record_number} — {selectedPatient.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetTxIdempotencyKey();
                      setSelectedPatient(null);
                      setPatientQuery("");
                    }}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Remover paciente vinculado"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    id="fin-patient-search"
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Buscar paciente por nome ou telefone..."
                    className="w-full min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                  {patientQuery.trim().length >= 2 && patientOptions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl bg-card border border-border shadow-lg divide-y divide-border overflow-hidden">
                      {patientOptions.map((pat) => (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => {
                            resetTxIdempotencyKey();
                            setSelectedPatient(pat);
                            setPatientQuery("");
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-muted flex items-center justify-between text-xs cursor-pointer"
                        >
                          <span>
                            <strong>#{pat.record_number}</strong> — {pat.name}
                          </span>
                          <span className="text-muted-foreground">{pat.phone || ""}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="fin-notes" className="font-semibold text-foreground block">
                Observações (opcional)
              </label>
              <textarea
                id="fin-notes"
                rows={2}
                value={notes}
                onChange={(e) => {
                  resetTxIdempotencyKey();
                  setNotes(e.target.value);
                }}
                placeholder="Ex.: Parcelado 2x, número do comprovante..."
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={createTransactionMutation.isPending}
                className="min-h-10 px-4 py-2 rounded-full border border-border text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={createTransactionMutation.isPending}
                className="min-h-10 px-6 py-2 rounded-full bg-primary hover:bg-primary-deep text-primary-foreground text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {createTransactionMutation.isPending ? "Salvando..." : "Salvar Lançamento"}
                </span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
