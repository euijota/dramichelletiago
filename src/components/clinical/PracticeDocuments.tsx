import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Paperclip, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toISODate } from "@/lib/clinic";
import { cn } from "@/lib/utils";
import {
  DOC_TEMPLATES,
  STATUS_LABEL,
  TEMPLATE_BY_KEY,
  currentVersion,
  customDocKey,
  docStatus,
  draftOf,
  draftSkeleton,
  formatDateBR,
  nextVersion,
  attachmentType,
  storagePath,
  type DocStatus,
  type DocTemplate,
  type PracticeDocument,
} from "@/lib/practice-documents";

const BUCKET = "practice-documents";
const QUERY_KEY = ["practice-documents"];
const MAX_FILE_BYTES = 20 * 1024 * 1024;

const STATUS_STYLE: Record<DocStatus, string> = {
  pendente: "bg-muted text-muted-foreground border-border",
  rascunho: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950 dark:text-sky-300",
  em_dia:
    "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300",
  revisar: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-300",
  vencido: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300",
};

async function loadDocuments() {
  const { data, error } = await supabase
    .from("practice_documents")
    .select(
      "id, doc_key, title, version, content, file_path, file_name, approved_by, approved_on, review_due, created_at, updated_at",
    )
    .order("version", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as PracticeDocument[];
}

/** Abre o anexo por link assinado de 5 minutos. A janela abre antes do await, senão o celular bloqueia. */
async function openFile(path: string) {
  const win = window.open("", "_blank");
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) {
    win?.close();
    toast.error("Não foi possível abrir o arquivo.");
    return;
  }
  if (win) win.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

type Entry = {
  key: string;
  title: string;
  template: DocTemplate | null;
  versions: PracticeDocument[];
};

/** Rotinas e Boas Práticas: SDBPF da RDC 1.002/2025 (arts. 110 a 113). */
/** readOnly: perfil equipe (só lê versões aprovadas; RH fica de fora, pela RLS e aqui). */
export function PracticeDocuments({ readOnly = false }: { readOnly?: boolean }) {
  const today = toISODate(new Date());
  const { data = [], isLoading, error } = useQuery({ queryKey: QUERY_KEY, queryFn: loadDocuments });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [extraKeys, setExtraKeys] = useState<Record<string, string>>({});

  const entries = useMemo<Entry[]>(() => {
    const byKey = new Map<string, PracticeDocument[]>();
    for (const d of data) byKey.set(d.doc_key, [...(byKey.get(d.doc_key) ?? []), d]);
    const list: Entry[] = DOC_TEMPLATES.filter((t) => !readOnly || t.key !== "rh").map((t) => ({
      key: t.key,
      title: t.title,
      template: t,
      versions: byKey.get(t.key) ?? [],
    }));
    const extras = new Map(Object.entries(extraKeys));
    for (const [key, versions] of byKey)
      if (!TEMPLATE_BY_KEY.has(key)) extras.set(key, versions[0].title);
    for (const [key, title] of extras)
      list.push({ key, title, template: null, versions: byKey.get(key) ?? [] });
    return list;
  }, [data, extraKeys, readOnly]);

  const counts = useMemo(() => {
    const c: Record<DocStatus, number> = {
      pendente: 0,
      rascunho: 0,
      em_dia: 0,
      revisar: 0,
      vencido: 0,
    };
    for (const e of entries) c[docStatus(e.versions, today)]++;
    return c;
  }, [entries, today]);

  const open = entries.find((e) => e.key === openKey) ?? null;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-border bg-card shadow-petal p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-6 w-6 text-primary shrink-0 mt-0.5" aria-hidden />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">Rotinas e Boas Práticas</h2>
            <p className="text-sm text-muted-foreground max-w-3xl">
              Série de Documentos de Boas Práticas de Funcionamento exigida pela RDC Anvisa
              1.002/2025 (arts. 110 a 113). Cada documento precisa estar aprovado pelo responsável
              legal e ser revisado no máximo a cada 2 anos. É a pasta que a vigilância sanitária
              pede para ver.
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label="Resumo da situação dos documentos">
          {(Object.keys(STATUS_LABEL) as DocStatus[]).map((s) => (
            <li
              key={s}
              className={cn("px-3 py-1 rounded-full text-xs font-semibold border", STATUS_STYLE[s])}
            >
              {STATUS_LABEL[s]}: {counts[s]}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-3xl border border-border bg-card shadow-petal divide-y divide-border overflow-hidden">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Carregando documentos…</p>
        ) : error ? (
          <p role="alert" className="p-8 text-center text-sm text-rose-700">
            Não foi possível carregar os documentos: {(error as Error).message}
          </p>
        ) : (
          entries.map((e) => {
            const status = docStatus(e.versions, today);
            const cur = currentVersion(e.versions);
            return (
              <button
                key={e.key}
                type="button"
                onClick={() => setOpenKey(e.key)}
                className="w-full text-left p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-accent/40 focus-visible:bg-accent/40 cursor-pointer transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {e.template ? e.template.ref : "Outros documentos (art. 113 XVII)"}
                    {e.template?.when ? ` · ${e.template.when}` : ""}
                  </div>
                  <div className="text-sm font-bold text-foreground">{e.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {cur
                      ? `Versão ${cur.version}, aprovada em ${formatDateBR(cur.approved_on!)} · revisar até ${formatDateBR(cur.review_due!)}`
                      : "Nenhuma versão aprovada"}
                    {cur?.file_path ? " · com anexo" : ""}
                  </div>
                </div>
                <span
                  className={cn(
                    "self-start sm:self-center shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                    STATUS_STYLE[status],
                  )}
                >
                  {STATUS_LABEL[status]}
                </span>
              </button>
            );
          })
        )}
      </div>

      {!readOnly && (
        <form
          className="rounded-3xl border border-dashed border-border bg-card p-4 px-5 flex flex-col sm:flex-row gap-2 sm:items-end"
          onSubmit={(ev) => {
            ev.preventDefault();
            const title = newTitle.trim();
            if (title.length < 3) return;
            const key = customDocKey(title);
            if (entries.some((x) => x.key === key)) {
              toast.error("Já existe um documento com esse nome.");
              return;
            }
            setExtraKeys((m) => ({ ...m, [key]: title }));
            setNewTitle("");
            setOpenKey(key);
          }}
        >
          <label className="flex-1 space-y-1 text-xs font-semibold text-foreground">
            Outro documento (licença, alvará, POP extra…)
            <input
              value={newTitle}
              onChange={(ev) => setNewTitle(ev.target.value)}
              maxLength={120}
              placeholder="Ex.: Licença sanitária"
              className="w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={newTitle.trim().length < 3}
            className="min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden /> Adicionar
          </button>
        </form>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenKey(null)}>
        <DialogContent className="max-w-3xl">
          {open && <DocumentEditor key={open.key} entry={open} today={today} readOnly={readOnly} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DocumentEditor({
  entry,
  today,
  readOnly,
}: {
  entry: Entry;
  today: string;
  readOnly: boolean;
}) {
  const queryClient = useQueryClient();
  const cur = currentVersion(entry.versions);
  const draft = draftOf(entry.versions);
  const history = entry.versions.filter((v) => v.approved_on);
  const [editing, setEditing] = useState(!readOnly && (!cur || !!draft));
  const [content, setContent] = useState(
    draft?.content ?? cur?.content ?? (entry.template ? draftSkeleton(entry.template) : ""),
  );
  const [file, setFile] = useState<File | null>(null);
  const [approvedBy, setApprovedBy] = useState("");
  const [approvedOn, setApprovedOn] = useState(today);
  const [approving, setApproving] = useState(false);

  const save = useMutation({
    mutationFn: async (approve: boolean) => {
      let file_path = draft?.file_path ?? null;
      let file_name = draft?.file_name ?? null;
      if (file) {
        const path = storagePath(entry.key, file.name, crypto.randomUUID());
        const up = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { contentType: attachmentType(file.name, file.type) });
        if (up.error) throw new Error(`Anexo não enviado: ${up.error.message}`);
        file_path = path;
        file_name = file.name;
      }
      const fields = {
        content,
        file_path,
        file_name,
        ...(approve ? { approved_by: approvedBy.trim(), approved_on: approvedOn } : {}),
      };
      const { error } = draft
        ? await supabase.from("practice_documents").update(fields).eq("id", draft.id)
        : await supabase.from("practice_documents").insert({
            ...fields,
            doc_key: entry.key,
            title: entry.title,
            version: nextVersion(entry.versions),
          });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, approve) => {
      toast.success(approve ? "Versão aprovada." : "Rascunho salvo.");
      setFile(null);
      setApproving(false);
      if (approve) setEditing(false);
      return queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const discard = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("practice_documents").delete().eq("id", draft!.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Rascunho descartado.");
      setContent(cur?.content ?? "");
      setEditing(!cur);
      return queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const busy = save.isPending || discard.isPending;
  const canApprove = approvedBy.trim().length >= 3 && !!approvedOn && approvedOn <= today;
  const attachment = file?.name ?? draft?.file_name;

  return (
    <div className="space-y-5">
      <DialogHeader>
        <DialogTitle className="pr-6">{entry.title}</DialogTitle>
        <DialogDescription>
          {entry.template ? entry.template.ref : "Outros documentos exigidos (art. 113 XVII)"}
          {cur
            ? ` · versão vigente ${cur.version}, aprovada em ${formatDateBR(cur.approved_on!)} por ${cur.approved_by}, revisar até ${formatDateBR(cur.review_due!)}`
            : " · ainda sem versão aprovada"}
        </DialogDescription>
      </DialogHeader>

      {entry.template && (
        <details className="rounded-2xl border border-border bg-muted/40 p-4 text-sm" open={!cur}>
          <summary className="font-semibold cursor-pointer">
            Roteiro: o que a RDC pede neste documento
          </summary>
          <ul className="mt-3 space-y-2">
            {entry.template.sections.map((s) => (
              <li key={s.title}>
                <span className="font-semibold text-foreground">{s.title}:</span>{" "}
                <span className="text-muted-foreground">{s.hint}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {editing ? (
        <div className="space-y-4">
          <label className="block space-y-1 text-xs font-semibold text-foreground">
            Texto do documento {draft ? `(rascunho da versão ${draft.version})` : ""}
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={14}
              className="w-full rounded-xl border border-border bg-background p-3 text-sm font-normal leading-relaxed"
            />
          </label>

          <div className="space-y-1 text-xs">
            <label className="font-semibold text-foreground flex items-center gap-1.5">
              <Paperclip className="h-3.5 w-3.5" aria-hidden />
              Anexo (PDF assinado ou foto, até 20 MB)
              <input
                type="file"
                accept="application/pdf,image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  if (f && f.size > MAX_FILE_BYTES) {
                    toast.error("Arquivo maior que 20 MB.");
                    return;
                  }
                  setFile(f);
                }}
              />
              <span className="ml-1 min-h-9 px-3 py-1.5 rounded-full border border-border bg-background hover:bg-accent/60 cursor-pointer font-semibold">
                {attachment ? "Trocar arquivo" : "Escolher arquivo"}
              </span>
            </label>
            <p className="text-muted-foreground">
              {attachment
                ? `Anexo: ${attachment}${file ? " (será enviado ao salvar)" : ""}`
                : "Para cumprir o art. 111 III, anexe a versão assinada pelo responsável legal."}
            </p>
          </div>

          {approving ? (
            <fieldset className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3">
              <legend className="px-1 text-xs font-bold text-primary">
                Aprovação (art. 111 III)
              </legend>
              <p className="text-xs text-muted-foreground">
                Depois de aprovada, a versão não pode ser alterada nem apagada. Mudanças viram uma
                nova versão.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-semibold text-foreground">
                  Responsável legal que aprovou
                  <input
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    maxLength={200}
                    autoComplete="name"
                    className="w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-foreground">
                  Data da aprovação
                  <input
                    type="date"
                    value={approvedOn}
                    max={today}
                    onChange={(e) => setApprovedOn(e.target.value)}
                    className="w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canApprove || busy}
                  onClick={() => save.mutate(true)}
                  className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {save.isPending ? "Aprovando…" : "Confirmar aprovação"}
                </button>
                <button
                  type="button"
                  onClick={() => setApproving(false)}
                  className="min-h-11 px-5 rounded-full border border-border bg-background text-sm font-semibold cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            </fieldset>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => save.mutate(false)}
                className="min-h-11 px-5 rounded-full border border-border bg-background text-sm font-semibold hover:bg-accent/60 disabled:opacity-50 cursor-pointer"
              >
                {save.isPending ? "Salvando…" : "Salvar rascunho"}
              </button>
              <button
                type="button"
                disabled={busy || !content.trim()}
                onClick={() => setApproving(true)}
                className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                Aprovar versão
              </button>
              {draft && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => discard.mutate()}
                  className="min-h-11 px-5 rounded-full text-sm font-semibold text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950 disabled:opacity-50 cursor-pointer"
                >
                  Descartar rascunho
                </button>
              )}
              {!draft && cur && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setContent(cur.content);
                    setFile(null);
                  }}
                  className="min-h-11 px-5 rounded-full text-sm font-semibold text-muted-foreground hover:bg-accent/60 cursor-pointer"
                >
                  Cancelar revisão
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        cur && (
          <div className="space-y-3">
            <VersionBody doc={cur} />
            {!readOnly && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold cursor-pointer"
              >
                Criar revisão (versão {nextVersion(entry.versions)})
              </button>
            )}
          </div>
        )
      )}

      {history.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Histórico de versões aprovadas
          </h3>
          <ul className="space-y-2">
            {history.map((v) => (
              <li key={v.id}>
                <details className="rounded-2xl border border-border p-3 text-sm">
                  <summary className="cursor-pointer font-semibold">
                    Versão {v.version} · aprovada em {formatDateBR(v.approved_on!)} por{" "}
                    {v.approved_by}
                    {v.id === cur?.id ? " · vigente" : ""}
                  </summary>
                  <div className="mt-3">
                    <VersionBody doc={v} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function VersionBody({ doc }: { doc: PracticeDocument }) {
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
        {doc.content || <span className="text-muted-foreground">Sem texto.</span>}
      </div>
      {doc.file_path && (
        <button
          type="button"
          onClick={() => openFile(doc.file_path!)}
          className="min-h-10 px-4 rounded-full border border-border bg-background text-xs font-semibold hover:bg-accent/60 flex items-center gap-1.5 cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden /> Abrir anexo ({doc.file_name})
        </button>
      )}
    </div>
  );
}
