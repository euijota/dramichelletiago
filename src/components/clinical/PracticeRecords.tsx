import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileText } from "lucide-react";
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
import { fetchAll } from "@/lib/fetch-all";
import { formatDateBR } from "@/lib/practice-documents";
import {
  BOOK_BY_ID,
  RESULTADOS,
  compareLogs,
  comparisonText,
  deadlineState,
  formatField,
  nextWeeklyTest,
  notificationStatus,
  parseAutoclaveLog,
  valid,
  visibleBooks,
  type AutoclaveLog,
  type Book,
  type PracticeProfile,
  type PracticeRecord,
} from "@/lib/practice-records";
import { cn } from "@/lib/utils";

export const RECORDS_KEY = ["practice-records"];
export const SETTINGS_KEY = ["practice-settings"];
export const DEADLINES_KEY = ["practice-deadlines"];
const BUCKET = "practice-documents";
const COLS =
  "id, kind, book, occurred_on, lote, data, file_path, imported_from, created_at, created_by_name, annulled_at, annulled_by_name, annul_reason";
const MAX_TEXT_FILE = 256 * 1024;

export const inputClass =
  "w-full min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal";
export const labelClass = "block space-y-1 text-xs font-semibold text-foreground";
export const primaryBtn =
  "min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 cursor-pointer";
export const ghostBtn =
  "min-h-10 px-4 rounded-full border border-border bg-background text-xs font-semibold hover:bg-accent/60 disabled:opacity-50 cursor-pointer";
export const cardClass = "rounded-3xl border border-border bg-card shadow-petal p-5 sm:p-6";

const TONE: Record<string, string> = {
  ok: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300",
  warn: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-300",
  bad: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300",
  none: "bg-muted text-muted-foreground border-border",
};

export function Badge({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
        TONE[tone],
      )}
    >
      {children}
    </span>
  );
}

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso),
  );

// ponytail: carrega os últimos 400 dias (cobre teste semanal, notificação e comparação do log).
// O histórico de 5 anos fica no banco; o relatório da Fase 3 consulta por período.
async function loadRecords() {
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
  return fetchAll<PracticeRecord>(
    (from, to) =>
      supabase
        .from("practice_records")
        .select(COLS)
        .gte("occurred_on", since)
        .order("occurred_on", { ascending: false })
        .order("id")
        .range(from, to) as unknown as PromiseLike<{
        data: PracticeRecord[] | null;
        error: unknown;
      }>,
  );
}

export async function loadProfile(): Promise<PracticeProfile> {
  const { data, error } = await supabase.from("practice_settings").select("profile").maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.profile ?? {}) as PracticeProfile;
}

export async function loadDeadlines() {
  const { data, error } = await supabase
    .from("practice_deadlines")
    .select("id, name, due_on")
    .order("due_on", { ascending: true, nullsFirst: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function readTextFile(file: File) {
  if (file.size > MAX_TEXT_FILE) throw new Error("Arquivo maior que 256 KB.");
  const text = await file.text();
  // Caracteres de controle = arquivo binário, não o texto do pen-drive.
  // eslint-disable-next-line no-control-regex
  const bad = (text.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F�]/g) ?? []).length;
  if (!text.trim() || bad > Math.max(10, text.length * 0.02))
    throw new Error("Este arquivo não parece texto legível. Guarde o original do pen-drive.");
  return text;
}

async function uploadText(folder: string, text: string) {
  const path = `registros/${folder}/${crypto.randomUUID()}.txt`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, new Blob([text], { type: "text/plain" }), { contentType: "text/plain" });
  if (error) throw new Error(`Arquivo não enviado: ${error.message}`);
  return path;
}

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

type Tab = "cargas" | "livros" | "log" | "validades";
const TABS: { id: Tab; label: string }[] = [
  { id: "cargas", label: "Cargas da autoclave" },
  { id: "livros", label: "Livros de registro" },
  { id: "log", label: "Log da autoclave" },
  { id: "validades", label: "Validades" },
];

/** Registros da RDC 1.002/2025: lançar é da equipe e da Dra.; anular é só da Dra. */
export function PracticeRecords({ isAdmin, userName }: { isAdmin: boolean; userName: string }) {
  const today = toISODate(new Date());
  const [tab, setTab] = useState<Tab>("cargas");
  const records = useQuery({ queryKey: RECORDS_KEY, queryFn: loadRecords });
  const profile = useQuery({ queryKey: SETTINGS_KEY, queryFn: loadProfile });
  const deadlines = useQuery({ queryKey: DEADLINES_KEY, queryFn: loadDeadlines });
  const [annulling, setAnnulling] = useState<PracticeRecord | null>(null);
  const rs = records.data ?? [];
  const p = profile.data ?? {};

  const weekly = nextWeeklyTest(rs);
  const notif = notificationStatus(rs, today);
  const dueSoon = (deadlines.data ?? []).filter((d) => {
    const t = deadlineState(d.due_on, today).tone;
    return t === "bad" || t === "warn";
  });

  if (records.isLoading || profile.isLoading)
    return <p className="p-8 text-center text-sm text-muted-foreground">Carregando registros…</p>;
  if (records.error || profile.error)
    return (
      <p role="alert" className="p-8 text-center text-sm text-rose-700">
        Não foi possível carregar os registros:{" "}
        {((records.error || profile.error) as Error).message}
      </p>
    );

  const weeklyState = weekly ? deadlineState(weekly, today) : null;

  return (
    <div className="space-y-5">
      <ul className="grid gap-3 sm:grid-cols-3" aria-label="Avisos">
        <Alert
          tone={!weeklyState ? "bad" : weeklyState.tone === "ok" ? "ok" : weeklyState.tone}
          title="Teste semanal da autoclave (art. 89)"
          text={
            weekly
              ? `Próximo até ${formatDateBR(weekly)}: ${weeklyState!.text.toLowerCase()}.`
              : "Nenhuma carga aprovada com indicador biológico registrada."
          }
        />
        <Alert
          tone={notif.state === "registrada" ? "ok" : notif.state === "atrasada" ? "bad" : "warn"}
          title={`Notificação de eventos adversos de ${notif.competencia.slice(5)}/${notif.competencia.slice(0, 4)}`}
          text={
            notif.state === "registrada"
              ? "Registrada."
              : notif.state === "atrasada"
                ? `Atrasada: o prazo era ${formatDateBR(notif.deadline)} (art. 120).`
                : `Pendente, prazo até ${formatDateBR(notif.deadline)} (15º dia útil).`
          }
        />
        <Alert
          tone={dueSoon.length ? "warn" : "ok"}
          title="Validades"
          text={
            dueSoon.length
              ? `${dueSoon.length} vencida(s) ou vencendo em 30 dias: ${dueSoon.map((d) => d.name).join(", ")}.`
              : "Nenhuma vencendo nos próximos 30 dias."
          }
        />
      </ul>

      <div
        role="tablist"
        aria-label="Tipo de registro"
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-10 px-4 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer",
              tab === t.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-accent/60",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "cargas" && (
        <Cargas
          records={rs}
          profile={p}
          userName={userName}
          isAdmin={isAdmin}
          onAnnul={setAnnulling}
        />
      )}
      {tab === "livros" && (
        <Livros
          records={rs}
          profile={p}
          userName={userName}
          isAdmin={isAdmin}
          onAnnul={setAnnulling}
        />
      )}
      {tab === "log" && <Logs records={rs} isAdmin={isAdmin} onAnnul={setAnnulling} />}
      {tab === "validades" && (
        <Validades
          deadlines={deadlines.data ?? []}
          weekly={weekly}
          today={today}
          isAdmin={isAdmin}
        />
      )}

      <AnnulDialog record={annulling} onClose={() => setAnnulling(null)} />
    </div>
  );
}

function Alert({ tone, title, text }: { tone: string; title: string; text: string }) {
  const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
  return (
    <li className={cn("rounded-2xl border p-4 text-xs space-y-1", TONE[tone])}>
      <p className="font-bold flex items-center gap-1.5">
        <Icon className="h-4 w-4 shrink-0" aria-hidden /> {title}
      </p>
      <p>{text}</p>
    </li>
  );
}

function useInsertRecord(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: {
      kind: PracticeRecord["kind"];
      book?: string | null;
      occurred_on: string;
      lote?: string | null;
      data: Record<string, unknown>;
      file_path?: string | null;
    }) => {
      const { error } = await supabase.from("practice_records").insert(row as never);
      if (error) {
        if (error.code === "23505")
          throw new Error("Este lote já existe (mesmo anulado, não pode ser reutilizado).");
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      toast.success("Registro salvo.");
      onDone?.();
      return qc.invalidateQueries({ queryKey: RECORDS_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

function AnnulCell({
  r,
  isAdmin,
  onAnnul,
}: {
  r: PracticeRecord;
  isAdmin: boolean;
  onAnnul: (r: PracticeRecord) => void;
}) {
  if (r.annulled_at)
    return (
      <div className="space-y-0.5">
        <Badge tone="none">Anulado</Badge>
        <p className="text-[11px] text-muted-foreground">
          {dateTime(r.annulled_at)} por {r.annulled_by_name}: {r.annul_reason}
        </p>
      </div>
    );
  return isAdmin ? (
    <button
      type="button"
      onClick={() => onAnnul(r)}
      className="min-h-9 px-3 rounded-full text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950 cursor-pointer"
    >
      Anular
    </button>
  ) : (
    <Badge tone="ok">Válido</Badge>
  );
}

function RecordMeta({ r }: { r: PracticeRecord }) {
  return (
    <p className="text-[11px] text-muted-foreground">
      Lançado em {dateTime(r.created_at)} por {r.created_by_name ?? "-"}
      {r.imported_from ? " (importado do Kit RDC v13)" : ""}
    </p>
  );
}

// ---------- Cargas ----------

function Cargas({
  records,
  profile,
  userName,
  isAdmin,
  onAnnul,
}: {
  records: PracticeRecord[];
  profile: PracticeProfile;
  userName: string;
  isAdmin: boolean;
  onAnnul: (r: PracticeRecord) => void;
}) {
  const cargas = records.filter((r) => r.kind === "carga");
  const lastEquip = String(cargas[0]?.data.equip ?? "");
  const blank = () => ({
    data: toISODate(new Date()),
    lote: "",
    equip: lastEquip,
    resultado: "Aprovado",
    ib: false,
    bd: "Aprovado",
    pacotes: "",
    operador: userName,
    parametros: "",
  });
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const set = (k: string, v: unknown) => setForm((s) => ({ ...s, [k]: v }));
  // Próxima carga: mesmo equipamento e operador, o resto em branco.
  const insert = useInsertRecord(() => {
    setForm((s) => ({ ...blank(), equip: s.equip, operador: s.operador }));
    setFile(null);
  });
  const vacuo = profile.vacuo === "sim";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (cargas.some((c) => c.lote?.trim().toLowerCase() === form.lote.trim().toLowerCase())) {
      toast.error(`Já existe uma carga com o lote ${form.lote}. O lote precisa ser único.`);
      return;
    }
    let file_path: string | null = null;
    try {
      if (file) file_path = await uploadText("ciclos", file.text);
    } catch (err) {
      toast.error((err as Error).message);
      return;
    }
    insert.mutate({
      kind: "carga",
      occurred_on: form.data,
      lote: form.lote.trim(),
      file_path,
      data: {
        equip: form.equip.trim(),
        resultado: form.resultado,
        ib: form.ib,
        bd: vacuo ? form.bd : "",
        pacotes: form.pacotes.trim(),
        operador: form.operador.trim(),
        parametros: form.parametros.trim(),
        arquivoNome: file?.name ?? "",
      },
    });
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className={cn(cardClass, "space-y-4")}>
        <div>
          <h3 className="text-sm font-bold text-foreground">Registrar carga (arts. 88 a 92)</h3>
          <p className="text-xs text-muted-foreground">
            Cada ciclo com lote único. Os registros ficam guardados por 5 anos e não podem ser
            editados: se errar, peça à Dra. para anular e lance de novo.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>
            Data do ciclo
            <input
              type="date"
              required
              value={form.data}
              max={toISODate(new Date())}
              onChange={(e) => set("data", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Lote da carga
            <input
              required
              maxLength={60}
              value={form.lote}
              onChange={(e) => set("lote", e.target.value)}
              className={inputClass}
              placeholder="Ex.: 2026-12-17-01"
            />
          </label>
          <label className={labelClass}>
            Equipamento
            <input
              required
              maxLength={120}
              value={form.equip}
              onChange={(e) => set("equip", e.target.value)}
              className={inputClass}
              placeholder="Ex.: autoclave, nº de série"
            />
          </label>
          <label className={labelClass}>
            Resultado do pacote teste
            <select
              value={form.resultado}
              onChange={(e) => set("resultado", e.target.value)}
              className={inputClass}
            >
              {RESULTADOS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          {vacuo && (
            <label className={labelClass}>
              Bowie & Dick (1º ciclo do dia, art. 88)
              <select
                value={form.bd}
                onChange={(e) => set("bd", e.target.value)}
                className={inputClass}
              >
                <option value="">Não se aplica a este ciclo</option>
                <option>Aprovado</option>
                <option>Reprovado</option>
              </select>
            </label>
          )}
          <label className={labelClass}>
            Operador
            <input
              required
              maxLength={120}
              value={form.operador}
              onChange={(e) => set("operador", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className={cn(labelClass, "sm:col-span-2 lg:col-span-3")}>
            Parâmetros do ciclo (tempo, temperatura e pressão)
            <input
              required
              maxLength={300}
              value={form.parametros}
              onChange={(e) => set("parametros", e.target.value)}
              className={inputClass}
              placeholder="Ex.: 134 °C, 2,1 bar, 4 min"
            />
          </label>
          <label className={cn(labelClass, "sm:col-span-2 lg:col-span-3")}>
            Relação dos pacotes
            <textarea
              required
              maxLength={2000}
              rows={2}
              value={form.pacotes}
              onChange={(e) => set("pacotes", e.target.value)}
              className={cn(inputClass, "py-2")}
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={form.ib}
            onChange={(e) => set("ib", e.target.checked)}
            className="h-5 w-5"
          />
          Pacote teste com indicador biológico (teste semanal, art. 89)
        </label>
        <div className="space-y-1 text-xs">
          <label className="font-semibold text-foreground">
            Arquivo do ciclo (opcional, texto do pen-drive até 256 KB)
            <input
              type="file"
              accept=".txt,.log,.csv,text/plain"
              className="mt-1 block text-xs"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return setFile(null);
                try {
                  setFile({ name: f.name, text: await readTextFile(f) });
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            />
          </label>
          {file && <p className="text-muted-foreground">Pronto para anexar: {file.name}</p>}
        </div>
        <button type="submit" disabled={insert.isPending} className={primaryBtn}>
          {insert.isPending ? "Salvando…" : "Salvar carga"}
        </button>
      </form>

      <div className={cn(cardClass, "p-0 sm:p-0 overflow-hidden")}>
        <h3 className="px-5 pt-5 text-sm font-bold text-foreground">
          Cargas registradas ({cargas.filter(valid).length} válidas
          {cargas.some((c) => !valid(c))
            ? `, ${cargas.filter((c) => !valid(c)).length} anulada(s)`
            : ""}
          )
        </h3>
        {cargas.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nenhuma carga registrada ainda.</p>
        ) : (
          <ul className="divide-y divide-border mt-3">
            {cargas.map((c) => (
              <li
                key={c.id}
                className={cn(
                  "p-4 px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs",
                  !valid(c) && "opacity-70",
                )}
              >
                <div className="space-y-1 min-w-0">
                  <p
                    className={cn("text-sm font-bold text-foreground", !valid(c) && "line-through")}
                  >
                    Lote {c.lote} · {formatDateBR(c.occurred_on)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone={c.data.resultado === "Aprovado" ? "ok" : "bad"}>
                      {String(c.data.resultado)}
                    </Badge>
                    {c.data.ib === true && <Badge tone="ok">Indicador biológico</Badge>}
                    {c.data.bd ? (
                      <Badge tone={c.data.bd === "Aprovado" ? "ok" : "bad"}>
                        B&D {String(c.data.bd)}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground">
                    {String(c.data.equip)} · Operador: {String(c.data.operador)} ·{" "}
                    {String(c.data.parametros || "-")}
                  </p>
                  <p className="text-muted-foreground">Pacotes: {String(c.data.pacotes || "-")}</p>
                  {c.file_path && (
                    <button
                      type="button"
                      onClick={() => openFile(c.file_path!)}
                      className="text-primary font-semibold underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden />{" "}
                      {String(c.data.arquivoNome || "Arquivo do ciclo")}
                    </button>
                  )}
                  <RecordMeta r={c} />
                </div>
                <AnnulCell r={c} isAdmin={isAdmin} onAnnul={onAnnul} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- Livros ----------

function Livros({
  records,
  profile,
  userName,
  isAdmin,
  onAnnul,
}: {
  records: PracticeRecord[];
  profile: PracticeProfile;
  userName: string;
  isAdmin: boolean;
  onAnnul: (r: PracticeRecord) => void;
}) {
  const books = visibleBooks(profile);
  const [bookId, setBookId] = useState(books[0].id);
  const book = BOOK_BY_ID.get(bookId) ?? books[0];
  const entries = records.filter((r) => r.kind === "livro" && r.book === book.id);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of records)
      if (r.kind === "livro" && valid(r)) m.set(r.book!, (m.get(r.book!) ?? 0) + 1);
    return m;
  }, [records]);

  return (
    <div className="space-y-5">
      <div className={cn(cardClass, "space-y-4")}>
        <label className={labelClass}>
          Livro
          <select
            value={book.id}
            onChange={(e) => setBookId(e.target.value)}
            className={inputClass}
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
                {counts.get(b.id) ? ` (${counts.get(b.id)})` : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          RDC {book.ref}.{book.hint ? ` ${book.hint}` : ""}
        </p>
        <BookForm key={book.id} book={book} userName={userName} />
      </div>

      <div className={cn(cardClass, "p-0 sm:p-0 overflow-hidden")}>
        <h3 className="px-5 pt-5 text-sm font-bold text-foreground">Registros: {book.title}</h3>
        {entries.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nenhum registro neste livro ainda.</p>
        ) : (
          <ul className="divide-y divide-border mt-3">
            {entries.map((r) => (
              <li
                key={r.id}
                className={cn(
                  "p-4 px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs",
                  !valid(r) && "opacity-70",
                )}
              >
                <dl
                  className={cn(
                    "grid gap-x-4 gap-y-0.5 sm:grid-cols-2 min-w-0",
                    !valid(r) && "line-through",
                  )}
                >
                  {book.fields.map((fld) => (
                    <div key={fld.key} className="flex gap-1 min-w-0">
                      <dt className="text-muted-foreground shrink-0">{fld.label}:</dt>
                      <dd className="font-semibold text-foreground break-words min-w-0">
                        {formatField(fld, r.data[fld.key])}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="space-y-1 shrink-0">
                  <AnnulCell r={r} isAdmin={isAdmin} onAnnul={onAnnul} />
                  <RecordMeta r={r} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function BookForm({ book, userName }: { book: Book; userName: string }) {
  const initial = () =>
    Object.fromEntries(
      book.fields.map((fld) => [
        fld.key,
        fld.key === "data"
          ? toISODate(new Date())
          : fld.type === "select"
            ? fld.options![0]
            : fld.key === "responsavel"
              ? userName
              : "",
      ]),
    ) as Record<string, string>;
  const [values, setValues] = useState(initial);
  const insert = useInsertRecord(() => setValues(initial()));

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
        const occurred =
          data.data || (data.competencia ? `${data.competencia}-01` : toISODate(new Date()));
        insert.mutate({ kind: "livro", book: book.id, occurred_on: occurred, data });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {book.fields.map((fld) => {
          const common = {
            required: fld.required,
            value: values[fld.key] ?? "",
            onChange: (
              e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
            ) => setValues((s) => ({ ...s, [fld.key]: e.target.value })),
            className: inputClass,
          };
          return (
            <label
              key={fld.key}
              className={cn(labelClass, fld.type === "textarea" && "sm:col-span-2")}
            >
              {fld.label}
              {fld.required ? "" : " (opcional)"}
              {fld.type === "select" ? (
                <select {...common}>
                  {fld.options!.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : fld.type === "textarea" ? (
                <textarea
                  {...common}
                  rows={3}
                  maxLength={2000}
                  className={cn(inputClass, "py-2")}
                />
              ) : (
                <input
                  {...common}
                  type={fld.type}
                  maxLength={fld.type === "text" ? 300 : undefined}
                  min={fld.type === "number" ? 1 : undefined}
                  placeholder={fld.placeholder}
                />
              )}
            </label>
          );
        })}
      </div>
      <button type="submit" disabled={insert.isPending} className={primaryBtn}>
        {insert.isPending ? "Salvando…" : "Salvar registro"}
      </button>
    </form>
  );
}

// ---------- Log da autoclave ----------

function Logs({
  records,
  isAdmin,
  onAnnul,
}: {
  records: PracticeRecord[];
  isAdmin: boolean;
  onAnnul: (r: PracticeRecord) => void;
}) {
  const logs = records.filter((r) => r.kind === "log");
  const latest = logs.find(valid);
  const comparison = compareLogs(records);
  const insert = useInsertRecord();
  const [busy, setBusy] = useState(false);
  const summary = latest?.data as unknown as (AutoclaveLog & { nome: string }) | undefined;

  async function importLog(file: File) {
    setBusy(true);
    try {
      const text = await readTextFile(file);
      const parsed = parseAutoclaveLog(text);
      if (!parsed)
        throw new Error(
          `${file.name} não está no formato esperado (6 colunas de números por linha).`,
        );
      const file_path = await uploadText("logs", text);
      await insert.mutateAsync({
        kind: "log",
        occurred_on: toISODate(new Date()),
        file_path,
        data: { ...parsed, nome: file.name },
      });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className={cn(cardClass, "space-y-3")}>
        <h3 className="text-sm font-bold text-foreground">Importar o log do pen-drive</h3>
        <p className="text-xs text-muted-foreground">
          O arquivo da autoclave (ex.: ACT_LOG.TXT) mostra o contador de ciclos. Importe em dias
          diferentes para comparar os ciclos novos com as cargas registradas. O log não tem data,
          temperatura nem pressão: é evidência complementar, não substitui o registro da carga.
        </p>
        <label className="text-xs font-semibold text-foreground">
          Arquivo do log
          <input
            type="file"
            accept=".txt,.log,text/plain"
            disabled={busy}
            className="mt-1 block text-xs"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importLog(f);
            }}
          />
        </label>
        {busy && <p className="text-xs text-muted-foreground">Lendo o arquivo…</p>}
      </div>

      {summary && latest && (
        <div className={cn(cardClass, "space-y-4 text-sm")}>
          <p>
            <strong>Último log:</strong> {summary.nome}, importado em {dateTime(latest.created_at)}.{" "}
            <strong>{summary.total}</strong> ciclos no contador (parciais:{" "}
            {summary.contadores?.join(" / ")}).
          </p>
          <p
            className={cn(
              "rounded-2xl border p-3 text-xs",
              TONE[
                comparison && !comparison.zerou && comparison.ciclos === comparison.cargas
                  ? "ok"
                  : "warn"
              ],
            )}
          >
            {comparison
              ? comparisonText(comparison)
              : "Importe o log de novo em outro dia para comparar os ciclos novos com as cargas registradas no período."}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Ciclos por código
              </h4>
              <table className="mt-2 w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="py-1">Código</th>
                    <th className="py-1">Ciclos</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(summary.porCodigo ?? {})
                    .sort((a, b) => Number(a[0]) - Number(b[0]))
                    .map(([k, v]) => (
                      <tr key={k} className="border-t border-border">
                        <td className="py-1">{k}</td>
                        <td className="py-1">{v}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <p className="mt-1 text-[11px] text-muted-foreground">
                O significado de cada código está no manual da autoclave.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Ciclos com alarme ({summary.alarmes?.length ?? 0})
              </h4>
              <ul className="mt-2 text-xs space-y-0.5 max-h-48 overflow-y-auto">
                {(summary.alarmes ?? []).map((a) => (
                  <li key={a.linha}>
                    Ciclo nº {a.ciclo}: código {a.codigo}, alarme {a.alarme}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Irregularidades no contador ({summary.irreg?.length ?? 0})
            </h4>
            <ul className="mt-2 list-disc pl-5 text-xs space-y-0.5">
              {(summary.irreg ?? []).map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className={cn(cardClass, "p-0 sm:p-0 overflow-hidden")}>
          <h3 className="px-5 pt-5 text-sm font-bold text-foreground">Logs importados</h3>
          <ul className="divide-y divide-border mt-3">
            {logs.map((l) => (
              <li
                key={l.id}
                className={cn(
                  "p-4 px-5 flex flex-col sm:flex-row justify-between gap-2 text-xs",
                  !valid(l) && "opacity-70",
                )}
              >
                <div className="space-y-0.5">
                  <p className={cn("font-bold text-sm", !valid(l) && "line-through")}>
                    {String(l.data.nome)} · total {String(l.data.total)}
                  </p>
                  {l.file_path && (
                    <button
                      type="button"
                      onClick={() => openFile(l.file_path!)}
                      className="text-primary font-semibold underline cursor-pointer"
                    >
                      Abrir arquivo original
                    </button>
                  )}
                  <RecordMeta r={l} />
                </div>
                <AnnulCell r={l} isAdmin={isAdmin} onAnnul={onAnnul} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------- Validades ----------

function Validades({
  deadlines,
  weekly,
  today,
  isAdmin,
}: {
  deadlines: { id: string; name: string; due_on: string | null }[];
  weekly: string | null;
  today: string;
  isAdmin: boolean;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: DEADLINES_KEY });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("practice_deadlines")
        .insert({ name: name.trim(), due_on: due || null });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setName("");
      setDue("");
      return refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: async (v: { id: string; due_on: string | null }) => {
      const { error } = await supabase
        .from("practice_deadlines")
        .update({ due_on: v.due_on })
        .eq("id", v.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("practice_deadlines").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const weeklyState = deadlineState(weekly, today);
  return (
    <div className="space-y-5">
      <ul className={cn(cardClass, "p-0 sm:p-0 divide-y divide-border overflow-hidden")}>
        <li className="p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold">
              Teste semanal da autoclave (indicador biológico + integrador)
            </p>
            <p className="text-xs text-muted-foreground">
              Calculado das cargas: última aprovada com IB + 7 dias (art. 89).
            </p>
          </div>
          <Badge tone={weekly ? weeklyState.tone : "bad"}>
            {weekly ? `${formatDateBR(weekly)} · ${weeklyState.text}` : "Sem teste registrado"}
          </Badge>
        </li>
        {deadlines.map((d) => {
          const st = deadlineState(d.due_on, today);
          return (
            <li
              key={d.id}
              className="p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <p className="font-semibold">{d.name}</p>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <input
                    type="date"
                    aria-label={`Vencimento de ${d.name}`}
                    defaultValue={d.due_on ?? ""}
                    onBlur={(e) =>
                      e.target.value !== (d.due_on ?? "") &&
                      update.mutate({ id: d.id, due_on: e.target.value || null })
                    }
                    className="min-h-10 rounded-xl border border-border bg-background px-2 text-xs"
                  />
                ) : (
                  <span className="text-xs">{d.due_on ? formatDateBR(d.due_on) : "-"}</span>
                )}
                <Badge tone={st.tone}>{st.text}</Badge>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => remove.mutate(d.id)}
                    className="min-h-9 px-3 rounded-full text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950 cursor-pointer"
                  >
                    Excluir
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {isAdmin && (
        <form
          className={cn(cardClass, "grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end")}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length >= 2) add.mutate();
          }}
        >
          <label className={labelClass}>
            Novo item de validade
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              placeholder="Ex.: Licença sanitária"
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Vencimento
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className={inputClass}
            />
          </label>
          <button
            type="submit"
            disabled={add.isPending || name.trim().length < 2}
            className={primaryBtn}
          >
            Adicionar
          </button>
        </form>
      )}
    </div>
  );
}

// ---------- Anulação ----------

function AnnulDialog({ record, onClose }: { record: PracticeRecord | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const annul = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("practice_records")
        .update({ annul_reason: reason.trim() })
        .eq("id", record!.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Registro anulado.");
      setReason("");
      onClose();
      return qc.invalidateQueries({ queryKey: RECORDS_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const what =
    record?.kind === "carga"
      ? `a carga do lote ${record.lote}`
      : record?.kind === "log"
        ? `o log ${String(record.data.nome)}`
        : `este registro (${BOOK_BY_ID.get(record?.book ?? "")?.title ?? ""})`;

  return (
    <Dialog open={!!record} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Anular {what}</DialogTitle>
          <DialogDescription>
            O registro continua visível, marcado como anulado, com seu nome, a data e o motivo. Não
            dá para desfazer.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length >= 3) annul.mutate();
          }}
        >
          <label className={labelClass}>
            Motivo (obrigatório)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className={cn(inputClass, "py-2")}
            />
          </label>
          <button
            type="submit"
            disabled={annul.isPending || reason.trim().length < 3}
            className={cn(primaryBtn, "bg-rose-700")}
          >
            {annul.isPending ? "Anulando…" : "Anular registro"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
