import {
  DECIDUOUS_TOOTH_NUMBERS,
  PERMANENT_TOOTH_NUMBERS,
  getSuggestedProcedurePrice,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";

export type SurfaceCode = "O" | "M" | "D" | "V" | "L";

export type VoiceControlAction = "undo" | "clear" | "save_all" | "stop";

export interface ParsedOdontogramDraft {
  id: string;
  rawSegment: string;
  toothNumber: number;
  surfaces: SurfaceCode[];
  declaredFaceCount: number | null;
  catalogItemId: string;
  procedureName: string;
  status: "planned" | "in_progress" | "completed";
  cost: number;
  notes: string;
  warning?: string;
}

export type VoiceParseResult =
  | { kind: "control"; action: VoiceControlAction; raw: string }
  | {
      kind: "entries";
      entries: ParsedOdontogramDraft[];
      ignoredSegments: string[];
      raw: string;
    }
  | { kind: "unrecognized"; reason: string; raw: string };

const VALID_TOOTH_SET = new Set<number>([...PERMANENT_TOOTH_NUMBERS, ...DECIDUOUS_TOOTH_NUMBERS]);

const MOLAR_TOOTH_SET = new Set<number>([16, 17, 18, 26, 27, 28, 36, 37, 38, 46, 47, 48]);

const UPPER_PREMOLAR_TOOTH_SET = new Set<number>([14, 15, 24, 25]);

const UNIT_WORDS: Record<string, number> = {
  zero: 0,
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
};

const TEEN_WORDS: Record<string, number> = {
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

const TENS_WORDS: Record<string, number> = {
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
};

const FACE_COUNT_WORDS: Record<string, number> = {
  uma: 1,
  um: 1,
  duas: 2,
  dois: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
};

const CONTROL_PHRASES: Array<{ action: VoiceControlAction; phrases: string[] }> = [
  {
    action: "undo",
    phrases: ["desfazer", "apagar ultimo", "remover ultimo", "cancelar ultimo", "voltar"],
  },
  {
    action: "clear",
    phrases: ["limpar", "limpar fila", "limpar tudo", "cancelar tudo"],
  },
  {
    action: "save_all",
    phrases: ["salvar", "salvar tudo", "confirmar", "confirmar tudo", "gravar", "gravar tudo"],
  },
  {
    action: "stop",
    phrases: ["parar", "pausar", "parar ditado", "encerrar", "encerrar ditado"],
  },
];

const COMPOUND_SURFACE_RULES: Array<{ pattern: RegExp; codes: SurfaceCode[] }> = [
  { pattern: /\bmesio[\s-]*ocluso[\s-]*distal\b/g, codes: ["M", "O", "D"] },
  { pattern: /\bmesio[\s-]*oclusal\b/g, codes: ["M", "O"] },
  { pattern: /\bocluso[\s-]*mesial\b/g, codes: ["O", "M"] },
  { pattern: /\bdisto[\s-]*oclusal\b/g, codes: ["D", "O"] },
  { pattern: /\bocluso[\s-]*distal\b/g, codes: ["O", "D"] },
  { pattern: /\bmesio[\s-]*incisal\b/g, codes: ["M", "O"] },
  { pattern: /\bdisto[\s-]*incisal\b/g, codes: ["D", "O"] },
  { pattern: /\bvestibulo[\s-]*oclusal\b/g, codes: ["V", "O"] },
  { pattern: /\bocluso[\s-]*vestibular\b/g, codes: ["O", "V"] },
  { pattern: /\bocluso[\s-]*(?:palatina|palatino|lingual)\b/g, codes: ["O", "L"] },
  { pattern: /\b(?:palato|linguo)[\s-]*oclusal\b/g, codes: ["L", "O"] },
  { pattern: /\bmesio[\s-]*vestibular\b/g, codes: ["M", "V"] },
  { pattern: /\bvestibulo[\s-]*mesial\b/g, codes: ["V", "M"] },
  { pattern: /\bdisto[\s-]*vestibular\b/g, codes: ["D", "V"] },
  { pattern: /\bvestibulo[\s-]*distal\b/g, codes: ["V", "D"] },
  { pattern: /\bmesio[\s-]*(?:palatina|palatino|lingual)\b/g, codes: ["M", "L"] },
  { pattern: /\bdisto[\s-]*(?:palatina|palatino|lingual)\b/g, codes: ["D", "L"] },
];

const SINGLE_SURFACE_WORD_RULES: Array<{ pattern: RegExp; code: SurfaceCode }> = [
  { pattern: /\bvestibular(?:es)?\b/g, code: "V" },
  { pattern: /\b(?:lingual|linguais|palatina|palatino|palatal|palatinas)\b/g, code: "L" },
  { pattern: /\bmesial\b/g, code: "M" },
  { pattern: /\bdistal\b/g, code: "D" },
  { pattern: /\b(?:oclusal|oclusais|incisal|incisais)\b/g, code: "O" },
];

const PREPOSITION_FOLLOWERS = new Set([
  "dente",
  "elemento",
  "paciente",
  "lado",
  "quadrante",
  "canal",
  "arco",
  "terco",
  "meio",
]);

let draftCounter = 0;

function nextDraftId(): string {
  draftCounter += 1;
  return `voice-draft-${Date.now()}-${draftCounter}`;
}

export function normalizeVoiceText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeControlText(value: string): string {
  return normalizeVoiceText(value)
    .replace(/[.,!?;:]+$/g, "")
    .trim();
}

function findControlAction(raw: string): VoiceControlAction | null {
  const norm = normalizeControlText(raw);
  if (!norm) return null;
  for (const item of CONTROL_PHRASES) {
    if (item.phrases.includes(norm)) {
      return item.action;
    }
  }
  return null;
}

function splitSegments(raw: string): string[] {
  const chunks = raw
    .split(/[;\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const chunk of chunks) {
    let toothMentionCount = 0;
    const expanded = chunk.replace(
      /(?:,\s*|\.\s+|\s+e\s+|\s+)?\b(?:dente|elemento)\b/gi,
      (match) => {
        toothMentionCount += 1;
        if (toothMentionCount === 1) {
          return match;
        }
        // Remove leading separator (", ", ". ", " e ", or whitespace) when starting a new tooth segment
        const keywordOnly = match.replace(/^(?:,\s*|\.\s+|\s+e\s+|\s+)/i, "");
        return `|${keywordOnly}`;
      },
    );

    for (const part of expanded.split("|")) {
      const trimmed = part.trim().replace(/^[,.\s]+|[,.\s]+$/g, "");
      if (trimmed) result.push(trimmed);
    }
  }

  return result;
}

function convertSpokenNumbersForTooth(norm: string): string {
  let out = norm;

  // Teens (11..18)
  for (const [word, num] of Object.entries(TEEN_WORDS)) {
    out = out.replace(new RegExp(`\\b${word}\\b`, "g"), String(num));
  }

  // Compound tens (21..88): "vinte e um" -> "21"
  for (const [tensWord, tensVal] of Object.entries(TENS_WORDS)) {
    for (const [unitWord, unitVal] of Object.entries(UNIT_WORDS)) {
      if (unitVal >= 1 && unitVal <= 8) {
        const combined = tensVal + unitVal;
        out = out.replace(
          new RegExp(`\\b${tensWord}\\s+(?:e\\s+)?${unitWord}\\b`, "g"),
          String(combined),
        );
      }
    }
  }

  // Digit-by-digit after "dente" / "elemento" / "no" (ex: "dente um seis" -> "dente 16")
  const digitNames = Object.keys(UNIT_WORDS).join("|");
  const digitPairRegex = new RegExp(
    `\\b(dente|elemento)\\s+(${digitNames})\\s+(${digitNames})\\b`,
    "g",
  );
  out = out.replace(digitPairRegex, (_m, prefix, d1, d2) => {
    const v1 = UNIT_WORDS[d1];
    const v2 = UNIT_WORDS[d2];
    if (v1 >= 1 && v1 <= 8 && v2 >= 1 && v2 <= 8) {
      return `${prefix} ${v1}${v2}`;
    }
    return _m;
  });

  // Also handle digit-by-digit where numerals were spaced ("dente 1 6" -> "dente 16")
  out = out.replace(/\b(dente|elemento)\s+([1-8])\s+([1-8])\b/g, "$1 $2$3");

  return out;
}

function extractToothNumber(normSegment: string): {
  toothNumber: number | null;
  invalidCandidate: number | null;
  afterToothText: string;
} {
  const prepared = convertSpokenNumbersForTooth(normSegment);

  // 1. Prefer number right after "dente" / "elemento" / "no" / "nº"
  const explicitMatch = prepared.match(/\b(?:dente|elemento|no|na|n\.?\s*o?|numero)\s+(\d{2})\b/);
  if (explicitMatch) {
    const num = Number(explicitMatch[1]);
    if (VALID_TOOTH_SET.has(num)) {
      const idx = (explicitMatch.index ?? 0) + explicitMatch[0].length;
      return {
        toothNumber: num,
        invalidCandidate: null,
        afterToothText: prepared.slice(idx).trim(),
      };
    }
    return { toothNumber: null, invalidCandidate: num, afterToothText: prepared };
  }

  // 2. Fallback: first 2-digit number in segment
  const anyTwoDigit = prepared.match(/\b(\d{2})\b/);
  if (anyTwoDigit) {
    const num = Number(anyTwoDigit[1]);
    if (VALID_TOOTH_SET.has(num)) {
      const idx = (anyTwoDigit.index ?? 0) + anyTwoDigit[0].length;
      return {
        toothNumber: num,
        invalidCandidate: null,
        afterToothText: prepared.slice(idx).trim(),
      };
    }
    return { toothNumber: null, invalidCandidate: num, afterToothText: prepared };
  }

  return { toothNumber: null, invalidCandidate: null, afterToothText: prepared };
}

function extractDeclaredFaceCount(normSegment: string): number | null {
  const match = normSegment.match(
    /\b(\d+|um|uma|dois|duas|tres|quatro|cinco)\s*(?:ou\s+mais\s*)?faces?\b/,
  );
  if (match) {
    const token = match[1];
    const num = /^\d+$/.test(token) ? Number(token) : (FACE_COUNT_WORDS[token] ?? null);
    if (num && num >= 1 && num <= 5) {
      return num;
    }
  }
  if (/\bcomplexa\b/.test(normSegment)) {
    return 3;
  }
  return null;
}

function mapSurfaceChar(ch: string): SurfaceCode | null {
  const u = ch.toUpperCase();
  if (u === "V") return "V";
  if (u === "L" || u === "P") return "L";
  if (u === "M") return "M";
  if (u === "D") return "D";
  if (u === "O" || u === "I") return "O";
  return null;
}

function pushCodes(target: SurfaceCode[], seen: Set<SurfaceCode>, codes: SurfaceCode[]) {
  for (const c of codes) {
    if (!seen.has(c)) {
      seen.add(c);
      target.push(c);
    }
  }
}

function extractSurfaces(fullNorm: string, afterToothText: string): SurfaceCode[] {
  const matches: Array<{ index: number; codes: SurfaceCode[] }> = [];

  const scanFullAndCompounds = (text: string, baseOffset: number) => {
    // 1. Compound clinical terms (e.g. "mesio-ocluso-distal", "disto-oclusal")
    for (const rule of COMPOUND_SURFACE_RULES) {
      rule.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.pattern.exec(text)) !== null) {
        matches.push({ index: baseOffset + m.index, codes: rule.codes });
      }
    }

    // 2. Full surface names anywhere in segment (safe from prepositions)
    for (const rule of SINGLE_SURFACE_WORD_RULES) {
      rule.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.pattern.exec(text)) !== null) {
        matches.push({ index: baseOffset + m.index, codes: [rule.code] });
      }
    }
  };

  // Full words before tooth (e.g. "cárie mesial oclusal no dente 16")
  const beforeToothLen = Math.max(0, fullNorm.length - afterToothText.length);
  const beforeToothText = fullNorm.slice(0, beforeToothLen);
  scanFullAndCompounds(beforeToothText, 0);
  scanFullAndCompounds(afterToothText, beforeToothLen);

  // Strip already-matched full words from afterToothText to avoid double-reading
  let cleanAfter = afterToothText;
  for (const rule of COMPOUND_SURFACE_RULES) {
    cleanAfter = cleanAfter.replace(rule.pattern, (s) => " ".repeat(s.length));
  }
  for (const rule of SINGLE_SURFACE_WORD_RULES) {
    cleanAfter = cleanAfter.replace(rule.pattern, (s) => " ".repeat(s.length));
  }

  // Tokenize cleanAfter to safely detect "do", "modo", combined acronyms ("DO", "MOD"), and single letters
  const tokenRegex = /[a-z0-9]+/g;
  const tokens: Array<{ word: string; index: number }> = [];
  let tm: RegExpExecArray | null;
  while ((tm = tokenRegex.exec(cleanAfter)) !== null) {
    tokens.push({ word: tm[0], index: tm.index });
  }

  const consumedTokenIndices = new Set<number>();

  // Handle multi-token phonetic sequences first (e.g. "de o", "d o", "m o d", "m o")
  for (let i = 0; i < tokens.length; i++) {
    const w0 = tokens[i].word;
    const w1 = tokens[i + 1]?.word;
    const w2 = tokens[i + 2]?.word;

    if (w0 === "m" && w1 === "o" && w2 === "d") {
      matches.push({ index: beforeToothLen + tokens[i].index, codes: ["M", "O", "D"] });
      consumedTokenIndices.add(i);
      consumedTokenIndices.add(i + 1);
      consumedTokenIndices.add(i + 2);
      i += 2;
      continue;
    }

    if ((w0 === "de" || w0 === "d") && (w1 === "o" || w1 === "0")) {
      matches.push({ index: beforeToothLen + tokens[i].index, codes: ["D", "O"] });
      consumedTokenIndices.add(i);
      consumedTokenIndices.add(i + 1);
      i += 1;
      continue;
    }

    if ((w0 === "m" || w0 === "eme") && (w1 === "o" || w1 === "0")) {
      matches.push({ index: beforeToothLen + tokens[i].index, codes: ["M", "O"] });
      consumedTokenIndices.add(i);
      consumedTokenIndices.add(i + 1);
      i += 1;
      continue;
    }

    if (w0 === "o" && (w1 === "d" || w1 === "de")) {
      matches.push({ index: beforeToothLen + tokens[i].index, codes: ["O", "D"] });
      consumedTokenIndices.add(i);
      consumedTokenIndices.add(i + 1);
      i += 1;
      continue;
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    if (consumedTokenIndices.has(i)) continue;
    const { word, index } = tokens[i];
    const nextWord = tokens[i + 1]?.word;
    const prevWord = tokens[i - 1]?.word;

    // Avoid Portuguese preposition "do <noun>"
    if (word === "do") {
      if (nextWord && PREPOSITION_FOLLOWERS.has(nextWord)) {
        continue;
      }
      matches.push({ index: beforeToothLen + index, codes: ["D", "O"] });
      continue;
    }

    if (word === "modo") {
      // "modo" happens frequently in pt-BR STT for "M O D"
      if (prevWord === "face" || prevWord === "faces" || !nextWord || nextWord === "carie") {
        matches.push({ index: beforeToothLen + index, codes: ["M", "O", "D"] });
      }
      continue;
    }

    // Combined surface acronyms of 2 to 5 chars exclusively from [modvlpi]
    if (/^[modvlpi]{2,5}$/.test(word) && word !== "di" && word !== "vi") {
      // Guard against common Portuguese words composed only of those letters
      const PT_NON_SURFACE_WORDS = new Set([
        "do",
        "da",
        "de",
        "di",
        "em",
        "oo",
        "oi",
        "ou",
        "mim",
        "ido",
        "lido",
        "mido",
        "dolo",
        "polo",
        "limpo",
        "olho",
        "ovido",
        "povo",
        "vivo",
        "mimo",
        "domo",
        "lodo",
      ]);
      if (!PT_NON_SURFACE_WORDS.has(word)) {
        const mapped = word
          .split("")
          .map(mapSurfaceChar)
          .filter((c): c is SurfaceCode => c !== null);
        if (mapped.length >= 2) {
          matches.push({ index: beforeToothLen + index, codes: mapped });
          continue;
        }
      }
    }

    // Explicit "di" or "vi" when immediately after face/faces or end of segment
    if (
      (word === "di" || word === "vi") &&
      (prevWord === "face" || prevWord === "faces" || !nextWord)
    ) {
      const mapped = word
        .split("")
        .map(mapSurfaceChar)
        .filter((c): c is SurfaceCode => c !== null);
      matches.push({ index: beforeToothLen + index, codes: mapped });
      continue;
    }

    // Single isolated letter [modvlpi] after tooth
    if (/^[modvlpi]$/.test(word)) {
      if (word === "o" && nextWord && PREPOSITION_FOLLOWERS.has(nextWord)) {
        continue;
      }
      const mapped = mapSurfaceChar(word);
      if (mapped) {
        matches.push({ index: beforeToothLen + index, codes: [mapped] });
      }
    }
  }

  matches.sort((a, b) => a.index - b.index);
  const result: SurfaceCode[] = [];
  const seen = new Set<SurfaceCode>();
  for (const m of matches) {
    pushCodes(result, seen, m.codes);
  }
  return result;
}

function findCatalogItem(
  catalog: ClinicalProcedureCatalogItem[],
  preferredId: string,
  fallbackSearchTokens: string[],
): ClinicalProcedureCatalogItem | null {
  const byId = catalog.find((item) => item.id === preferredId);
  if (byId) return byId;

  const byTokens = catalog.find((item) => {
    const haystack = normalizeVoiceText(`${item.name} ${item.category}`);
    return fallbackSearchTokens.every((t) => haystack.includes(t));
  });
  return byTokens || null;
}

export function selectRestorativeProcedureByFaceCount(
  catalog: ClinicalProcedureCatalogItem[],
  faceCount: number,
  patientInsurance?: string | null,
): { item: ClinicalProcedureCatalogItem | null; cost: number } {
  let item: ClinicalProcedureCatalogItem | null = null;

  if (faceCount >= 3) {
    item = findCatalogItem(catalog, "proc-restauracao-resina-3f", ["restauracao", "resina", "3"]);
  } else if (faceCount === 2) {
    item = findCatalogItem(catalog, "proc-restauracao-resina-2f", ["restauracao", "resina", "2"]);
  } else {
    item = findCatalogItem(catalog, "proc-restauracao-resina-1f", ["restauracao", "resina", "1"]);
  }

  if (!item) {
    item = findCatalogItem(catalog, "proc-restauracao-resina-1f", ["restauracao", "resina"]);
  }

  const cost = item ? getSuggestedProcedurePrice(item, patientInsurance) : 0;
  return { item, cost };
}

function selectProcedureForSegment(
  normSegment: string,
  toothNumber: number,
  surfaces: SurfaceCode[],
  declaredFaceCount: number | null,
  catalog: ClinicalProcedureCatalogItem[],
): ClinicalProcedureCatalogItem | null {
  // 1. Dente ausente / extraído
  if (/\b(?:ausente|extraido|faltando)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-dente-ausente", ["ausente"]);
  }

  // 2. Exodontia / Extração
  if (/\b(?:extracao|exodontia|extrair)\b/.test(normSegment)) {
    if (/\b(?:siso|incluso|terceiro molar)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-exodontia-siso", ["siso"]);
    }
    if (/\b(?:raiz|residual|radicular)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-exodontia-raiz", ["raiz", "residual"]);
    }
    if (toothNumber >= 51 && toothNumber <= 85) {
      return findCatalogItem(catalog, "proc-exodontia-deciduo", ["exodontia", "deciduo"]);
    }
    return findCatalogItem(catalog, "proc-exodontia-simples", ["exodontia", "simples"]);
  }

  // 3. Endodontia / Canal
  if (/\b(?:canal|endo|endodontia|pulpectomia)\b/.test(normSegment)) {
    if (MOLAR_TOOTH_SET.has(toothNumber)) {
      return findCatalogItem(catalog, "proc-endo-multirradicular", ["canal", "multirradicular"]);
    }
    if (UPPER_PREMOLAR_TOOTH_SET.has(toothNumber)) {
      return findCatalogItem(catalog, "proc-endo-birradicular", ["canal", "birradicular"]);
    }
    return findCatalogItem(catalog, "proc-endo-unirradicular", ["canal", "unirradicular"]);
  }

  // 4. Coroa
  if (/\bcoroa\s+provisoria\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-coroa-provisoria", ["coroa", "provisoria"]);
  }
  if (/\bcoroa\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-coroa-total", ["coroa", "total"]);
  }

  // 5. Faceta
  if (/\bfaceta\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-faceta-resina", ["faceta", "resina"]);
  }

  // 6. Selante
  if (/\bselante\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-selante-preventivo", ["selante"]);
  }

  // 7. Curativo / Forramento
  if (/\b(?:curativo|forramento|civ|dycal|provisorio)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-curativo-civ", ["curativo"]);
  }

  // 8. Padrão Dentística (cárie, restauração, resina, infiltração, troca, fratura, ou dente + faces)
  const effectiveFaceCount = surfaces.length > 0 ? surfaces.length : (declaredFaceCount ?? 1);
  return selectRestorativeProcedureByFaceCount(catalog, effectiveFaceCount).item;
}

function extractStatus(
  normSegment: string,
  defaultStatus: "planned" | "completed",
): "planned" | "in_progress" | "completed" {
  if (
    /\b(?:concluido|concluida|realizado|realizada|feito|feita|tratado|tratada)\b/.test(normSegment)
  ) {
    return "completed";
  }
  if (/\b(?:em andamento|andamento|iniciado|iniciada)\b/.test(normSegment)) {
    return "in_progress";
  }
  return defaultStatus;
}

function extractNotes(normSegment: string): string {
  const findings: string[] = [];
  if (/\b(?:carie|caries|cariado|cariada)\b/.test(normSegment)) {
    findings.push("Cárie");
  }
  if (/\b(?:troca|infiltracao|infiltrada|deficiente)\b/.test(normSegment)) {
    findings.push("Troca de restauração");
  }
  if (/\b(?:fratura|fraturado|fraturada|quebrado|quebrada)\b/.test(normSegment)) {
    findings.push("Fratura");
  }
  return findings.join(" · ");
}

export function isRestorativeCatalogItem(itemIdOrName: string): boolean {
  const norm = normalizeVoiceText(itemIdOrName);
  return (
    norm.startsWith("proc-restauracao-resina-") ||
    (norm.includes("restauracao") && norm.includes("resina composta"))
  );
}

export function parseOdontogramVoiceInput(
  transcript: string,
  options: {
    catalog: ClinicalProcedureCatalogItem[];
    patientInsurance?: string | null;
  },
): VoiceParseResult {
  const raw = transcript.trim();
  if (!raw) {
    return { kind: "unrecognized", reason: "Nenhum texto falado ou digitado.", raw };
  }

  const control = findControlAction(raw);
  if (control) {
    return { kind: "control", action: control, raw };
  }

  const catalog = options.catalog;
  if (!catalog || catalog.length === 0) {
    return {
      kind: "unrecognized",
      reason: "Catálogo de procedimentos vazio.",
      raw,
    };
  }

  const segments = splitSegments(raw);
  const entries: ParsedOdontogramDraft[] = [];
  const ignoredSegments: string[] = [];

  for (const segment of segments) {
    const normSegment = normalizeVoiceText(segment);
    const { toothNumber, invalidCandidate, afterToothText } = extractToothNumber(normSegment);

    if (!toothNumber) {
      if (invalidCandidate !== null) {
        ignoredSegments.push(`${segment} (dente ${invalidCandidate} inválido)`);
      } else {
        ignoredSegments.push(segment);
      }
      continue;
    }

    const declaredFaceCount = extractDeclaredFaceCount(normSegment);
    const surfaces = extractSurfaces(normSegment, afterToothText);

    const catalogItem = selectProcedureForSegment(
      normSegment,
      toothNumber,
      surfaces,
      declaredFaceCount,
      catalog,
    );

    if (!catalogItem) {
      ignoredSegments.push(segment);
      continue;
    }

    const status = extractStatus(normSegment, catalogItem.defaultStatus);
    const cost = getSuggestedProcedurePrice(catalogItem, options.patientInsurance);
    const notes = extractNotes(normSegment);

    let warning: string | undefined;
    if (
      declaredFaceCount !== null &&
      surfaces.length > 0 &&
      declaredFaceCount !== surfaces.length
    ) {
      warning = `Você falou ${declaredFaceCount} face(s), mas foram reconhecidas ${surfaces.length} (${surfaces.join(", ")}). Confira antes de salvar.`;
    } else if (catalogItem.requiresSurfaces && surfaces.length === 0) {
      warning =
        "Nenhuma face específica reconhecida. Selecione as faces (O, M, D, V, L) antes de salvar.";
    }

    entries.push({
      id: nextDraftId(),
      rawSegment: segment,
      toothNumber,
      surfaces,
      declaredFaceCount,
      catalogItemId: catalogItem.id,
      procedureName: catalogItem.name,
      status,
      cost,
      notes,
      warning,
    });
  }

  if (entries.length === 0) {
    return {
      kind: "unrecognized",
      reason:
        ignoredSegments.length > 0
          ? `Não identifiquei um dente FDI válido em: "${ignoredSegments[0]}". Ex.: "dente 16 2 faces DO".`
          : 'Não identifiquei dente ou faces. Tente dizer: "dente 16 2 faces DO".',
      raw,
    };
  }

  return {
    kind: "entries",
    entries,
    ignoredSegments,
    raw,
  };
}
