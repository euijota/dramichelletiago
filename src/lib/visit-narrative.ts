import { getTodayBelemIso, mapChartPaymentMethod, parseBRLToCents } from "@/lib/finance";
import type { PaymentMethod } from "@/lib/finance";
import {
  isRestorativeCatalogItem,
  normalizeVoiceText,
  parseOdontogramVoiceInput,
  type SurfaceCode,
} from "@/lib/odontogram-voice";
import {
  formatBRLValue,
  formatProcedureTarget,
  isToothNumber,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";

/**
 * Lê o relato livre de um atendimento e devolve um rascunho para a Dra. revisar.
 * Só regras locais: o texto não sai do navegador e nada é gravado aqui.
 */

/** `preexisting`: já estava na boca antes da consulta (não entra em orçamento nem evolução). */
export type VisitItemKind = "planned" | "in_progress" | "completed" | "preexisting";

export interface VisitItem {
  id: string;
  toothNumber: number;
  surfaces: SurfaceCode[];
  catalogItemId: string;
  procedureName: string;
  kind: VisitItemKind;
  cost: number;
  notes: string;
  /** Procedimento em aberto no plano que este item conclui ou repete. */
  matchedProcedureId?: string;
  warning?: string;
}

export interface VisitDraft {
  text: string;
  items: VisitItem[];
  warnings: string[];
  returnDate: string;
  discount: number;
  installments: number;
  paidCents: number | null;
  paymentMethod: PaymentMethod | null;
  /** Nome dito no relato que não bate com o paciente aberto. */
  otherPatientName: string | null;
}

export interface OpenProcedure {
  id: string;
  tooth_number: number;
  procedure_name: string;
  status: "planned" | "in_progress" | "completed";
}

type Condition =
  | "carie"
  | "restauracao"
  | "canal"
  | "coroa"
  | "implante"
  | "extracao"
  | "ausente"
  | "limpeza"
  | "raspagem"
  | "clareamento"
  | "aparelho";

const CONDITIONS: Array<{ words: string; condition: Condition }> = [
  { words: "caries?|cariad[oa]", condition: "carie" },
  { words: "restaurac\\w*|restaur(?:ei|ar|ad[oa])", condition: "restauracao" },
  { words: "canal|endodontia", condition: "canal" },
  { words: "coroa", condition: "coroa" },
  { words: "implante", condition: "implante" },
  { words: "extracao|extrair|extrai|exodontia", condition: "extracao" },
  { words: "ausente", condition: "ausente" },
  { words: "limpeza|profilaxia", condition: "limpeza" },
  { words: "raspagem", condition: "raspagem" },
  { words: "clareamento", condition: "clareamento" },
  { words: "aparelho|manutencao ortodontica", condition: "aparelho" },
];

const MOUTH_CONDITIONS = new Set<Condition>(["limpeza", "raspagem", "clareamento", "aparelho"]);

/** Frase equivalente no vocabulário do ditado, que já sabe escolher o item da tabela. */
const VOICE_PHRASE: Record<Condition, string> = {
  carie: "restauracao em resina",
  restauracao: "restauracao em resina",
  canal: "tratamento de canal",
  coroa: "coroa total",
  implante: "implante",
  extracao: "exodontia",
  ausente: "ausente",
  limpeza: "profilaxia",
  raspagem: "raspagem",
  clareamento: "clareamento",
  aparelho: "manutencao ortodontica",
};

const SURFACE_WORD: Record<SurfaceCode, string> = {
  O: "oclusal",
  M: "mesial",
  D: "distal",
  V: "vestibular",
  L: "lingual",
};

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
};
const TENS: Record<string, number> = {
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
};

/** Minúsculas e sem acento, mantendo pontuação e o mesmo comprimento do original. */
function fold(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[à-ÿ]/g, (ch) => ch.normalize("NFD")[0]);
}

function spokenNumbersToDigits(text: string): string {
  return text
    .replace(
      /\b(vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta) e (um|dois|tres|quatro|cinco|seis|sete|oito)\b/g,
      (_all, tens: string, unit: string) => String(TENS[tens] + NUMBER_WORDS[unit]),
    )
    .replace(/\b(onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito)\b/g, (word) =>
      String(NUMBER_WORDS[word]),
    );
}

function readNumber(raw: string): number | null {
  return /^\d+$/.test(raw) ? Number(raw) : (NUMBER_WORDS[raw] ?? null);
}

interface Finding {
  toothNumber: number;
  condition: Condition;
  surfaces: SurfaceCode[];
  kind: VisitItemKind;
  ionomer?: boolean;
}

const CONDITION_WORDS = CONDITIONS.map((c) => c.words).join("|");
const TOKEN_SOURCE = [
  "\\b(?:",
  "(?<verb>ja tem|ja fez|ja tinha|fiz|fizemos|realizei|conclui|terminei|restaurei|extrai|falta|precisa|planej\\w*|orcamento|vai fazer|tem que|mandei|enviei)",
  `|(?<cond>${CONDITION_WORDS})`,
  "|(?<material>resina|ionomero|civ)",
  // Número FDI que não seja idade, prazo, parcela, valor, hora ou data
  "|(?<tooth>[1-4][1-8]|[5-8][1-5])(?!\\d|\\s*(?:anos?\\b|dias?\\b|mes\\b|meses\\b|semanas?\\b|vezes\\b|x\\b|parcelas?\\b|reais\\b|h\\b|horas?\\b|%|[/:]\\d)|[.,]\\d)",
  "|(?<face>oclusal|incisal|mesial|distal|vestibular|lingual|palatina)",
  ")(?!\\w)",
].join("");

function kindOfVerb(verb: string, sendsToLab: boolean): VisitItemKind {
  if (verb.startsWith("ja ")) return "preexisting";
  if (/^(fiz|fizemos|realizei|conclui|terminei|restaurei|extrai)$/.test(verb)) return "completed";
  if (/^(mandei|enviei)$/.test(verb) && sendsToLab) return "in_progress";
  return "planned";
}

function extractFindings(text: string): Finding[] {
  const findings: Finding[] = [];
  const add = (toothNumber: number, condition: Condition, kind: VisitItemKind): Finding => {
    const existing = findings.find(
      (f) => f.toothNumber === toothNumber && f.condition === condition,
    );
    if (existing) return existing;
    const resolved =
      condition === "carie" ? "planned" : condition === "ausente" ? "preexisting" : kind;
    const finding: Finding = { toothNumber, condition, surfaces: [], kind: resolved };
    findings.push(finding);
    return finding;
  };

  for (const sentence of text.split(/[.;\n]+(?!\d)/)) {
    const sendsToLab = /laboratorio|protetico/.test(sentence);
    let condition: Condition | null = null;
    let kind: VisitItemKind = "planned";
    let subjectTooth: number | null = null; // "o 26 já tem canal e falta a coroa"
    let last: Finding | null = null;
    // Material dito antes do dente ("em ionômero no 36") ou depois ("no 36 com ionômero")
    const isDressing = /curativo|forramento|provisori[oa]/.test(sentence);
    let materialFirst = false;
    let ionomer = false;
    let awaitingMaterial: Finding[] = [];
    const track = (finding: Finding): Finding => {
      if (finding.condition === "carie" || finding.condition === "restauracao") {
        if (ionomer) finding.ionomer = true;
        awaitingMaterial.push(finding);
      }
      return finding;
    };
    const resetMaterial = () => {
      materialFirst = false;
      ionomer = false;
      awaitingMaterial = [];
    };

    for (const match of sentence.matchAll(new RegExp(TOKEN_SOURCE, "g"))) {
      const groups = match.groups ?? {};
      const before = sentence.slice(0, match.index);
      const after = sentence.slice(match.index + match[0].length);

      if (groups.verb) {
        kind = kindOfVerb(groups.verb, sendsToLab);
        if (groups.verb === "restaurei") {
          condition = "restauracao";
          resetMaterial();
        }
        if (groups.verb === "extrai") condition = "extracao";
        continue;
      }

      if (groups.material) {
        if (isDressing) continue;
        const isIonomer = groups.material !== "resina";
        if (awaitingMaterial.length > 0 && !materialFirst) {
          if (isIonomer) for (const finding of awaitingMaterial) finding.ionomer = true;
          awaitingMaterial = [];
        } else {
          materialFirst = true;
          ionomer = isIonomer;
        }
        continue;
      }

      if (groups.cond) {
        resetMaterial();
        if (/\b(?:sem|nega|nao tem|nao ha)\s+(?:\w+\s+)?$/.test(before)) {
          condition = null;
          continue;
        }
        const found = CONDITIONS.find((c) => new RegExp(`^(?:${c.words})$`).test(groups.cond));
        if (!found) continue;
        condition = found.condition;
        const hasOwnTooth =
          /^\s*(?:\w+\s+){0,2}(?:n[oa]s?|d[oa]s?|dentes?)\s+(?:dentes?\s+)?\d\d\b/.test(after);
        if (MOUTH_CONDITIONS.has(condition)) {
          // "voltar para limpeza" é o motivo do retorno, não um procedimento de hoje
          if (!/\b(?:retorno|voltar|proxima)\b[^,]*$/.test(before)) add(0, condition, kind);
          condition = null;
        } else if (subjectTooth !== null && !hasOwnTooth) {
          last = track(add(subjectTooth, condition, kind));
        }
        continue;
      }

      if (groups.tooth) {
        if (/(?:r\$|pagou|\bdia|\bas|[/:])\s*$/.test(before)) continue;
        const tooth = Number(groups.tooth);
        const isSubject = /^\s*(?:(?:oclusal|mesial|distal)\s+)?(?:ja|tem|precisa|esta)\b/.test(
          after,
        );
        if (condition && !isSubject) {
          subjectTooth = null;
          last = track(add(tooth, condition, kind));
        } else {
          subjectTooth = tooth;
          condition = null;
          last = null;
        }
        continue;
      }

      if (groups.face && last) {
        const code: SurfaceCode = groups.face.startsWith("inc")
          ? "O"
          : groups.face.startsWith("pal")
            ? "L"
            : (groups.face[0].toUpperCase() as SurfaceCode);
        if (!last.surfaces.includes(code)) last.surfaces.push(code);
      }
    }
  }
  return findings;
}

function isSameProcedure(a: string, b: string): boolean {
  if (normalizeVoiceText(a) === normalizeVoiceText(b)) return true;
  if (isRestorativeCatalogItem(a) && isRestorativeCatalogItem(b)) return true;
  const family = (name: string) =>
    /^(tratamento de canal|coroa|exodontia|implante)/.exec(normalizeVoiceText(name))?.[1];
  return Boolean(family(a)) && family(a) === family(b);
}

/** Liga o item ao procedimento em aberto do mesmo dente, para concluir em vez de duplicar. */
export function matchOpenProcedure(
  item: Pick<VisitItem, "toothNumber" | "procedureName">,
  open: OpenProcedure[],
): string | undefined {
  return open.find(
    (p) =>
      p.status !== "completed" &&
      p.tooth_number === item.toothNumber &&
      isSameProcedure(p.procedure_name, item.procedureName),
  )?.id;
}

function toVisitItem(
  finding: Finding,
  catalog: ClinicalProcedureCatalogItem[],
  insurance: string | null | undefined,
  open: OpenProcedure[],
): VisitItem {
  const isTooth = isToothNumber(finding.toothNumber);
  const base = {
    id: crypto.randomUUID(),
    toothNumber: finding.toothNumber,
    kind: finding.kind,
    notes:
      finding.condition === "carie"
        ? "Cárie"
        : finding.kind === "preexisting"
          ? "Já existente antes da consulta"
          : finding.kind === "in_progress"
            ? "No laboratório"
            : "",
  };

  let item: VisitItem | null = null;
  // A tabela padrão não tem implante, e o ditado cairia em restauração por falta de opção.
  const inCatalog =
    finding.condition !== "implante" ||
    catalog.some((c) => normalizeVoiceText(c.name).startsWith("implante"));
  if (inCatalog) {
    const phrase = [
      finding.ionomer ? "restauracao em ionomero" : VOICE_PHRASE[finding.condition],
      isTooth ? `dente ${finding.toothNumber}` : "",
      ...finding.surfaces.map((s) => SURFACE_WORD[s]),
    ]
      .filter(Boolean)
      .join(" ");
    const result = parseOdontogramVoiceInput(phrase, { catalog, patientInsurance: insurance });
    const entry = result.kind === "entries" ? result.entries[0] : undefined;
    if (entry) {
      item = {
        ...base,
        toothNumber: entry.toothNumber,
        surfaces: entry.surfaces,
        catalogItemId: entry.catalogItemId,
        procedureName: entry.procedureName,
        cost: finding.kind === "preexisting" ? 0 : entry.cost,
        warning:
          entry.warning && finding.kind !== "preexisting"
            ? "Faces não informadas. Confira antes de salvar."
            : undefined,
      };
    }
  }
  if (!item) {
    const name = VOICE_PHRASE[finding.condition];
    item = {
      ...base,
      surfaces: [],
      catalogItemId: "",
      procedureName: name[0].toUpperCase() + name.slice(1),
      cost: 0,
      warning: "Fora da tabela de preços. Informe o valor.",
    };
  }
  if (item.kind !== "preexisting") {
    item.matchedProcedureId = matchOpenProcedure(item, open);
  }
  return item;
}

function extractWarnings(text: string, original: string): string[] {
  const warnings: string[] = [];
  const allergy = /alergi(?:c[ao]|a)\s+(?:a|ao|aos|as|de)\s+([^,.;\n]+)/.exec(text);
  if (allergy) {
    const before = text.slice(0, allergy.index);
    if (!/\b(?:nao|nega|sem)\s+(?:\w+\s+){0,2}$/.test(before)) {
      const end = allergy.index + allergy[0].length;
      // Sem pontuação (ditado), o nome do alérgeno acaba onde começa outro assunto
      const raw = original.slice(end - allergy[1].length, end);
      const stop = fold(raw).search(
        new RegExp(
          `\\s+(?:e\\s+)?(?:(?:tem|com|fiz|falta|precisa|voltar|retorno|pagou)\\b|(?:${CONDITION_WORDS})\\b)`,
        ),
      );
      warnings.push(`Alergia: ${(stop > 0 ? raw.slice(0, stop) : raw).trim()}`);
    }
  }
  for (const [pattern, label] of [
    ["hipertens[oa]|pressao alta", "Hipertensão"],
    ["diabetic[oa]|diabetes", "Diabetes"],
    ["gestante|gravida", "Gestante"],
  ]) {
    const match = new RegExp(`(?:${pattern})\\b`).exec(text);
    if (match && !/\b(?:nao|nega|sem)\s+(?:\w+\s+){0,2}$/.test(text.slice(0, match.index))) {
      warnings.push(label);
    }
  }
  return warnings;
}

export function addToIsoDate(iso: string, amount: number, unit: "day" | "month"): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (unit === "day") return new Date(Date.UTC(y, m - 1, d + amount)).toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(y, m + amount, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + amount, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

function extractReturnDate(text: string, todayIso: string): string {
  const match =
    /\b(?:volt\w*|retorn\w*)\b[^.;\n]*?\b(?:em|daqui a)\s+(\d+|[a-z]+)\s+(dia|semana|mes|ano)/.exec(
      text,
    );
  const amount = match ? readNumber(match[1]) : null;
  if (!match || !amount) return "";
  switch (match[2]) {
    case "dia":
      return addToIsoDate(todayIso, amount, "day");
    case "semana":
      return addToIsoDate(todayIso, amount * 7, "day");
    case "mes":
      return addToIsoDate(todayIso, amount, "month");
    default:
      return addToIsoDate(todayIso, amount * 12, "month");
  }
}

function findOtherPatientName(original: string, patientName: string): string | null {
  const match =
    /(?:atendi|atendimento d[aeo]|paciente)\s+(?:agora\s+|hoje\s+)?(?:[ao]\s+)?(?:paciente\s+)?(\p{Lu}[\p{L}'-]+)/u.exec(
      original.replace(/^\s*A(?=tendi)/, "a").replace(/([.\n]\s*)P(?=aciente)/g, "$1p"),
    );
  if (!match) return null;
  const known = fold(patientName).split(/\s+/);
  return known.includes(fold(match[1])) ? null : match[1];
}

export function parseVisitNarrative(
  original: string,
  options: {
    catalog: ClinicalProcedureCatalogItem[];
    patientName: string;
    patientInsurance?: string | null;
    openProcedures?: OpenProcedure[];
    todayIso?: string;
  },
): VisitDraft {
  const source = original.normalize("NFC");
  const folded = fold(source);
  const text = spokenNumbersToDigits(folded);
  const todayIso = options.todayIso ?? getTodayBelemIso();

  const items = extractFindings(text).map((finding) =>
    toVisitItem(finding, options.catalog, options.patientInsurance, options.openProcedures ?? []),
  );

  const paid = /\bpagou\s+(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)([^.;\n]*)/.exec(text);
  const method = paid ? mapChartPaymentMethod(paid[2]) : "other";
  const installments = /\b(\d{1,2})\s*(?:x\b|vezes|parcelas)/.exec(
    text.replace(/\b(duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?= vezes| parcelas)/g, (w) =>
      String(NUMBER_WORDS[w]),
    ),
  );
  const discount = /\bdesconto de\s+(?:r\$\s*)?(\d[\d.]*(?:,\d{1,2})?)\s*(%|por cento)?/.exec(text);
  let discountValue = 0;
  if (discount) {
    const amount = (parseBRLToCents(discount[1].replace(/\.$/, "")) ?? 0) / 100;
    const subtotal = items.filter((i) => i.kind === "planned").reduce((sum, i) => sum + i.cost, 0);
    discountValue = discount[2] ? Math.round(subtotal * amount) / 100 : amount;
  }

  return {
    text: source.trim(),
    items,
    warnings: extractWarnings(folded, source),
    returnDate: extractReturnDate(text, todayIso),
    discount: discountValue,
    installments: installments ? Math.min(24, Math.max(1, Number(installments[1]))) : 1,
    paidCents: paid ? parseBRLToCents(paid[1].replace(/\.$/, "")) : null,
    paymentMethod: method === "other" ? null : method,
    otherPatientName: findOtherPatientName(source, options.patientName),
  };
}

/** Itens que entram no orçamento: a fazer e ainda fora do plano do paciente. */
export function budgetItemsOf(items: VisitItem[]): VisitItem[] {
  return items.filter((i) => i.kind === "planned" && !i.matchedProcedureId);
}

export function formatIsoDateBr(iso: string): string {
  return iso.split("-").reverse().join("/");
}

export function buildVisitMessage(params: {
  /** Quem recebe: o paciente ou o responsável legal. */
  recipientName: string;
  /** Preenchido quando quem recebe é o responsável. */
  patientName?: string;
  clinicName: string;
  items: VisitItem[];
  includeBudget: boolean;
  discount: number;
  installments: number;
  returnDate: string;
}): string {
  const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";
  const lines = [
    `Olá, ${first(params.recipientName)}! Aqui é da equipe da ${params.clinicName}.`,
    params.patientName
      ? `Obrigada pela visita de hoje com ${first(params.patientName)}.`
      : "Obrigada pela visita de hoje.",
  ];
  const planned = params.includeBudget ? budgetItemsOf(params.items) : [];
  if (planned.length > 0) {
    const subtotal = planned.reduce((sum, i) => sum + i.cost, 0);
    const discount = Math.min(subtotal, params.discount);
    lines.push("", "Seu orçamento:");
    for (const item of planned) {
      lines.push(
        `• ${item.procedureName}, ${formatProcedureTarget(item.toothNumber, item.surfaces)}: R$ ${formatBRLValue(item.cost)}`,
      );
    }
    if (discount > 0) lines.push(`Desconto: R$ ${formatBRLValue(discount)}`);
    lines.push(
      `Total: R$ ${formatBRLValue(subtotal - discount)}${params.installments > 1 ? ` em ${params.installments}x no cartão` : ""}`,
    );
  }
  if (params.returnDate) {
    lines.push(
      "",
      `Seu retorno está previsto para ${formatIsoDateBr(params.returnDate)}. Perto da data, combinamos o horário.`,
    );
  }
  return lines.join("\n");
}
