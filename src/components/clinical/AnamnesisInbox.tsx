import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ClipboardList, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { extractClinicalWarnings, type AnamnesisAnswers } from "@/lib/anamnesis";
import { addClinicalWarnings } from "@/lib/clinical-warnings";
import { phoneKey } from "@/lib/followups";

type Intake = {
  id: string;
  created_at: string;
  patient_name: string | null;
  patient_phone: string | null;
  patient_email: string | null;
  protocol: string | null;
  source: string;
  content: string | null;
  warnings_count: number;
  appointment_id: string | null;
  answers: Partial<AnamnesisAnswers> | null;
};
type Candidate = { id: string; name: string; phone: string | null; record_number: number | null };

const QUEUE_KEY = ["anamnesis_intakes_pending"];

async function loadPending(): Promise<Intake[]> {
  const { data, error } = await supabase
    .from("anamnesis_intakes")
    .select(
      "id, created_at, patient_name, patient_phone, patient_email, protocol, source, content, warnings_count, appointment_id, answers",
    )
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Intake[];
}

/** Pacientes que podem ser a mesma pessoa: o do agendamento e os de mesmo telefone. */
async function loadCandidates(intake: Intake): Promise<Candidate[]> {
  const found = new Map<string, Candidate>();
  if (intake.appointment_id) {
    const { data } = await supabase
      .from("appointments")
      .select("patients(id, name, phone, record_number)")
      .eq("id", intake.appointment_id)
      .maybeSingle();
    const p = data?.patients as Candidate | null | undefined;
    if (p) found.set(p.id, p);
  }
  const key = phoneKey(intake.patient_phone);
  if (key) {
    const { data } = await supabase
      .from("patients")
      .select("id, name, phone, record_number")
      .ilike("phone", `%${key.slice(-4)}%`)
      .limit(30);
    for (const p of data ?? []) if (phoneKey(p.phone) === key) found.set(p.id, p);
  }
  return [...found.values()];
}

function IntakeCard({ intake }: { intake: Intake }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showContent, setShowContent] = useState(false);
  const { data: candidates = [] } = useQuery({
    queryKey: ["anamnesis_intake_candidates", intake.id],
    queryFn: () => loadCandidates(intake),
  });
  const { data: searchResults = [] } = useQuery({
    queryKey: ["anamnesis_intake_search", search],
    enabled: search.trim().length >= 3,
    queryFn: async () => {
      const { data } = await supabase
        .from("patients")
        .select("id, name, phone, record_number")
        .ilike("name", `%${search.trim()}%`)
        .order("name")
        .limit(8);
      return (data ?? []) as Candidate[];
    },
  });

  const done = (msg: string) => {
    toast.success(msg);
    for (const key of [QUEUE_KEY, ["patients"], ["funnel_counts"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
  const link = useMutation({
    mutationFn: async (patientId: string | null) => {
      const { data: linkedId, error } = await supabase.rpc("anamnesis_intake_link", {
        p_intake_id: intake.id,
        p_patient_id: patientId,
      });
      if (error) throw new Error(error.message);
      const warnings = extractClinicalWarnings(intake.answers ?? {});
      if (warnings.length === 0) return;
      try {
        await addClinicalWarnings(linkedId, warnings);
      } catch {
        // A ficha já foi vinculada e sai da fila: o aviso precisa ficar na tela até ser lido.
        toast.error(
          `A ficha foi vinculada, mas o alerta não entrou no cadastro. Anote em Editar Cadastro: ${warnings.join(" | ")}`,
          { duration: Infinity, closeButton: true },
        );
      }
    },
    onSuccess: (_, patientId) =>
      done(patientId ? "Anamnese vinculada ao prontuário." : "Paciente criado com a anamnese."),
    onError: (e: Error) => toast.error(`Não foi possível vincular: ${e.message}`),
  });
  const discard = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("anamnesis_intake_discard", { p_intake_id: intake.id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => done("Envio descartado e dados apagados."),
    onError: (e: Error) => toast.error(`Não foi possível descartar: ${e.message}`),
  });
  const busy = link.isPending || discard.isPending;

  const LinkButton = ({ p }: { p: Candidate }) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => link.mutate(p.id)}
      className="min-h-10 px-3.5 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-deep disabled:opacity-50 cursor-pointer"
    >
      Vincular a {p.name}
      {p.record_number ? ` #${p.record_number}` : ""}
    </button>
  );

  return (
    <li className="rounded-2xl border border-border bg-background p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-foreground">
            {intake.patient_name || "Sem nome informado"}
          </p>
          <p className="text-muted-foreground">
            {intake.patient_phone || "sem telefone"}
            {intake.patient_email ? ` · ${intake.patient_email}` : ""} · enviada em{" "}
            {new Date(intake.created_at).toLocaleString("pt-BR", {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </p>
          <p className="text-muted-foreground">
            {intake.source === "agendamento_autenticado"
              ? `Pelo link do agendamento ${intake.protocol ?? ""}`
              : "Formulário avulso do site (identidade não confirmada)"}
          </p>
        </div>
        {intake.warnings_count > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
            <AlertTriangle className="h-3 w-3" aria-hidden />
            {intake.warnings_count} alerta(s) de saúde
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => setShowContent((v) => !v)}
        aria-expanded={showContent}
        className="text-primary font-semibold hover:underline cursor-pointer"
      >
        {showContent ? "Esconder respostas" : "Ver respostas"}
      </button>
      {showContent && (
        <pre className="whitespace-pre-wrap rounded-xl bg-muted/40 p-3 font-sans text-foreground/90">
          {intake.content}
        </pre>
      )}

      <div className="space-y-2 border-t border-border/70 pt-3">
        <p className="font-semibold text-foreground">Confirme quem é e vincule:</p>
        {candidates.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {candidates.map((p) => (
              <LinkButton key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">Nenhum paciente com o mesmo telefone.</p>
        )}
        <label className="block">
          <span className="sr-only">Buscar outro paciente pelo nome</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar outro paciente pelo nome…"
            className="w-full min-h-10 rounded-xl border border-border bg-background px-3"
          />
        </label>
        {searchResults.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {searchResults.map((p) => (
              <LinkButton key={p.id} p={p} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => link.mutate(null)}
            className="min-h-10 px-3.5 py-1.5 rounded-full border border-border font-semibold hover:bg-accent/60 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden />É paciente novo: criar cadastro
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Descartar este envio? Os dados e as respostas serão apagados (use para spam, teste ou pessoa não identificada).",
                )
              )
                discard.mutate();
            }}
            className="min-h-10 px-3.5 py-1.5 rounded-full border border-rose-300 text-rose-700 font-semibold hover:bg-rose-50 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Descartar
          </button>
        </div>
      </div>
    </li>
  );
}

/** Botão "Anamneses a revisar" com a fila de envios do formulário web. */
export function AnamnesisInbox() {
  const [open, setOpen] = useState(false);
  const {
    data = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: QUEUE_KEY,
    queryFn: loadPending,
    refetchInterval: 60_000,
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative min-h-11 px-3.5 py-2 rounded-full border border-border text-xs font-semibold text-foreground hover:bg-muted/60 flex items-center gap-1.5 transition-all cursor-pointer"
      >
        <ClipboardList className="h-4 w-4 text-primary" aria-hidden />
        <span>Anamneses a revisar</span>
        {data.length > 0 && (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-white">
            {data.length}
          </span>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Anamneses a revisar</DialogTitle>
            <DialogDescription>
              Fichas enviadas pelo site. Nada entra no prontuário até alguém da equipe confirmar
              quem é o paciente.
            </DialogDescription>
          </DialogHeader>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : error ? (
            <p role="alert" className="text-sm text-rose-700">
              Não foi possível carregar: {(error as Error).message}
            </p>
          ) : data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma anamnese aguardando revisão.</p>
          ) : (
            <ul className="space-y-3">
              {data.map((i) => (
                <IntakeCard key={i.id} intake={i} />
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
