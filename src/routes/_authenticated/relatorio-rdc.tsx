import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toISODate } from "@/lib/clinic";
import { fetchAll } from "@/lib/fetch-all";
import { loadPracticeAccess } from "@/lib/practice-access";
import {
  LIMINAR,
  ORDERED,
  STATUS_TEXT,
  checklistStats,
  effectiveStatus,
  isSuspended,
  type Answers,
  type ChecklistStatus,
} from "@/lib/practice-checklist";
import {
  DOC_TEMPLATES,
  STATUS_LABEL,
  TEMPLATE_BY_KEY,
  currentVersion,
  docStatus,
  formatDateBR,
  type PracticeDocument,
} from "@/lib/practice-documents";
import {
  BOOKS,
  comparisonText,
  deadlineState,
  formatField,
  nextWeeklyTest,
  valid,
  type AutoclaveLog,
  type LogComparison,
  type PracticeProfile,
  type PracticeRecord,
} from "@/lib/practice-records";

// Relatório para a vigilância sanitária (RDC 1.002/2025): identificação, checklist, documentos da
// SDBPF, validades e registros do período. Imprimir ou "Salvar como PDF" pelo navegador.

type Search = { de?: string; ate?: string };
const isoOk = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;

export const Route = createFileRoute("/_authenticated/relatorio-rdc")({
  validateSearch: (s: Record<string, unknown>): Search => ({ de: isoOk(s.de), ate: isoOk(s.ate) }),
  head: () => ({
    meta: [
      { title: "Relatório RDC 1.002/2025 — Rotinas e Boas Práticas" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Report,
});

const REC_COLS =
  "id, kind, book, occurred_on, lote, data, file_path, created_at, created_by_name, annulled_at, annulled_by_name, annul_reason";

async function loadReport(de?: string, ate?: string) {
  const [settings, checklist, documents, deadlines, records, logs, lastIb] = await Promise.all([
    supabase.from("practice_settings").select("profile").maybeSingle(),
    supabase.from("practice_checklist").select("item_id, status"),
    supabase
      .from("practice_documents")
      .select(
        "id, doc_key, title, version, approved_by, approved_on, review_due, file_path, file_name, content, created_at, updated_at",
      ),
    supabase
      .from("practice_deadlines")
      .select("id, name, due_on")
      .order("due_on", { nullsFirst: false }),
    fetchAll<PracticeRecord>(
      (from, to) =>
        supabase
          .from("practice_records")
          .select(REC_COLS)
          .gte("occurred_on", de ?? "1900-01-01")
          .lte("occurred_on", ate ?? "9999-12-31")
          .order("occurred_on")
          .order("id")
          .range(from, to) as unknown as PromiseLike<{
          data: PracticeRecord[] | null;
          error: unknown;
        }>,
    ),
    supabase
      .from("practice_records")
      .select(REC_COLS)
      .eq("kind", "log")
      .is("annulled_at", null)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2),
    // Teste semanal (art. 89): a última carga aprovada com IB até o fim do período, mesmo que antes do início.
    supabase
      .from("practice_records")
      .select(REC_COLS)
      .eq("kind", "carga")
      .is("annulled_at", null)
      .lte("occurred_on", ate ?? "9999-12-31")
      .filter("data->>resultado", "eq", "Aprovado")
      .filter("data->>ib", "eq", "true")
      .order("occurred_on", { ascending: false })
      .limit(1),
  ]);
  for (const r of [settings, checklist, documents, deadlines, logs, lastIb])
    if (r.error) throw new Error(r.error.message);

  // Comparação do log: as cargas entre os dois últimos logs, fora do período escolhido também.
  const lastLogs = (logs.data ?? []) as PracticeRecord[];
  let comparison: LogComparison | null = null;
  if (lastLogs.length === 2) {
    const [b, a] = lastLogs;
    const [ta, tb] = [Number(a.data.total), Number(b.data.total)];
    if (tb < ta) comparison = { de: a.occurred_on, ate: b.occurred_on, zerou: true };
    else {
      const { count, error } = await supabase
        .from("practice_records")
        .select("id", { count: "exact", head: true })
        .eq("kind", "carga")
        .is("annulled_at", null)
        .gt("occurred_on", a.occurred_on)
        .lte("occurred_on", b.occurred_on);
      if (error) throw new Error(error.message);
      comparison = {
        de: a.occurred_on,
        ate: b.occurred_on,
        zerou: false,
        ciclos: tb - ta,
        cargas: count ?? 0,
      };
    }
  }

  const { isAdmin } = await loadPracticeAccess();
  return {
    isAdmin,
    profile: (settings.data?.profile ?? {}) as PracticeProfile,
    answers: Object.fromEntries(
      (checklist.data ?? []).map((r) => [r.item_id, r.status as ChecklistStatus]),
    ) as Answers,
    documents: (documents.data ?? []) as PracticeDocument[],
    deadlines: deadlines.data ?? [],
    records,
    weekly: nextWeeklyTest((lastIb.data ?? []) as PracticeRecord[]),
    lastLog: lastLogs[0] ?? null,
    comparison,
  };
}

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso),
  );
const launched = (r: PracticeRecord) =>
  `${dateTime(r.created_at)}${r.created_by_name ? `, ${r.created_by_name}` : ""}`;
const annulText = (r: PracticeRecord) =>
  r.annulled_at
    ? `ANULADO em ${dateTime(r.annulled_at)} por ${r.annulled_by_name}: ${r.annul_reason}`
    : "Válido";

function Row({ k, v }: { k: string; v?: string | null }) {
  return (
    <tr>
      <th className="w-1/3">{k}</th>
      <td>{v || "-"}</td>
    </tr>
  );
}

function Report() {
  const { de, ate } = Route.useSearch();
  const today = toISODate(new Date());
  const q = useQuery({
    queryKey: ["practice-report", de, ate],
    queryFn: () => loadReport(de, ate),
  });

  if (q.isLoading) return <p className="p-8 text-center text-sm">Montando o relatório…</p>;
  if (q.error)
    return (
      <p role="alert" className="p-8 text-center text-sm text-rose-700">
        Não foi possível montar o relatório: {(q.error as Error).message}
      </p>
    );

  const {
    profile: p,
    answers,
    documents,
    deadlines,
    records,
    weekly,
    lastLog,
    comparison,
    isAdmin,
  } = q.data!;
  // Situação do teste semanal na data final do período: relatório de um período passado não pode
  // mostrar "vencido" contado até hoje.
  const refDate = ate && ate < today ? ate : today;
  const st = checklistStats(answers, p);
  const status = (id: number) => effectiveStatus(id, answers, p);
  const bads = ORDERED.filter((it) => status(it.id) === "bad" && !isSuspended(it.id, answers, p));
  const pend = ORDERED.filter((it) => !status(it.id) && !isSuspended(it.id, answers, p));
  const susp = ORDERED.filter((it) => isSuspended(it.id, answers, p));
  const cargas = records.filter((r) => r.kind === "carga");
  const nAnul = cargas.filter((c) => !valid(c)).length;
  const periodo =
    de || ate
      ? `${de ? formatDateBR(de) : "início"} a ${ate ? formatDateBR(ate) : "hoje"}`
      : "todos os registros";
  const licenca = deadlines.find((d) => /licen[çc]a sanit/i.test(d.name));
  const log = lastLog?.data as unknown as (AutoclaveLog & { nome: string }) | undefined;

  const byKey = new Map<string, PracticeDocument[]>();
  for (const d of documents) byKey.set(d.doc_key, [...(byKey.get(d.doc_key) ?? []), d]);
  // A equipe não lê RH (RLS): o item sai do relatório dela em vez de aparecer como pendente.
  const docKeys = [
    ...DOC_TEMPLATES.map((t) => t.key).filter((k) => k !== "rh" || isAdmin),
    ...[...byKey.keys()].filter((k) => !TEMPLATE_BY_KEY.has(k)),
  ];

  return (
    <div className="rdc-report mx-auto max-w-4xl bg-white text-[#3F2A2C] px-5 py-6 sm:px-8 text-[13px] leading-relaxed">
      <style>{`
        .rdc-report h1{font-family:var(--font-display,Georgia,serif);font-size:22px;color:#4D272B;margin:0 0 12px}
        .rdc-report h2{font-family:var(--font-display,Georgia,serif);font-size:16px;color:#4D272B;margin:22px 0 8px;padding-bottom:3px;border-bottom:2px solid #794147;break-after:avoid}
        .rdc-report h3{font-size:14px;font-weight:700;margin:14px 0 4px;break-after:avoid}
        .rdc-report table{border-collapse:collapse;width:100%;font-size:12px;margin:6px 0}
        .rdc-report th,.rdc-report td{text-align:left;padding:5px 7px;border-bottom:1px solid #E6DBD9;vertical-align:top}
        .rdc-report th{font-weight:700}
        .rdc-report tr{break-inside:avoid}
        .rdc-report .tbl{overflow-x:auto}
        @media print{ .rdc-report{max-width:none;padding:0} .rdc-report .tbl{overflow:visible} @page{margin:14mm} }
      `}</style>

      <div className="print:hidden mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-muted/40 p-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Printer className="h-4 w-4" aria-hidden /> Imprimir ou salvar em PDF
        </button>
        <p className="text-xs text-muted-foreground">
          No celular: compartilhar → Imprimir → salvar como PDF.
        </p>
      </div>

      <h1>Relatório de registros e adequação, RDC Anvisa nº 1.002/2025</h1>
      <table>
        <tbody>
          <Row k="Serviço" v={p.nome} />
          <Row k="CNPJ ou CPF" v={p.doc} />
          <Row k="Endereço" v={p.endereco} />
          <Row
            k="Licença sanitária nº"
            v={`${p.licenca || "-"}${licenca?.due_on ? `, válida até ${formatDateBR(licenca.due_on)}` : ""}`}
          />
          <Row k="Responsável legal" v={p.rl} />
          <Row
            k="Responsável técnico"
            v={p.rt ? `${p.rt}${p.rtCro ? `, CRO ${p.rtCro}` : ""}` : ""}
          />
          <Row
            k="RT substituto"
            v={p.sub ? `${p.sub}${p.subCro ? `, CRO ${p.subCro}` : ""}` : ""}
          />
          <Row k="Período dos registros" v={periodo} />
          <Row k="Gerado em" v={dateTime(new Date().toISOString())} />
        </tbody>
      </table>
      <p>
        <strong>Consultórios:</strong> {p.consultorios ?? "1"} · <strong>Dentistas:</strong>{" "}
        {p.dentistas ?? "1"} · <strong>Raio-X:</strong> {p.raiox === "nao" ? "Não" : "Sim"} ·{" "}
        <strong>Processamento:</strong>{" "}
        {p.processamento === "terceirizado" ? "Terceirizado" : "Interno"} ·{" "}
        <strong>Espaço compartilhado:</strong> {p.compartilhado === "sim" ? "Sim" : "Não"} ·{" "}
        <strong>Funcionava em 16/12/2025:</strong> {p.anterior === "sim" ? "Sim" : "Não"}
      </p>

      <h2>Checklist de adequação ({ORDERED.length} itens)</h2>
      <p>
        <strong>{st.pct}% conforme</strong> · Conformes: {st.ok} · Não conformes: {st.bad} ·
        Pendentes: {st.pend} · Não se aplica: {st.na}
        {st.susp ? ` · Suspensos: ${st.susp}` : ""} (de {st.aplicaveis} itens aplicáveis)
      </p>
      {bads.length ? (
        <>
          <h3>Itens não conformes</h3>
          <ItemTable items={bads} />
        </>
      ) : (
        <p>Nenhum item não conforme.</p>
      )}
      {pend.length > 0 && (
        <>
          <h3>Itens pendentes de avaliação</h3>
          <ItemTable items={pend} />
        </>
      )}
      {susp.length > 0 && (
        <>
          <h3>Itens com exigência suspensa por decisão judicial</h3>
          <p>
            Capítulo III da RDC (arts. 13 a 42, estrutura física e equipamentos), suspenso pela{" "}
            {LIMINAR} para serviços que já funcionavam em 16/12/2025. Decisão provisória.
          </p>
          <ItemTable items={susp} status={(id) => STATUS_TEXT[status(id) ?? "pend"]} />
        </>
      )}

      <h2>Série de Documentos de Boas Práticas de Funcionamento (arts. 110 a 113)</h2>
      <div className="tbl">
        <table>
          <thead>
            <tr>
              <th>Documento</th>
              <th>Situação</th>
              <th>Versão vigente</th>
              <th>Aprovação</th>
              <th>Revisar até</th>
            </tr>
          </thead>
          <tbody>
            {docKeys.map((k) => {
              const vs = byKey.get(k) ?? [];
              const cur = currentVersion(vs);
              const t = TEMPLATE_BY_KEY.get(k);
              return (
                <tr key={k}>
                  <td>
                    {t?.title ?? vs[0]?.title} <small>({t ? t.ref : "art. 113 XVII"})</small>
                  </td>
                  <td>
                    {k === "radioprotecao" && p.raiox === "nao" && !cur
                      ? "Não se aplica (sem raio-X)"
                      : STATUS_LABEL[docStatus(vs, today)]}
                  </td>
                  <td>
                    {cur
                      ? `v${cur.version}${cur.file_name ? `, anexo: ${cur.file_name}` : ""}`
                      : "-"}
                  </td>
                  <td>{cur ? `${formatDateBR(cur.approved_on!)}, ${cur.approved_by}` : "-"}</td>
                  <td>{cur ? formatDateBR(cur.review_due!) : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>Validades</h2>
      <table>
        <tbody>
          <tr>
            <td>
              Teste semanal da autoclave (art. 89)
              {refDate !== today ? `, situação em ${formatDateBR(refDate)}` : ""}
            </td>
            <td>{weekly ? formatDateBR(weekly) : "-"}</td>
            <td>
              {weekly
                ? deadlineState(weekly, refDate).text
                : "Nenhum teste com indicador biológico registrado"}
            </td>
          </tr>
          {deadlines.map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td>
              <td>{d.due_on ? formatDateBR(d.due_on) : "-"}</td>
              <td>{deadlineState(d.due_on, today).text}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Registros de esterilização (arts. 88 a 92)</h2>
      <p>
        Cargas no período: <strong>{cargas.length - nAnul} válidas</strong>
        {nAnul ? ` e ${nAnul} anulada(s)` : ""} (arquivar por 5 anos, art. 92).
      </p>
      {cargas.length ? (
        <div className="tbl">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Lote</th>
                <th>Equipamento</th>
                <th>Pacote teste</th>
                <th>IB</th>
                <th>B&amp;D</th>
                <th>Pacotes</th>
                <th>Operador</th>
                <th>Parâmetros</th>
                <th>Lançado</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {cargas.map((c) => (
                <tr key={c.id}>
                  <td>{formatDateBR(c.occurred_on)}</td>
                  <td>{c.lote}</td>
                  <td>{String(c.data.equip ?? "")}</td>
                  <td>{String(c.data.resultado ?? "")}</td>
                  <td>{c.data.ib === true ? "Sim" : "Não"}</td>
                  <td>{String(c.data.bd || "-")}</td>
                  <td>{String(c.data.pacotes ?? "")}</td>
                  <td>{String(c.data.operador ?? "")}</td>
                  <td>{String(c.data.parametros || "-")}</td>
                  <td>{launched(c)}</td>
                  <td>{annulText(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Nenhuma carga registrada no período.</p>
      )}

      {log && lastLog && (
        <>
          <h2>Log da autoclave (pen-drive)</h2>
          <p>
            Último log: {log.nome}, importado em {dateTime(lastLog.created_at)}. Total no contador:{" "}
            <strong>{log.total}</strong> ciclos. Ciclos com alarme: {log.alarmes?.length ?? 0}
            {log.alarmes?.length ? ` (nº ${log.alarmes.map((a) => a.ciclo).join(", ")})` : ""}.
            Irregularidades no contador: {log.irreg?.length ?? 0}.
          </p>
          {comparison && <p>{comparisonText(comparison)}</p>}
          <p>
            O log da autoclave não traz data, temperatura nem pressão: é evidência complementar ao
            registro de cada carga (art. 91). O arquivo original está guardado no sistema.
          </p>
        </>
      )}

      <h2>Livros de registro</h2>
      {BOOKS.map((b) => {
        const regs = records.filter((r) => r.kind === "livro" && r.book === b.id);
        if (!regs.length && b.appliesTo && !b.appliesTo(p)) return null;
        return (
          <section key={b.id}>
            <h3>
              {b.title} <small>(RDC {b.ref})</small>
            </h3>
            {regs.length ? (
              <div className="tbl">
                <table>
                  <thead>
                    <tr>
                      {b.fields.map((f) => (
                        <th key={f.key}>{f.label}</th>
                      ))}
                      <th>Lançado</th>
                      <th>Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regs.map((r) => (
                      <tr key={r.id}>
                        {b.fields.map((f) => (
                          <td key={f.key}>{formatField(f, r.data[f.key])}</td>
                        ))}
                        <td>{launched(r)}</td>
                        <td>{annulText(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>Nenhum registro no período.</p>
            )}
          </section>
        );
      })}

      <h2>Declaração e assinaturas</h2>
      <p>
        Declaramos que os registros acima correspondem às atividades realizadas no serviço e que os
        documentos originais citados estão arquivados para consulta da autoridade sanitária.
        Registros anulados permanecem no relatório com o motivo da anulação.
      </p>
      <div className="mt-10 flex flex-wrap gap-10">
        {[
          [p.rt, `Responsável técnico${p.rtCro ? `, CRO ${p.rtCro}` : ""}`],
          [p.rl, "Responsável legal"],
        ].map(([nome, cargo]) => (
          <div key={cargo} className="flex-1 min-w-[220px] text-center pt-8">
            <div className="border-t border-black pt-1.5">
              {nome}
              <br />
              <small>{cargo}</small>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6">Local e data: ______________________________________</p>
    </div>
  );
}

function ItemTable({
  items,
  status,
}: {
  items: { id: number; num: number; item: string; ref: string }[];
  status?: (id: number) => string;
}) {
  return (
    <div className="tbl">
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Descrição</th>
            <th>Referência</th>
            {status && <th>Situação</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id}>
              <td>{it.num}</td>
              <td>{it.item}</td>
              <td>{it.ref}</td>
              {status && <td>{status(it.id)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
