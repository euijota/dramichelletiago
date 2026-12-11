import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  MessageCircle,
} from "lucide-react";
import {
  computeDailyXRay,
  formatCentsToBRL,
  getTodayBelemIso,
  parseBRLToCents,
  type DailyXRayAppointmentInput,
  type FinancialTransactionRow,
} from "@/lib/finance";
import { buildWhatsAppUniversalUrl, parseOrcamentoInfo } from "@/lib/crc";
import { trimSeconds } from "@/lib/clinic";
import { firstNameOf, greetingByHour } from "@/lib/message-templates";
import { formatServiceNameForMessage } from "@/lib/reminders";

export interface DailyXRayCardProps {
  onOpenFinance: () => void;
  onOpenPatientChart?: (patientId: string) => void;
}

export function DailyXRayCard({ onOpenFinance, onOpenPatientChart }: DailyXRayCardProps) {
  const todayIso = useMemo(() => getTodayBelemIso(), []);

  const { data: todayAppointments = [] } = useQuery({
    queryKey: ["xray_today_appointments", todayIso],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(
          "id, patient_id, patient_name, patient_phone, appointment_date, appointment_time, service_name, status",
        )
        .eq("appointment_date", todayIso)
        .neq("status", "cancelled")
        .order("appointment_time", { ascending: true });
      if (error) throw error;
      return (data || []) as DailyXRayAppointmentInput[];
    },
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ["xray_financial_transactions", todayIso],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_transactions")
        .select(
          "id, transaction_type, category, description, amount_cents, payment_method, status, occurred_on, paid_on, paid_at, cash_received_cents, patient_id, appointment_id, clinical_record_id, notes, created_at, updated_at",
        )
        .or(`paid_on.eq.${todayIso},occurred_on.eq.${todayIso},status.eq.pending`)
        .limit(200);
      if (error) throw error;
      return (data || []) as FinancialTransactionRow[];
    },
  });

  const { data: rawBudgets = [] } = useQuery({
    queryKey: ["xray_open_budgets"],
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

  const xray = useMemo(() => {
    const pendingBudgets = rawBudgets.map((row) => {
      const info = parseOrcamentoInfo(row.title, row.content);
      return {
        status: info.status,
        amountCents: parseBRLToCents(info.amount),
      };
    });

    return computeDailyXRay({
      todayIso,
      todayAppointments,
      transactions,
      pendingBudgets,
    });
  }, [todayIso, todayAppointments, transactions, rawBudgets]);

  return (
    <section
      aria-label="Raio-X do Dia"
      className="mb-6 rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-petal space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
            <Activity className="h-3.5 w-3.5" />
            <span>Raio-X do Dia</span>
          </div>
          <h2 className="font-display text-xl text-foreground mt-0.5">
            Resumo financeiro e ações imediatas de hoje
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenFinance}
          className="min-h-10 px-4 py-2 rounded-full border border-primary/25 bg-primary/8 hover:bg-primary/15 text-xs font-semibold text-primary inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <DollarSign className="h-3.5 w-3.5" />
          <span>Ir para o Financeiro</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
          <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Recebido hoje</span>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-normal text-foreground mt-1">
            {formatCentsToBRL(xray.receivedTodayCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Entradas baixadas no caixa de hoje
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-background/70 p-4">
          <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-primary" />
            <span>Agenda de hoje</span>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-normal text-foreground mt-1">
            {xray.confirmedTodayCount}{" "}
            <span className="text-sm font-sans text-muted-foreground">
              {xray.confirmedTodayCount === 1 ? "confirmada" : "confirmadas"}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {xray.pendingTodayAppointments.length}{" "}
            {xray.pendingTodayAppointments.length === 1
              ? "pendente de confirmação"
              : "pendentes de confirmação"}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 p-4">
          <div className="text-xs font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Dinheiro em risco</span>
          </div>
          <div className="font-display text-2xl sm:text-3xl font-normal text-foreground mt-1">
            {formatCentsToBRL(xray.moneyAtRiskCents)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {xray.openBudgetsCount} orçamentos ({formatCentsToBRL(xray.openBudgetsTotalCents)}) +{" "}
            {formatCentsToBRL(xray.pendingReceivablesCents)} a receber
          </p>
        </div>
      </div>

      {xray.pendingTodayAppointments.length > 0 && (
        <div className="rounded-2xl border border-border bg-background/60 p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Fila de confirmação imediata (consultas de hoje)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {xray.pendingTodayAppointments.slice(0, 4).map((appt) => {
              const firstName = firstNameOf(appt.patient_name, appt.patient_name);
              const cleanService = formatServiceNameForMessage(appt.service_name);
              const waUrl = buildWhatsAppUniversalUrl(
                appt.patient_phone,
                `${greetingByHour()}, *${firstName}*! 😊 Estamos te aguardando hoje às *${trimSeconds(appt.appointment_time)}* aqui no consultório da *Dra. Michelle Tiago* para o seu atendimento (${cleanService}). Posso confirmar sua presença?`,
              );
              return (
                <div
                  key={appt.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">
                      {trimSeconds(appt.appointment_time)} · {appt.patient_name}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {appt.service_name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {appt.patient_id && onOpenPatientChart && (
                      <button
                        type="button"
                        onClick={() => onOpenPatientChart(appt.patient_id!)}
                        className="min-h-9 px-2.5 py-1 rounded-full border border-border hover:bg-muted text-[11px] font-semibold text-foreground cursor-pointer"
                      >
                        Ficha
                      </button>
                    )}
                    {waUrl !== "#" && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-9 px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>Confirmar</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
