import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { listArchivedPatients, restorePatient } from "@/lib/clinical-archive";

/** Lista de pacientes arquivados, com opção de restaurar (o prontuário volta junto). */
export function ArchivedPatients() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["archived_patients"],
    queryFn: listArchivedPatients,
    enabled: open,
  });
  const restore = useMutation({
    mutationFn: restorePatient,
    onSuccess: () => {
      toast.success("Paciente restaurado.");
      for (const key of ["archived_patients", "patients", "funnel_counts", "patients_quick_jump"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (err: Error) => toast.error(`Erro ao restaurar: ${err.message}`),
  });

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="min-h-11 px-3.5 py-2 rounded-full border border-border text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-1.5 transition-all cursor-pointer"
      >
        <Archive className="h-4 w-4" />
        <span>Arquivados</span>
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-background p-3 shadow-lg">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Pacientes arquivados
          </p>
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Carregando…</p>
          ) : data.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum paciente arquivado.</p>
          ) : (
            <ul className="max-h-72 space-y-1.5 overflow-y-auto">
              {data.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      #{p.record_number} · arquivado em{" "}
                      {new Date(p.archived_at).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => restore.mutate(p.id)}
                    disabled={restore.isPending}
                    className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
