import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatLongDate } from "@/lib/clinic";
import { buildWhatsAppUniversalUrl } from "@/lib/crc";
import { cn } from "@/lib/utils";
import { loadFollowUps } from "@/lib/followups-data";
import { loadNextAvailableSlot } from "@/lib/next-slot-data";
import {
  type FollowUpItem,
  type FollowUpOutcome,
  type FollowUpReason,
  OUTCOME_LABELS,
  REASON_LABELS,
  followUpMessage,
  phoneKey,
} from "@/lib/followups";

const REASON_STYLE: Record<FollowUpReason, string> = {
  falta: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300",
  desmarcou: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-300",
  tratamento: "bg-primary/10 text-primary border-primary/25",
  orcamento: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950 dark:text-sky-300",
  retorno:
    "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300",
};

/** Fila de follow-up do dia: quem contatar, por quê, e o registro do resultado. */
export function FollowUpQueue({
  onOpenPatientChart,
}: {
  onOpenPatientChart: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FollowUpReason | "todos">("todos");
  const {
    data = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["crm_followups_queue"],
    queryFn: loadFollowUps,
  });

  // Para quem desmarcou: a mensagem já oferece o próximo horário livre.
  const { data: nextSlot = null } = useQuery({
    queryKey: ["next_available_slot"],
    queryFn: loadNextAvailableSlot,
    staleTime: 5 * 60_000,
  });

  const record = useMutation({
    mutationFn: async ({ item, outcome }: { item: FollowUpItem; outcome: FollowUpOutcome }) => {
      const { error } = await supabase.from("crm_followups").insert({
        patient_id: item.patientId,
        phone_digits: item.patientId ? null : phoneKey(item.phone),
        reason: item.reason,
        outcome,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, { item, outcome }) => {
      toast.success(`${item.name}: ${OUTCOME_LABELS[outcome].toLowerCase()}.`);
      queryClient.invalidateQueries({ queryKey: ["crm_followups_queue"] });
    },
    onError: (e: Error) => toast.error(`Não foi possível registrar: ${e.message}`),
  });

  const counts = useMemo(() => {
    const c: Partial<Record<FollowUpReason, number>> = {};
    for (const i of data) c[i.reason] = (c[i.reason] ?? 0) + 1;
    return c;
  }, [data]);
  const shown = filter === "todos" ? data : data.filter((i) => i.reason === filter);

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Quem contatar hoje, do mais urgente ao menos urgente. Pacientes com consulta marcada não
        aparecem. Depois do contato, registre o resultado: a pessoa sai da fila por um tempo.
      </p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por motivo">
        {(["todos", ...(Object.keys(REASON_LABELS) as FollowUpReason[])] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setFilter(r)}
            aria-pressed={filter === r}
            className={cn(
              "min-h-10 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer",
              filter === r
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-accent/60",
            )}
          >
            {r === "todos" ? "Todos" : REASON_LABELS[r]} (
            {r === "todos" ? data.length : (counts[r] ?? 0)})
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-border bg-card shadow-petal divide-y divide-border overflow-hidden">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Montando a fila…</p>
        ) : error ? (
          <p role="alert" className="p-8 text-center text-sm text-rose-700">
            Não foi possível montar a fila: {(error as Error).message}
          </p>
        ) : shown.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Ninguém para contatar agora. 🎉
          </p>
        ) : (
          shown.map((item) => (
            <div
              key={item.key}
              className="p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-foreground">{item.name}</span>
                  {item.recordNumber && (
                    <span className="text-muted-foreground">#{item.recordNumber}</span>
                  )}
                  <span
                    className={cn(
                      "px-2.5 py-0.5 rounded-full text-[10px] font-bold border",
                      REASON_STYLE[item.reason],
                    )}
                  >
                    {REASON_LABELS[item.reason]}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {item.reason === "tratamento"
                    ? "Procedimentos planejados no odontograma"
                    : formatLongDate(item.since)}
                  {item.detail ? ` · ${item.detail}` : ""}
                  {!item.patientId && " · sem prontuário (agendou pelo site)"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.phone && (
                  <a
                    href={buildWhatsAppUniversalUrl(item.phone, followUpMessage(item, nextSlot))}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-10 px-4 py-2 rounded-full bg-emerald-600 text-white font-semibold hover:bg-emerald-700 flex items-center gap-1.5"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                    WhatsApp
                  </a>
                )}
                {item.patientId && (
                  <button
                    type="button"
                    onClick={() => onOpenPatientChart(item.patientId!)}
                    className="min-h-10 px-4 py-2 rounded-full border border-border bg-background font-semibold hover:bg-accent/60 flex items-center gap-1 cursor-pointer"
                  >
                    Prontuário <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
                <label className="sr-only" htmlFor={`outcome-${item.key}`}>
                  Resultado do contato com {item.name}
                </label>
                <select
                  id={`outcome-${item.key}`}
                  defaultValue=""
                  disabled={record.isPending}
                  onChange={(e) => {
                    const outcome = e.target.value as FollowUpOutcome;
                    if (outcome) record.mutate({ item, outcome });
                  }}
                  className="min-h-10 rounded-full border border-border bg-background px-3 text-xs font-semibold cursor-pointer"
                >
                  <option value="" disabled>
                    Registrar resultado…
                  </option>
                  {(Object.keys(OUTCOME_LABELS) as FollowUpOutcome[]).map((o) => (
                    <option key={o} value={o}>
                      {OUTCOME_LABELS[o]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
