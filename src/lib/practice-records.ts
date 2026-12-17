// Rotinas e Boas Práticas, Fase 2: registros da RDC 1.002/2025. A lógica vem do Kit RDC v13
// (app avulso), já testada com o log real da autoclave. Datas em AAAA-MM-DD.

import { daysBetween } from "./practice-documents";

export type PracticeProfile = {
  vacuo?: "sim" | "nao";
  imersao?: "sim" | "nao";
  tecido?: "sim" | "nao";
  raiox?: "sim" | "nao";
};

export type PracticeRecord = {
  id: string;
  kind: "carga" | "livro" | "log";
  book: string | null;
  occurred_on: string;
  lote: string | null;
  data: Record<string, unknown>;
  file_path: string | null;
  imported_from: string | null;
  created_at: string;
  created_by_name: string | null;
  annulled_at: string | null;
  annulled_by_name: string | null;
  annul_reason: string | null;
};

export const valid = (r: PracticeRecord) => !r.annulled_at;

// ---------- Cargas da autoclave (arts. 88 a 92) ----------

export type CargaData = {
  equip: string;
  resultado: "Aprovado" | "Reprovado" | "Não realizado";
  ib: boolean;
  bd?: "" | "Aprovado" | "Reprovado";
  pacotes: string;
  operador: string;
  parametros: string;
  arquivoNome?: string;
};

export const RESULTADOS = ["Aprovado", "Reprovado", "Não realizado"] as const;

/** Art. 89: próximo teste semanal = última carga válida e aprovada com indicador biológico + 7 dias. */
export function nextWeeklyTest(records: PracticeRecord[]): string | null {
  const dates = records
    .filter((r) => r.kind === "carga" && valid(r))
    .filter((r) => r.data.ib === true && r.data.resultado === "Aprovado")
    .map((r) => r.occurred_on)
    .sort();
  if (!dates.length) return null;
  const [y, m, d] = dates[dates.length - 1].split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 7));
  return next.toISOString().slice(0, 10);
}

// ---------- Livros de registro ----------

export type FieldType = "date" | "month" | "text" | "textarea" | "select" | "number";
export type BookField = {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
};
export type Book = {
  id: string;
  title: string;
  ref: string;
  hint?: string;
  appliesTo?: (p: PracticeProfile) => boolean;
  fields: BookField[];
};

const f = (
  key: string,
  label: string,
  type: FieldType,
  required: boolean,
  extra?: string | string[],
): BookField => ({
  key,
  label,
  type,
  required,
  ...(Array.isArray(extra) ? { options: extra } : extra ? { placeholder: extra } : {}),
});

export const BOOKS: Book[] = [
  {
    id: "manutencao",
    title: "Manutenção, calibração e assistência técnica",
    ref: "arts. 40 (par. único), 113 (VII), 134 e 136",
    hint: "Equipamentos (autoclave, compressor, incubadora, purificador de água do equipo) e edificação. Arquive a OS assinada por quem executou.",
    fields: [
      f("data", "Data do serviço", "date", true),
      f(
        "alvo",
        "Equipamento ou instalação",
        "text",
        true,
        "Ex.: autoclave (marca, modelo, nº de série)",
      ),
      f("tipo", "Tipo", "select", true, [
        "Preventiva",
        "Corretiva",
        "Calibração",
        "Assistência técnica",
        "Qualificação ou validação",
      ]),
      f("servico", "Serviço realizado", "text", true),
      f("executor", "Executor (empresa ou técnico)", "text", true),
      f(
        "documento",
        "Nº da OS ou certificado e onde o original assinado está arquivado",
        "text",
        true,
        "Ex.: OS 1234, pasta 05",
      ),
    ],
  },
  {
    id: "agua",
    title: "Monitoramento e controle da água",
    ref: "art. 113, V",
    fields: [
      f("data", "Data", "date", true),
      f(
        "acao",
        "Ação ou análise",
        "text",
        true,
        "Ex.: limpeza da caixa d'água, análise de potabilidade",
      ),
      f("resultado", "Resultado", "text", true),
      f("executor", "Responsável ou empresa", "text", true),
      f("documento", "Laudo ou comprovante (nº)", "text", false),
    ],
  },
  {
    id: "pragas",
    title: "Controle de vetores e pragas urbanas",
    ref: "art. 113, VI",
    fields: [
      f("data", "Data do serviço", "date", true),
      f("executor", "Empresa", "text", true),
      f("documento", "Nº do certificado", "text", true),
      f("validade", "Validade do certificado", "date", false),
    ],
  },
  {
    id: "imersao",
    title: "Desinfecção química por imersão: parâmetros do desinfetante",
    ref: "art. 99 (guardar por 5 anos)",
    appliesTo: (p) => p.imersao === "sim",
    fields: [
      f("data", "Data (antes de iniciar a atividade)", "date", true),
      f("produto", "Produto e lote", "text", true),
      f(
        "parametro",
        "Parâmetro medido e valor",
        "text",
        true,
        "Ex.: concentração por fita reagente",
      ),
      f("resultado", "Resultado", "select", true, [
        "Dentro do especificado",
        "Fora do especificado: solução trocada",
      ]),
      f("responsavel", "Responsável", "text", true),
    ],
  },
  {
    id: "funcionalidade",
    title: "Funcionalidade dos dispositivos médicos",
    ref: "art. 72",
    fields: [
      f("data", "Data", "date", true),
      f("dm", "DM ou kit avaliado", "text", true),
      f("resultado", "Resultado", "select", true, [
        "Funcional",
        "Com defeito: retirado de uso",
        "Com defeito: enviado para reparo",
      ]),
      f("acao", "Observação", "text", false),
      f("responsavel", "Responsável", "text", true),
    ],
  },
  {
    id: "tecido",
    title: "Embalagens de tecido: entrada e baixa",
    ref: "art. 77",
    appliesTo: (p) => p.tecido === "sim",
    fields: [
      f("data", "Data", "date", true),
      f("movimento", "Movimento", "select", true, ["Aquisição", "Baixa por desgaste ou dano"]),
      f("quantidade", "Quantidade", "number", true),
      f("motivo", "Motivo ou observação", "text", false),
      f("responsavel", "Responsável", "text", true),
    ],
  },
  {
    id: "capacitacao",
    title: "Capacitações da equipe",
    ref: "art. 113, III e art. 114",
    fields: [
      f("data", "Data", "date", true),
      f("tema", "Tema", "text", true, "Ex.: POP de processamento de DM"),
      f("cargaHoraria", "Carga horária", "text", false, "Ex.: 2 h"),
      f("ministrante", "Ministrante", "text", true),
      f("participantes", "Participantes (nome e função)", "textarea", true),
    ],
  },
  {
    id: "ciencia",
    title: "Ciência da SDBPF assinada",
    ref: "art. 6º, par. único",
    fields: [
      f("data", "Data da assinatura", "date", true),
      f("profissional", "Profissional", "text", true),
      f("funcao", "Função", "text", true),
      f("cro", "CRO (se houver)", "text", false),
      f("versao", "Versão ou data da SDBPF", "text", true),
    ],
  },
  {
    id: "epi",
    title: "Entrega de EPI",
    ref: "art. 108, par. único (NR-32)",
    fields: [
      f("data", "Data", "date", true),
      f("profissional", "Quem recebeu", "text", true),
      f("itens", "Itens entregues", "text", true, "Ex.: luvas, avental, óculos"),
      f("responsavel", "Quem entregou", "text", false),
    ],
  },
  {
    id: "notificacao",
    title: "Notificação mensal de eventos adversos",
    ref: "art. 120 (até o 15º dia útil do mês seguinte)",
    fields: [
      f("competencia", "Mês de vigilância", "month", true),
      f("data", "Data do envio", "date", true),
      f("resultado", "Resultado", "select", true, [
        "Eventos notificados à Anvisa",
        "Sem eventos no mês",
      ]),
      f("documento", "Protocolo ou comprovante", "text", false),
      f("responsavel", "Quem notificou", "text", true),
    ],
  },
  {
    id: "visa",
    title: "Comunicações à vigilância sanitária",
    ref: "arts. 7º, 120 (par. único), 139 e 140",
    fields: [
      f("data", "Data", "date", true),
      f("assunto", "Assunto", "select", true, [
        "Troca de RT ou substituto",
        "Óbito ou surto (até 24 h)",
        "Aquisição, transferência ou baixa de raio-X",
        "Outro",
      ]),
      f("descricao", "Descrição", "text", true),
      f("documento", "Protocolo", "text", false),
      f("responsavel", "Quem comunicou", "text", true),
    ],
  },
];

export const BOOK_BY_ID = new Map(BOOKS.map((b) => [b.id, b]));
export const visibleBooks = (p: PracticeProfile) =>
  BOOKS.filter((b) => !b.appliesTo || b.appliesTo(p));

export function formatField(field: BookField, value: unknown) {
  if (value == null || value === "") return "-";
  const v = String(value);
  if (field.type === "date") return v.split("-").reverse().join("/");
  if (field.type === "month") {
    const [y, m] = v.split("-");
    return `${m}/${y}`;
  }
  return v;
}

// ---------- Notificação de eventos adversos (art. 120) ----------

// ponytail: conta só segunda a sexta, sem feriados. Feriado empurra o prazo real para depois,
// então o aviso nunca chega atrasado; para o prazo exato, usar src/lib/holidays.
/** 15º dia útil do mês (mes0: 0 = janeiro). */
export function notificationDeadline(year: number, month0: number) {
  const d = new Date(Date.UTC(year, month0, 1));
  let business = 0;
  for (;;) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6 && ++business === 15) return d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
}

export type NotificationStatus = {
  competencia: string;
  deadline: string;
  state: "registrada" | "pendente" | "atrasada";
};

/** Situação da notificação do mês anterior a `today`. */
export function notificationStatus(records: PracticeRecord[], today: string): NotificationStatus {
  const [y, m] = today.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1));
  const competencia = prev.toISOString().slice(0, 7);
  const deadline = notificationDeadline(y, m - 1);
  const done = records.some(
    (r) =>
      r.kind === "livro" &&
      r.book === "notificacao" &&
      valid(r) &&
      r.data.competencia === competencia,
  );
  return {
    competencia,
    deadline,
    state: done ? "registrada" : today > deadline ? "atrasada" : "pendente",
  };
}

// ---------- Log do pen-drive da autoclave ----------
// Formato visto no ACT_LOG.TXT: 6 colunas numéricas, uma linha por ciclo. col1 código de status;
// col2 alarme (0 = sem alarme); col3 a col5 contadores acumulados; col6 total = col3+col4+col5.
// O significado dos códigos está no manual do fabricante: o app mostra os números sem interpretar.

export type AutoclaveLog = {
  linhas: number;
  total: number;
  contadores: [number, number, number];
  porCodigo: Record<string, number>;
  alarmes: { linha: number; ciclo: number; codigo: number; alarme: number }[];
  irreg: string[];
};

export function parseAutoclaveLog(text: string): AutoclaveLog | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const rows: number[][] = [];
  for (const line of lines) {
    const p = line.trim().split(/\s+/);
    if (p.length !== 6 || !p.every((x) => /^\d+$/.test(x))) return null;
    rows.push(p.map(Number));
  }
  if (!rows.length) return null;
  const porCodigo: Record<string, number> = {};
  const alarmes: AutoclaveLog["alarmes"] = [];
  const irreg: string[] = [];
  rows.forEach((r, i) => {
    porCodigo[r[0]] = (porCodigo[r[0]] ?? 0) + 1;
    if (r[1]) alarmes.push({ linha: i + 1, ciclo: r[5], codigo: r[0], alarme: r[1] });
    if (r[2] + r[3] + r[4] !== r[5])
      irreg.push(`Linha ${i + 1}: a soma dos contadores não bate com o total (${r[5]}).`);
    if (i) {
      const a = rows[i - 1];
      if (r[5] < a[5])
        irreg.push(
          `Linha ${i + 1}: o total caiu de ${a[5]} para ${r[5]} (contador zerado ou linha fora de ordem).`,
        );
      else if (r[5] > a[5] + 1)
        irreg.push(`Linha ${i + 1}: o total pulou de ${a[5]} para ${r[5]}.`);
    }
  });
  const u = rows[rows.length - 1];
  return {
    linhas: rows.length,
    total: u[5],
    contadores: [u[2], u[3], u[4]],
    porCodigo,
    alarmes,
    irreg,
  };
}

export type LogComparison =
  | { de: string; ate: string; zerou: true }
  | { de: string; ate: string; zerou: false; ciclos: number; cargas: number };

/** Ciclos no contador entre os dois últimos logs válidos x cargas válidas no mesmo período. */
export function compareLogs(records: PracticeRecord[]): LogComparison | null {
  const logs = records
    .filter((r) => r.kind === "log" && valid(r))
    .sort((a, b) => (a.occurred_on + a.created_at).localeCompare(b.occurred_on + b.created_at));
  if (logs.length < 2) return null;
  const a = logs[logs.length - 2];
  const b = logs[logs.length - 1];
  const ta = Number(a.data.total);
  const tb = Number(b.data.total);
  const de = a.occurred_on;
  const ate = b.occurred_on;
  if (tb < ta) return { de, ate, zerou: true };
  const cargas = records.filter(
    (r) => r.kind === "carga" && valid(r) && r.occurred_on > de && r.occurred_on <= ate,
  ).length;
  return { de, ate, zerou: false, ciclos: tb - ta, cargas };
}

export function comparisonText(c: LogComparison) {
  const br = (d: string) => d.split("-").reverse().join("/");
  if (c.zerou)
    return `Entre ${br(c.de)} e ${br(c.ate)} o contador da autoclave voltou para trás: não dá para comparar com as cargas.`;
  const dif = c.ciclos - c.cargas;
  return (
    `Entre ${br(c.de)} e ${br(c.ate)} a autoclave contou ${c.ciclos} ciclo(s) e há ${c.cargas} carga(s) registrada(s) nesse período` +
    (dif > 0
      ? `: ${dif} ciclo(s) sem registro de carga. Ciclos de teste (Bowie & Dick, ciclo vazio) também entram no contador.`
      : dif < 0
        ? ": há mais cargas que ciclos, confira as datas lançadas."
        : ": tudo registrado.")
  );
}

// ---------- Validades ----------

export type DeadlineState = { tone: "none" | "ok" | "warn" | "bad"; text: string };

export function deadlineState(due: string | null, today: string): DeadlineState {
  if (!due) return { tone: "none", text: "Sem data" };
  const diff = daysBetween(today, due);
  if (diff < 0) return { tone: "bad", text: `Vencido há ${-diff} dia(s)` };
  if (diff === 0) return { tone: "bad", text: "Vence hoje" };
  if (diff <= 30) return { tone: "warn", text: `Vence em ${diff} dia(s)` };
  return { tone: "ok", text: `Em dia, vence em ${diff} dias` };
}

// ---------- Importação do backup do Kit RDC v13 ----------

type V13Annul = { em?: string; motivo?: string; por?: string };
type V13Backup = {
  perfil?: Record<string, string>;
  cargas?: Record<string, unknown>[];
  registros?: Record<string, unknown>[];
  logsAutoclave?: Record<string, unknown>[];
  validades?: { id?: string; nome?: string; data?: string }[];
};

export type ImportRow = {
  kind: PracticeRecord["kind"];
  book: string | null;
  occurred_on: string;
  lote: string | null;
  data: Record<string, unknown>;
  imported_from: "kit-rdc-v13";
  created_by_name: string;
  annulled_at: string | null;
  annulled_by_name: string | null;
  annul_reason: string | null;
};

export type V13Import = {
  profile: PracticeProfile;
  rows: ImportRow[];
  deadlines: { name: string; due_on: string | null }[];
  skipped: string[];
};

const isoDate = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
const sn = (v: unknown) => (v === "sim" ? "sim" : "nao") as "sim" | "nao";

function annul(a: unknown) {
  const x = (a ?? null) as V13Annul | null;
  if (!x) return { annulled_at: null, annulled_by_name: null, annul_reason: null };
  return {
    annulled_at: x.em ?? new Date(0).toISOString(),
    annulled_by_name: x.por ?? "Kit RDC v13",
    annul_reason: (x.motivo ?? "").trim().length >= 3 ? x.motivo!.trim() : "Anulado no Kit RDC v13",
  };
}

/** Converte o backup JSON do Kit RDC v13 em linhas para o banco. Retorna null se não for backup válido. */
export function importV13Backup(json: unknown): V13Import | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const b = json as V13Backup;
  for (const k of ["cargas", "registros", "logsAutoclave", "validades"] as const)
    if (b[k] !== undefined && !Array.isArray(b[k])) return null;

  const p = b.perfil ?? {};
  const profile: PracticeProfile = {
    vacuo: sn(p.vacuo),
    imersao: sn(p.imersao),
    tecido: sn(p.tecido),
    raiox: p.raiox === "nao" ? "nao" : "sim",
  };
  const rows: ImportRow[] = [];
  const skipped: string[] = [];
  const base = { imported_from: "kit-rdc-v13" as const };

  for (const c of b.cargas ?? []) {
    const date = isoDate(c.data);
    const lote = typeof c.lote === "string" ? c.lote.trim() : "";
    if (!date || !lote) {
      skipped.push(`Carga sem data ou lote (${lote || "sem lote"}).`);
      continue;
    }
    rows.push({
      ...base,
      kind: "carga",
      book: null,
      occurred_on: date,
      lote,
      data: {
        equip: c.equip ?? "",
        resultado: c.resultado ?? "",
        ib: c.ib === true,
        bd: c.bd ?? "",
        pacotes: c.pacotes ?? "",
        operador: c.operador ?? "",
        parametros: c.parametros ?? "",
        arquivoNome: c.arquivoNome ?? "",
        arquivoConteudo: c.arquivoConteudo ?? "",
        registradoEm: c.registradoEm ?? null,
      },
      created_by_name: String(c.operador || "Kit RDC v13"),
      ...annul(c.anulado),
    });
  }

  for (const r of b.registros ?? []) {
    const book = typeof r.livro === "string" ? r.livro : "";
    if (!BOOK_BY_ID.has(book)) {
      skipped.push(`Registro de livro desconhecido (${book || "sem livro"}).`);
      continue;
    }
    const date =
      isoDate(r.data) ??
      isoDate(r.registradoEm) ??
      (typeof r.competencia === "string" ? `${r.competencia}-01` : null);
    if (!date) {
      skipped.push(`Registro sem data no livro ${book}.`);
      continue;
    }
    const data: Record<string, unknown> = {};
    for (const fld of BOOK_BY_ID.get(book)!.fields) data[fld.key] = r[fld.key] ?? "";
    data.registradoEm = r.registradoEm ?? null;
    rows.push({
      ...base,
      kind: "livro",
      book,
      occurred_on: date,
      lote: null,
      data,
      created_by_name: "Kit RDC v13",
      ...annul(r.anulado),
    });
  }

  for (const l of b.logsAutoclave ?? []) {
    const date = isoDate(l.importadoEm);
    if (!date || typeof l.total !== "number") {
      skipped.push(`Log da autoclave sem data ou total (${String(l.nome ?? "")}).`);
      continue;
    }
    rows.push({
      ...base,
      kind: "log",
      book: null,
      occurred_on: date,
      lote: null,
      data: {
        nome: l.nome ?? "",
        linhas: l.linhas,
        total: l.total,
        contadores: l.contadores,
        porCodigo: l.porCodigo,
        alarmes: l.alarmes,
        irreg: l.irreg,
        importadoEm: l.importadoEm,
      },
      created_by_name: "Kit RDC v13",
      ...annul(l.anulado),
    });
  }

  // O teste semanal (v2) é calculado das cargas; não vira validade.
  const deadlines = (b.validades ?? [])
    .filter((v) => v.id !== "v2" && typeof v.nome === "string" && v.nome.trim().length >= 2)
    .map((v) => ({ name: v.nome!.trim(), due_on: isoDate(v.data) }));

  return { profile, rows, deadlines, skipped };
}
