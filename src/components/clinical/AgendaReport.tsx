import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  type AgendaReport as Report,
  type ReportAppointment,
  computeAgendaReport,
  monthRange,
  pct,
  previousMonth,
} from "@/lib/agenda-report";

const COLUMNS =
  "appointment_date, appointment_time, status, cancellation_reason, confirmed_at, patient_id, service_name";

async function loadReports(month: string) {
  const prev = previousMonth(month);
  const [start, end] = monthRange(month);
  const [prevStart, prevEnd] = monthRange(prev);

  const { data, error } = await supabase
    .from("appointments")
    .select(COLUMNS)
    .gte("appointment_date", prevStart)
    .lte("appointment_date", end)
    .range(0, 4999);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ReportAppointment[];

  // Quem já tinha consulta antes do período não conta como primeira consulta.
  const ids = [...new Set(rows.map((r) => r.patient_id).filter((id): id is string => !!id))];
  const firstSeen = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: earlier, error: e } = await supabase
      .from("appointments")
      .select("patient_id, appointment_date")
      .in("patient_id", ids.slice(i, i + 100))
      .lt("appointment_date", start)
      .neq("status", "cancelled")
      .range(0, 9999);
    if (e) throw new Error(e.message);
    for (const r of earlier ?? []) {
      const prevDate = firstSeen.get(r.patient_id!);
      if (!prevDate || r.appointment_date < prevDate)
        firstSeen.set(r.patient_id!, r.appointment_date);
    }
  }
  const before = (date: string) =>
    new Set([...firstSeen].filter(([, d]) => d < date).map(([id]) => id));

  return {
    current: computeAgendaReport(rows, start, end, before(start)),
    previous: computeAgendaReport(rows, prevStart, prevEnd, before(prevStart)),
  };
}

function Delta({ now, before, goodWhenUp }: { now: number; before: number; goodWhenUp: boolean }) {
  const diff = now - before;
  if (diff === 0)
    return <span className="text-[11px] text-muted-foreground">igual ao mês anterior</span>;
  const good = diff > 0 === goodWhenUp;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[11px] font-semibold",
        good ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400",
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {diff > 0 ? "+" : ""}
      {diff} p.p. vs. mês anterior
    </span>
  );
}

function Metric(props: {
  label: string;
  value: number;
  detail: string;
  rate?: number;
  prevRate?: number;
  goodWhenUp?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {props.label}
      </p>
      <p className="font-display text-3xl text-foreground">
        {props.rate !== undefined ? `${props.rate}%` : props.value}
      </p>
      <p className="text-xs text-muted-foreground">{props.detail}</p>
      {props.rate !== undefined && props.prevRate !== undefined && (
        <Delta now={props.rate} before={props.prevRate} goodWhenUp={props.goodWhenUp ?? true} />
      )}
    </div>
  );
}

function rates(r: Report) {
  return {
    noShow: pct(r.noShows, r.scheduled),
    cancel: pct(r.cancellations, r.scheduled),
    confirm: pct(r.confirmed, r.scheduled),
    occupancy: pct(r.occupied, r.slots),
  };
}

/** Índices da agenda do mês: faltas, desmarcações, confirmações, ocupação e pacientes novos. */
export function AgendaReport() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const { data, isLoading, error } = useQuery({
    queryKey: ["agenda_report", month],
    queryFn: () => loadReports(month),
  });

  const cur = data?.current;
  const prev = data?.previous;
  const r = cur && rates(cur);
  const p = prev && rates(prev);

  return (
    <section className="space-y-5" aria-labelledby="agenda-report-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="agenda-report-title"
            className="font-display text-2xl text-foreground flex items-center gap-2"
          >
            <BarChart3 className="h-5 w-5 text-primary" aria-hidden />
            Relatório da Agenda
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Faltas, desmarcações, confirmações, ocupação e pacientes novos, comparados ao mês
            anterior.
          </p>
        </div>
        <label className="text-xs font-semibold text-foreground flex items-center gap-2">
          Mês
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm"
          />
        </label>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Calculando…</p>
      ) : error ? (
        <p role="alert" className="text-sm text-rose-700">
          Não foi possível montar o relatório: {(error as Error).message}
        </p>
      ) : cur && prev && r && p ? (
        cur.scheduled === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma consulta marcada neste mês.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Metric
                label="Faltas"
                value={cur.noShows}
                rate={r.noShow}
                prevRate={p.noShow}
                goodWhenUp={false}
                detail={`${cur.noShows} de ${cur.scheduled} consultas · ${cur.noShowsAfterConfirming} ${cur.noShowsAfterConfirming === 1 ? "tinha" : "tinham"} confirmado`}
              />
              <Metric
                label="Desmarcações"
                value={cur.cancellations}
                rate={r.cancel}
                prevRate={p.cancel}
                goodWhenUp={false}
                detail={`${cur.cancellations} de ${cur.scheduled} consultas`}
              />
              <Metric
                label="Confirmações"
                value={cur.confirmed}
                rate={r.confirm}
                prevRate={p.confirm}
                detail={`${cur.confirmed} de ${cur.scheduled} consultas confirmadas`}
              />
              <Metric
                label="Ocupação da agenda"
                value={cur.occupied}
                rate={r.occupancy}
                prevRate={p.occupancy}
                detail={`${cur.occupied} de ${cur.slots} horários do expediente${cur.outsideHours ? ` · +${cur.outsideHours} fora do expediente` : ""}`}
              />
              <Metric
                label="Primeiras consultas"
                value={cur.firstVisits}
                detail={`Mês anterior: ${prev.firstVisits} · só pacientes com prontuário`}
              />
              <Metric
                label="Consultas realizadas"
                value={cur.completed}
                detail={`Mês anterior: ${prev.completed}`}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Percentuais sobre as consultas marcadas no mês (bloqueios de agenda não entram).
              Ocupação considera o expediente do consultório, sem feriados e bloqueios.
            </p>
          </>
        )
      ) : null}
    </section>
  );
}
