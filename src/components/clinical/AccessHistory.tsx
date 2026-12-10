import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ACTIONS: Record<string, string> = {
  view: "Abriu o prontuário",
  export: "Exportou",
  insert: "Criou",
  update: "Alterou",
  archive: "Arquivou",
  restore: "Restaurou",
  delete: "Excluiu",
};
const TABLES: Record<string, string> = {
  patients: "cadastro",
  clinical_records: "registro do prontuário",
  financial_transactions: "lançamento financeiro",
  odontogram_procedures: "procedimento do odontograma",
};

/** O que aparece na linha: "Alterou registro do prontuário", "Exportou receita"... */
function describeAuditEntry(action: string, table: string, detail: string | null) {
  const verb = ACTIONS[action] ?? action;
  if (action === "view") return verb;
  if (action === "export") return `${verb} ${detail ?? "documento"}`;
  return `${verb} ${TABLES[table] ?? table}`;
}

/** Trilha LGPD do paciente: quem abriu, alterou, exportou ou arquivou, e quando. */
export function AccessHistory({ patientId }: { patientId: string }) {
  const {
    data = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["patient_audit", patientId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("clinical_patient_audit", {
        p_patient_id: patientId,
      });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  return (
    <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
      <div>
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Histórico de acesso (LGPD)
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Quem abriu, alterou, exportou ou arquivou este prontuário. O conteúdo clínico não é
          guardado aqui, e este histórico não pode ser editado.
        </p>
      </div>
      {isLoading ? (
        <p className="text-xs text-muted-foreground">Carregando…</p>
      ) : error ? (
        <p role="alert" className="text-xs text-rose-700">
          Não foi possível carregar o histórico: {(error as Error).message}
        </p>
      ) : data.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum registro ainda.</p>
      ) : (
        <ol className="divide-y divide-border/70 text-xs">
          {data.map((e, i) => (
            <li
              key={i}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2"
            >
              <span className="font-semibold text-foreground">
                {describeAuditEntry(e.action, e.table_name, e.detail)}
              </span>
              <span className="text-muted-foreground">
                {e.actor_label} ·{" "}
                <time dateTime={e.at}>
                  {new Date(e.at).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
              </span>
            </li>
          ))}
        </ol>
      )}
      {data.length >= 300 && (
        <p className="text-[11px] text-muted-foreground">
          Mostrando os 300 registros mais recentes.
        </p>
      )}
    </div>
  );
}
