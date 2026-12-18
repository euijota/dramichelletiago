import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  BLOCOS,
  LIMINAR,
  ORDERED,
  STATUS_TEXT,
  autoNaReason,
  checklistStats,
  effectiveStatus,
  isSuspended,
  type Answers,
  type ChecklistStatus,
} from "@/lib/practice-checklist";
import { cn } from "@/lib/utils";
import { SETTINGS_KEY, cardClass, loadProfile } from "./PracticeRecords";

export const CHECKLIST_KEY = ["practice-checklist"];

export async function loadAnswers(): Promise<Answers> {
  const { data, error } = await supabase.from("practice_checklist").select("item_id, status");
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.item_id, r.status as ChecklistStatus]));
}

type Filter = "todos" | "bad" | "pend" | "ok";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "bad", label: "Não conformes" },
  { id: "pend", label: "Pendentes" },
  { id: "ok", label: "Conformes" },
];

const BTN: Record<ChecklistStatus, { label: string; on: string }> = {
  ok: { label: "Conforme", on: "bg-emerald-700 text-white border-emerald-700" },
  bad: { label: "Não conforme", on: "bg-rose-700 text-white border-rose-700" },
  na: { label: "N/A", on: "bg-muted-foreground text-white border-muted-foreground" },
};
const STRIPE: Record<string, string> = {
  ok: "border-l-emerald-600",
  bad: "border-l-rose-600",
  na: "border-l-muted-foreground/40",
  pend: "border-l-amber-400",
};

/** Checklist de adequação à RDC 1.002/2025: a Dra. marca; a equipe vê. */
export function PracticeChecklist({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const answers = useQuery({ queryKey: CHECKLIST_KEY, queryFn: loadAnswers });
  const profile = useQuery({ queryKey: SETTINGS_KEY, queryFn: loadProfile });
  const [filter, setFilter] = useState<Filter>("todos");

  const mark = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: ChecklistStatus | null }) => {
      const { error } = status
        ? await supabase.from("practice_checklist").upsert({ item_id: id, status })
        : await supabase.from("practice_checklist").delete().eq("item_id", id);
      if (error) throw new Error(error.message);
    },
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: CHECKLIST_KEY });
      const prev = qc.getQueryData<Answers>(CHECKLIST_KEY);
      qc.setQueryData<Answers>(CHECKLIST_KEY, (a) => {
        const next = { ...(a ?? {}) };
        if (status) next[id] = status;
        else delete next[id];
        return next;
      });
      return { prev };
    },
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(CHECKLIST_KEY, ctx.prev);
      toast.error(`Não salvou: ${e.message}`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHECKLIST_KEY }),
  });

  if (answers.isLoading || profile.isLoading)
    return <p className="p-8 text-center text-sm text-muted-foreground">Carregando checklist…</p>;
  if (answers.error || profile.error)
    return (
      <p role="alert" className="p-8 text-center text-sm text-rose-700">
        Não foi possível carregar o checklist: {((answers.error || profile.error) as Error).message}
      </p>
    );

  const a = answers.data ?? {};
  const p = profile.data ?? {};
  const st = checklistStats(a, p);
  const bads = ORDERED.filter(
    (it) => effectiveStatus(it.id, a, p) === "bad" && !isSuspended(it.id, a, p),
  );
  const ring =
    st.pct >= 80 ? "text-emerald-700" : st.pct >= 50 ? "text-amber-700" : "text-rose-700";

  const visible = (id: number) => {
    const s = effectiveStatus(id, a, p);
    return (
      filter === "todos" ||
      (filter === "ok" && s === "ok") ||
      (filter === "bad" && s === "bad") ||
      (filter === "pend" && !s)
    );
  };

  return (
    <div className="space-y-5">
      <section className={cn(cardClass, "space-y-3")}>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <p className={cn("font-display text-5xl leading-none", ring)}>{st.pct}%</p>
          <p className="text-sm text-muted-foreground">
            dos {st.aplicaveis} itens aplicáveis estão conformes
          </p>
        </div>
        <ul className="flex flex-wrap gap-2 text-xs font-semibold" aria-label="Resumo do checklist">
          <li className="px-3 py-1 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-300">
            Conformes: {st.ok}
          </li>
          <li className="px-3 py-1 rounded-full border bg-rose-100 text-rose-800 border-rose-300">
            Não conformes: {st.bad}
          </li>
          <li className="px-3 py-1 rounded-full border bg-amber-100 text-amber-900 border-amber-300">
            Pendentes: {st.pend}
          </li>
          <li className="px-3 py-1 rounded-full border bg-muted text-muted-foreground border-border">
            Não se aplica: {st.na}
          </li>
          {st.susp > 0 && (
            <li className="px-3 py-1 rounded-full border bg-sky-100 text-sky-900 border-sky-300">
              Suspensos pela liminar: {st.susp}
            </li>
          )}
        </ul>
        {st.susp > 0 && (
          <p className="text-xs text-muted-foreground">
            Estrutura física e equipamentos (Capítulo III da RDC) estão suspensos pela {LIMINAR}{" "}
            para quem já funcionava em 16/12/2025. Continuam avaliáveis, mas não entram na
            porcentagem. A decisão é provisória.
          </p>
        )}
        {!isAdmin && (
          <p className="text-xs text-muted-foreground">Só a Dra. marca os itens do checklist.</p>
        )}
      </section>

      {bads.length > 0 && (
        <section className={cn(cardClass, "space-y-2")}>
          <h3 className="text-sm font-bold text-foreground">Prioridades: itens não conformes</h3>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm">
            {bads.map((it) => (
              <li key={it.id}>
                <strong>Item {it.num}:</strong> {it.item}{" "}
                <span className="text-muted-foreground">(RDC {it.ref})</span>
                <br />
                <span className="text-xs text-muted-foreground">Evidência esperada: {it.ev}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar itens">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "min-h-10 px-4 rounded-full text-xs font-semibold border cursor-pointer",
              filter === f.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-accent/60",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {BLOCOS.map((bloco) => {
        const items = ORDERED.filter((it) => it.bloco === bloco && visible(it.id));
        if (!items.length) return null;
        const all = ORDERED.filter((it) => it.bloco === bloco);
        const okCount = all.filter(
          (it) => effectiveStatus(it.id, a, p) === "ok" && !isSuspended(it.id, a, p),
        ).length;
        const applicable = all.filter(
          (it) => effectiveStatus(it.id, a, p) !== "na" && !isSuspended(it.id, a, p),
        ).length;
        return (
          <section key={bloco} className="space-y-2">
            <h3 className="text-sm font-bold text-foreground">
              {bloco}{" "}
              <span className="font-normal text-muted-foreground">
                · {okCount} de {applicable} aplicáveis conformes
              </span>
            </h3>
            <ul className="space-y-2">
              {items.map((it) => {
                const s = effectiveStatus(it.id, a, p);
                const auto = autoNaReason(it.id, p);
                const susp = isSuspended(it.id, a, p);
                return (
                  <li
                    key={it.id}
                    className={cn(
                      "rounded-2xl border border-border border-l-4 bg-card p-4 space-y-2",
                      STRIPE[s ?? "pend"],
                    )}
                  >
                    <p className="text-sm text-foreground">
                      <strong>{it.num}.</strong> {it.item}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      RDC {it.ref} · Evidência esperada: {it.ev}
                    </p>
                    {auto && (
                      <p className="text-xs rounded-lg bg-muted px-2 py-1 text-muted-foreground">
                        Não se aplica automaticamente: {auto}
                      </p>
                    )}
                    {susp && (
                      <p className="text-xs rounded-lg bg-sky-50 dark:bg-sky-950 px-2 py-1 text-sky-900 dark:text-sky-300">
                        Suspenso pela liminar para quem já funcionava em 16/12/2025.
                      </p>
                    )}
                    {isAdmin && !auto ? (
                      <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-label={`Situação do item ${it.num}`}
                      >
                        {(Object.keys(BTN) as ChecklistStatus[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={s === k}
                            onClick={() => mark.mutate({ id: it.id, status: s === k ? null : k })}
                            className={cn(
                              "min-h-10 px-4 rounded-full text-xs font-semibold border cursor-pointer",
                              s === k
                                ? BTN[k].on
                                : "bg-background text-foreground border-border hover:bg-accent/60",
                            )}
                          >
                            {BTN[k].label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold">{STATUS_TEXT[s ?? "pend"]}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
