import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import { appointmentStatusLabel, formatLongDate } from "@/lib/clinic";
import { formatCentsToBRL, getTodayBelemIso } from "@/lib/finance";
import { buildWhatsAppUniversalUrl } from "@/lib/crc";
import {
  budgetAmountCents,
  budgetDay,
  buildRecallMessage,
  buildTodayOverview,
  daysFromToday,
  type TodayOverviewData,
} from "@/lib/today-overview";
import {
  loadTodayAppointments,
  loadTodayBudgets,
  loadTodayFinance,
  loadTodayReturns,
  TODAY_QUERY_KEY,
} from "@/lib/today-overview-data";

export type TodayPatientTab =
  "visao_geral" | "plano_ficha" | "orcamentos" | "financeiro" | "documentos";
type Section = "appointments" | "returns" | "budgets" | "finance";
type SectionState = "loading" | "error" | "ready";
export interface TodayActions {
  onOpenPatient: (id: string, tab?: TodayPatientTab) => void;
  onOpenAppointment: (id: string) => void;
  onOpenModule: (module: "agenda" | "pacientes" | "financeiro" | "retornos" | "orcamentos") => void;
  onNewAppointment: () => void;
}

const actionStyle =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Board({
  title,
  count,
  state,
  empty,
  onSeeAll,
  onRetry,
  className = "",
  children,
}: {
  title: string;
  count: number;
  state: SectionState;
  empty: string;
  onSeeAll: () => void;
  onRetry: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`min-w-0 rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6 ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          {title}
          {state === "ready" && (
            <span className="rounded-full bg-primary/8 px-2.5 py-1 text-xs text-primary">
              {count}
            </span>
          )}
        </h2>
        <button className={actionStyle} onClick={onSeeAll} aria-label={`Ver todos: ${title}`}>
          Ver todos <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {state === "loading" ? (
        <p role="status" className="py-8 text-sm text-muted-foreground">
          Carregando…
        </p>
      ) : state === "error" ? (
        <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4">
          <p className="text-sm text-foreground">Não foi possível carregar estas informações.</p>
          <button onClick={onRetry} className={actionStyle}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Tentar novamente
          </button>
        </div>
      ) : count === 0 ? (
        <div className="flex items-start gap-3 rounded-2xl bg-muted/40 p-5 text-sm text-muted-foreground">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          {empty}
        </div>
      ) : (
        <div className="divide-y divide-border/60">{children}</div>
      )}
    </section>
  );
}

function dateLabel(date: string, today: string) {
  const days = daysFromToday(date, today);
  if (days === 0) return "Hoje";
  if (days < 0) return `Há ${Math.abs(days)} dia${days === -1 ? "" : "s"}`;
  return `Em ${days} dia${days === 1 ? "" : "s"}`;
}

export interface TodayOverviewProps extends TodayActions {
  today: string;
  data: TodayOverviewData;
  states: Record<Section, SectionState>;
  onRetry: (section: Section) => void;
}

export function TodayOverview({ today, data, states, onRetry, ...actions }: TodayOverviewProps) {
  const metrics = [
    {
      label: "Pacientes hoje",
      value: String(data.schedule.length),
      section: "appointments" as const,
      detail: `${data.remaining} para atender`,
      module: "agenda" as const,
      icon: CalendarDays,
    },
    {
      label: "Recebido neste mês",
      value: formatCentsToBRL(data.receivedMonthCents),
      section: "finance" as const,
      detail: "Entradas efetivamente recebidas",
      module: "financeiro" as const,
      icon: Wallet,
    },
    {
      label: "A receber",
      value: formatCentsToBRL(data.receivableCents),
      section: "finance" as const,
      detail: `${data.overdue.length} pagamento(s) em atraso`,
      module: "financeiro" as const,
      icon: Clock,
    },
    {
      label: "Orçamentos em aberto",
      value: String(data.waitingBudgets.length),
      section: "budgets" as const,
      detail: "Acompanhar propostas",
      module: "orcamentos" as const,
      icon: ClipboardList,
    },
  ];
  // O paciente só parcela no cartão: atraso é exceção, então o quadro só aparece quando há o que ver.
  const showOverdue = states.finance === "error" || data.overdue.length > 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-kicker text-primary">{formatLongDate(today)}</p>
          <h1 className="mt-2 font-display text-4xl text-foreground sm:text-5xl">
            Hoje no consultório
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Dra. Michelle, seus atendimentos e o que precisa de atenção, em um só lugar.
          </p>
        </div>
        {/* A partir de sm, o cabeçalho já mostra "Agendar Consulta" por extenso. */}
        <button
          onClick={actions.onNewAppointment}
          className={`${actionStyle} sm:hidden bg-primary text-primary-foreground hover:bg-primary/90`}
        >
          Novo agendamento <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4">
        {metrics.map(({ label, value, section, detail, module, icon: Icon }) => (
          <button
            key={label}
            onClick={() => actions.onOpenModule(module)}
            className="min-w-0 rounded-2xl border border-border bg-card p-4 text-left shadow-soft transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                {label}
              </span>
              <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            </div>
            <p className="mt-4 break-words text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {states[section] === "ready" ? value : "—"}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {states[section] === "error"
                ? "Dados indisponíveis"
                : states[section] === "loading"
                  ? "Carregando…"
                  : detail}
            </p>
          </button>
        ))}
      </div>

      <section
        aria-label="Ações do consultório"
        className="rounded-3xl border border-primary/15 bg-primary/5 p-5 sm:p-6"
      >
        <h2 className="text-lg font-semibold text-foreground">O que vamos fazer agora?</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Abrir um prontuário",
              detail: "Evolução, odontograma e documentos",
              module: "pacientes" as const,
              icon: Users,
            },
            {
              label: "Revisar orçamentos",
              detail: "Propostas que aguardam uma resposta",
              module: "orcamentos" as const,
              icon: FileText,
            },
            {
              label: "Chamar para retorno",
              detail: "Revisões e continuidade do tratamento",
              module: "retornos" as const,
              icon: RefreshCw,
            },
          ].map(({ label, detail, module, icon: Icon }) => (
            <button
              key={label}
              onClick={() => actions.onOpenModule(module)}
              className="flex min-h-24 items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Icon className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="block text-sm font-semibold text-foreground">{label}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {detail}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Board
          title="Atendimentos de hoje"
          count={data.schedule.length}
          state={states.appointments}
          empty="Nenhuma consulta agendada para hoje."
          onSeeAll={() => actions.onOpenModule("agenda")}
          onRetry={() => onRetry("appointments")}
        >
          {data.schedule.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 py-4">
              <span className="rounded-xl bg-primary/8 px-3 py-2 text-sm font-semibold text-primary">
                {row.appointment_time.slice(0, 5)}
              </span>
              <button
                onClick={() => actions.onOpenAppointment(row.id)}
                className="min-h-11 min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="block break-words text-sm font-semibold text-foreground">
                  {row.patient_name}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {row.service_name} · {appointmentStatusLabel(row)}
                </span>
              </button>
              {row.patient_id && (
                <button
                  onClick={() => actions.onOpenPatient(row.patient_id!, "plano_ficha")}
                  className={
                    row.status === "completed"
                      ? actionStyle
                      : `${actionStyle} bg-primary text-primary-foreground hover:bg-primary/90`
                  }
                  aria-label={
                    row.status === "completed"
                      ? `Ver prontuário de ${row.patient_name}`
                      : `Registrar atendimento de ${row.patient_name}`
                  }
                >
                  {row.status === "completed" ? "Ver prontuário" : "Registrar"}{" "}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>
          ))}
        </Board>

        <Board
          title="Orçamentos aguardando resposta"
          count={data.waitingBudgets.length}
          state={states.budgets}
          empty="Nenhum orçamento em aberto para acompanhar."
          onSeeAll={() => actions.onOpenModule("orcamentos")}
          onRetry={() => onRetry("budgets")}
        >
          {data.waitingBudgets.slice(0, 5).map((row) => {
            const amount = budgetAmountCents(row);
            return (
              <button
                key={row.id}
                onClick={() => actions.onOpenPatient(row.patient_id, "orcamentos")}
                className="flex min-h-20 w-full items-center justify-between gap-3 py-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-foreground">
                    {row.patients?.name || "Abrir prontuário"}
                  </span>
                  <span className="mt-1 block break-words text-xs text-muted-foreground">
                    {row.title || "Orçamento"} · {dateLabel(budgetDay(row), today)}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-primary">
                  {amount === null ? "Conferir valor" : formatCentsToBRL(amount)}
                </span>
              </button>
            );
          })}
        </Board>

        <Board
          title="Para chamar de volta"
          count={data.recalls.length}
          state={states.returns}
          empty="Nenhum retorno vencido ou previsto nos próximos 30 dias."
          onSeeAll={() => actions.onOpenModule("retornos")}
          onRetry={() => onRetry("returns")}
          className={showOverdue ? "" : "xl:col-span-2"}
        >
          {data.recalls.slice(0, 5).map((row) => {
            const url = buildWhatsAppUniversalUrl(row.phone, buildRecallMessage(row));
            return (
              <div key={row.id} className="flex items-center justify-between gap-3 py-4">
                <button
                  onClick={() => actions.onOpenPatient(row.id)}
                  className="min-h-11 min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="block break-words text-sm font-semibold text-foreground">
                    {row.name}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {dateLabel(row.return_alert_date!, today)} ·{" "}
                    {row.return_alert_notes || "Retorno"}
                  </span>
                </button>
                {url !== "#" && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={actionStyle}
                    aria-label={`Chamar ${row.name} para retorno no WhatsApp`}
                  >
                    Chamar <ArrowRight className="h-4 w-4" aria-hidden />
                  </a>
                )}
              </div>
            );
          })}
        </Board>

        {showOverdue && (
          <Board
            title="Pagamentos em atraso"
            count={data.overdue.length}
            state={states.finance}
            empty="Nenhum recebimento em atraso no caixa."
            onSeeAll={() => actions.onOpenModule("financeiro")}
            onRetry={() => onRetry("finance")}
          >
            {data.overdue.slice(0, 5).map((row) => (
              <button
                key={row.id}
                onClick={() =>
                  row.patient_id
                    ? actions.onOpenPatient(row.patient_id, "financeiro")
                    : actions.onOpenModule("financeiro")
                }
                className="flex min-h-20 w-full items-center justify-between gap-3 py-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-foreground">
                    {row.patients?.name || row.description}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {row.description} · {dateLabel(row.occurred_on, today)}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-primary">
                  {formatCentsToBRL(row.amount_cents)}
                </span>
              </button>
            ))}
          </Board>
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Retornos: vencidos e próximos 30 dias. As mensagens são preparadas para você revisar e
        enviar no WhatsApp.
      </p>
    </div>
  );
}

export function ConsultationToday(actions: TodayActions) {
  const [today, setToday] = useState(() => getTodayBelemIso());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getTodayBelemIso()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const options = { staleTime: 0, refetchInterval: 30_000, retry: 1 };
  const appointments = useQuery({
    queryKey: ["appointments", ...TODAY_QUERY_KEY, today],
    queryFn: () => loadTodayAppointments(today),
    ...options,
  });
  const returns = useQuery({
    queryKey: ["patients", ...TODAY_QUERY_KEY, today],
    queryFn: () => loadTodayReturns(today),
    ...options,
  });
  const budgets = useQuery({
    queryKey: [...TODAY_QUERY_KEY, "budgets"],
    queryFn: loadTodayBudgets,
    ...options,
  });
  const finance = useQuery({
    queryKey: ["financial_transactions", ...TODAY_QUERY_KEY, today],
    queryFn: () => loadTodayFinance(today),
    ...options,
  });
  const queries = { appointments, returns, budgets, finance };
  const states = Object.fromEntries(
    Object.entries(queries).map(([key, query]) => [
      key,
      query.isError ? "error" : query.isPending ? "loading" : "ready",
    ]),
  ) as Record<Section, SectionState>;
  return (
    <TodayOverview
      {...actions}
      today={today}
      states={states}
      onRetry={(section) => {
        void queries[section].refetch();
      }}
      data={buildTodayOverview(
        today,
        appointments.data ?? [],
        returns.data ?? [],
        budgets.data ?? [],
        finance.data ?? [],
      )}
    />
  );
}
