import {
  DECIDUOUS_TOOTH_NUMBERS,
  PERMANENT_TOOTH_NUMBERS,
  getSuggestedProcedurePrice,
  isToothNumber,
  targetTypeToDefaultToothNumber,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";

export type SurfaceCode = "O" | "M" | "D" | "V" | "L";

export type VoiceControlAction = "undo" | "clear" | "save_all" | "stop";

export interface ParsedOdontogramDraft {
  id: string;
  rawSegment: string;
  toothNumber: number; // 0..4 para regiões gerais ou 11..48 / 51..85 para dentes FDI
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

/** Palavras genéricas demais para casar um procedimento da tabela isoladamente. */
const GENERIC_CATALOG_STOPWORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "com",
  "sem",
  "para",
  "por",
  "pelo",
  "pela",
  "uma",
  "uns",
  "umas",
  "que",
  "mais",
  "ou",
  "ao",
  "aos",
  "dente",
  "elemento",
  "face",
  "faces",
  "regiao",
  "boca",
  "toda",
  "geral",
  "arcada",
  "superior",
  "inferior",
  "sextante",
  "sextantes",
  "consulta",
  "tratamento",
  "procedimento",
  "atendimento",
  "clinica",
  "clinico",
  "dental",
  "odontologico",
  "odontologica",
  "sessao",
  "simples",
  "total",
  "parcial",
  "direta",
  "composta",
  "preventivo",
  "preventiva",
  "terapeutica",
  "mensal",
  "inicial",
  "registro",
  "odontograma",
  "concluido",
  "concluida",
  "realizado",
  "realizada",
  "feito",
  "feita",
  "planejado",
  "planejada",
  "andamento",
  "iniciado",
  "iniciada",
  "estetica",
  "estetico",
  "infantil",
  "permanente",
  "adicional",
  "plano",
  "oclusal",
  "oclusais",
  "mesial",
  "distal",
  "vestibular",
  "vestibulares",
  "lingual",
  "linguais",
  "palatina",
  "palatino",
  "palatal",
  "palatinas",
  "incisal",
  "incisais",
]);

/** Palavras-chave que caracterizam procedimentos de Dentística (restauração por faces). */
const RESTORATIVE_HINT_REGEX =
  /\b(?:carie|caries|cariado|cariada|restauracao|restaurar|resina|infiltracao|infiltrada|troca|deficiente|fratura|fraturado|fraturada|quebrado|quebrada)\b/;

/** Palavras-chave de procedimentos que podem ser ditados sem número de dente (para segmentação). */
const STANDALONE_PROC_HINT_REGEX =
  /\b(?:raspagem|tartarectomia|tartaro|alisamento|curetagem|gengivoplastia|gengivectomia|aumento\s+de\s+coroa|profilaxia|limpeza|fluor|atf|ohb|avaliacao|planejamento|clareamento|dentflex|ppr|protese|dentadura|placa|bruxismo|alinhador(?:es)?|esthetic\s+aligner|setup|manutencao\s+ortodontica|manutencao\s+orto|aparelho|ortodontia|toxina|botox|fios?\s+pdo|pdo|bioestimulacao|preenchimento|hialuronico|odontopediatria|condicionamento|laserterapia|laser|radiografia|periapical|interproximal|raio\s*x|rx|urgencia|alivio\s+de\s+dor)\b/;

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
    .replace(/[()[\]{}/–—]/g, " ")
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

function extractSignificantTokens(normText: string): string[] {
  return normText
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !GENERIC_CATALOG_STOPWORDS.has(token));
}

function tokensMatch(spokenToken: string, catalogToken: string): number {
  if (spokenToken === catalogToken) return 3;
  // Plurais / gênero simples ou radical clínico (ex.: "raspagem"/"raspagens", "implante"/"implantes")
  if (spokenToken.length >= 5 && catalogToken.length >= 5) {
    if (spokenToken.startsWith(catalogToken) || catalogToken.startsWith(spokenToken)) {
      return 2;
    }
    if (spokenToken.slice(0, 5) === catalogToken.slice(0, 5)) {
      return 1.5;
    }
  }
  return 0;
}

function matchCatalogByText(
  normSegment: string,
  catalog: ClinicalProcedureCatalogItem[],
  onlyCustom = false,
): ClinicalProcedureCatalogItem | null {
  const candidates = onlyCustom ? catalog.filter((item) => item.isCustom) : catalog;
  if (candidates.length === 0) return null;

  // Remove prefixos de dente/região/status para pontuar o nome real do procedimento
  const stripped = normSegment
    .replace(/\b(?:dente|elemento|no|na|numero)\s+\d{2}\b/g, " ")
    .replace(/\b\d+\s*(?:ou\s+mais\s*)?faces?\b/g, " ")
    .replace(/\b(?:arcada\s+(?:superior|inferior)|boca\s+toda|sextantes?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const spokenTokens = extractSignificantTokens(stripped);
  const fullNormalized = stripped || normSegment;

  let bestItem: ClinicalProcedureCatalogItem | null = null;
  let bestScore = 0;

  for (const item of candidates) {
    const normCode = normalizeVoiceText(item.code || "");
    if (normCode.length >= 4 && new RegExp(`\\b${normCode}\\b`).test(normSegment)) {
      return item;
    }

    const normName = normalizeVoiceText(item.name);
    let score = 0;

    if (normName.length >= 4 && fullNormalized.includes(normName)) {
      score = 100 + normName.length;
    } else if (spokenTokens.length > 0) {
      const nameTokens = extractSignificantTokens(normName);
      if (nameTokens.length === 0) continue;

      let matchedPoints = 0;
      let matchedCount = 0;
      for (const nt of nameTokens) {
        let bestForToken = 0;
        for (const st of spokenTokens) {
          const pts = tokensMatch(st, nt);
          if (pts > bestForToken) bestForToken = pts;
        }
        if (bestForToken > 0) {
          matchedPoints += bestForToken;
          matchedCount += 1;
        }
      }

      if (matchedCount === 0) continue;

      // Exige pelo menos um match exato (3 pts) ou 2+ tokens convergentes
      const coverage = matchedCount / nameTokens.length;
      if (matchedPoints >= 3 || (matchedCount >= 2 && coverage >= 0.5)) {
        score = matchedPoints * 10 + coverage * 15 + (item.isCustom ? 2 : 0);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 30 ? bestItem : null;
}

function looksLikeStandaloneProcedure(rawChunk: string, catalog: ClinicalProcedureCatalogItem[]) {
  const norm = normalizeVoiceText(rawChunk);
  if (!norm) return false;
  if (/\b(?:dente|elemento)\b/.test(norm)) return true;
  if (STANDALONE_PROC_HINT_REGEX.test(norm)) return true;
  if (
    /\b(?:extracao|exodontia|extrair|canal|endo|endodontia|pulpectomia|coroa|faceta|selante|curativo|forramento|ausente)\b/.test(
      norm,
    )
  ) {
    return true;
  }
  return matchCatalogByText(norm, catalog) !== null;
}

function isBareToothPrefix(rawChunk: string): boolean {
  const prepared = convertSpokenNumbersForTooth(normalizeVoiceText(rawChunk));
  return /^(?:no\s+|na\s+)?(?:dente|elemento)?\s*\d{2}$/.test(prepared.trim());
}

function splitSegments(raw: string, catalog: ClinicalProcedureCatalogItem[]): string[] {
  const primaryChunks = raw
    .split(/[;\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const afterToothSplit: string[] = [];
  for (const chunk of primaryChunks) {
    // 1. Se começar com procedimento independente seguido de "e dente XX" / ", dente XX", separa antes do 1º dente
    const leadingProcPlusTooth = chunk.match(
      /^(.+?)(?:,\s*|\s+e\s+)(\b(?:dente|elemento)\b[\s\S]*)$/i,
    );
    let workingChunks: string[];
    if (
      leadingProcPlusTooth &&
      !isBareToothPrefix(leadingProcPlusTooth[1]) &&
      !RESTORATIVE_HINT_REGEX.test(normalizeVoiceText(leadingProcPlusTooth[1])) &&
      looksLikeStandaloneProcedure(leadingProcPlusTooth[1], catalog)
    ) {
      workingChunks = [leadingProcPlusTooth[1].trim(), leadingProcPlusTooth[2].trim()];
    } else {
      workingChunks = [chunk];
    }

    // 2. Separa múltiplas menções de "dente" / "elemento" dentro do mesmo trecho
    for (const sub of workingChunks) {
      let toothMentionCount = 0;
      const expanded = sub.replace(
        /(?:,\s*|\.\s+|\s+e\s+|\s+)?\b(?:dente|elemento)\b/gi,
        (match) => {
          toothMentionCount += 1;
          if (toothMentionCount === 1) {
            return match;
          }
          const keywordOnly = match.replace(/^(?:,\s*|\.\s+|\s+e\s+|\s+)/i, "");
          return `|${keywordOnly}`;
        },
      );

      for (const part of expanded.split("|")) {
        const trimmed = part.trim().replace(/^[,.\s]+|[,.\s]+$/g, "");
        if (trimmed) afterToothSplit.push(trimmed);
      }
    }
  }

  // 3. Separa listas separadas por vírgula entre procedimentos distintos
  //    (ex.: "raspagem, profilaxia, clareamento" ou "dente 16 2 faces DO, raspagem"),
  //    sem quebrar "Dente 16, 2 faces DO", "Dente 24, cárie MO", "Dente 11, faceta V" nem "raspagem, concluído".
  const result: string[] = [];
  for (const piece of afterToothSplit) {
    const commaParts = piece
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);

    if (commaParts.length <= 1) {
      // Também separa "<dente + faces> e <procedimento geral>" (ex.: "dente 16 DO e raspagem")
      const toothThenGeneral = piece.match(/^(.+?)\s+e\s+(.+)$/i);
      if (
        toothThenGeneral &&
        extractToothNumber(normalizeVoiceText(toothThenGeneral[1])).toothNumber !== null &&
        !isBareToothPrefix(toothThenGeneral[1]) &&
        STANDALONE_PROC_HINT_REGEX.test(normalizeVoiceText(toothThenGeneral[2]))
      ) {
        result.push(toothThenGeneral[1].trim(), toothThenGeneral[2].trim());
      } else {
        result.push(piece);
      }
      continue;
    }

    let current = commaParts[0];
    for (let i = 1; i < commaParts.length; i++) {
      const nextPart = commaParts[i];
      const shouldSplit =
        !isBareToothPrefix(current) && looksLikeStandaloneProcedure(nextPart, catalog);

      if (shouldSplit) {
        result.push(current);
        current = nextPart;
      } else {
        current = `${current}, ${nextPart}`;
      }
    }
    if (current.trim()) {
      result.push(current.trim());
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

  // Digit-by-digit after "dente" / "elemento" (ex: "dente um seis" -> "dente 16")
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

  // 2. Fallback: first 2-digit number not followed by clinical dosage/unit words (ex.: "50 unidades", "35 %", "15 dias")
  const cleanedForUnits = prepared.replace(
    /\b\d{2}\s*(?:unidades?|u\b|ml|mg|%|por\s+cento|minutos?|min\b|dias?|meses?|reais?)\b/g,
    " ",
  );
  const anyTwoDigit = cleanedForUnits.match(/\b(\d{2})\b/);
  if (anyTwoDigit) {
    const num = Number(anyTwoDigit[1]);
    if (VALID_TOOTH_SET.has(num)) {
      const idx = (anyTwoDigit.index ?? 0) + anyTwoDigit[0].length;
      return {
        toothNumber: num,
        invalidCandidate: null,
        afterToothText: cleanedForUnits.slice(idx).trim(),
      };
    }
    return { toothNumber: null, invalidCandidate: num, afterToothText: prepared };
  }

  return { toothNumber: null, invalidCandidate: null, afterToothText: prepared };
}

/** Detecta região geral falada explicitamente (0..4 conforme REGION_OPTIONS em procedures.ts). */
function extractExplicitRegionCode(normSegment: string): number | null {
  if (/\b(?:terco\s+superior|face|facial|rosto|hof|labial|labios?)\b/.test(normSegment)) {
    return 3; // Face / HOF
  }
  if (/\b(?:arcada\s+superior|maxila|superior)\b/.test(normSegment)) {
    return 1; // Arcada Superior
  }
  if (/\b(?:arcada\s+inferior|mandibula|inferior)\b/.test(normSegment)) {
    return 2; // Arcada Inferior
  }
  if (/\b(?:sextantes?|por\s+sextante|periodontia)\b/.test(normSegment)) {
    return 4; // Sextantes / Periodontia
  }
  if (/\b(?:boca\s+toda|boca\s+inteira|ambas\s+as?\s+arcadas?|geral)\b/.test(normSegment)) {
    return 0; // Boca Toda / Geral
  }
  return null;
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
    for (const rule of COMPOUND_SURFACE_RULES) {
      rule.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.pattern.exec(text)) !== null) {
        matches.push({ index: baseOffset + m.index, codes: rule.codes });
      }
    }

    for (const rule of SINGLE_SURFACE_WORD_RULES) {
      rule.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.pattern.exec(text)) !== null) {
        matches.push({ index: baseOffset + m.index, codes: [rule.code] });
      }
    }
  };

  const beforeToothLen = Math.max(0, fullNorm.length - afterToothText.length);
  const beforeToothText = fullNorm.slice(0, beforeToothLen);
  scanFullAndCompounds(beforeToothText, 0);
  scanFullAndCompounds(afterToothText, beforeToothLen);

  let cleanAfter = afterToothText;
  for (const rule of COMPOUND_SURFACE_RULES) {
    cleanAfter = cleanAfter.replace(rule.pattern, (s) => " ".repeat(s.length));
  }
  for (const rule of SINGLE_SURFACE_WORD_RULES) {
    cleanAfter = cleanAfter.replace(rule.pattern, (s) => " ".repeat(s.length));
  }

  const tokenRegex = /[a-z0-9]+/g;
  const tokens: Array<{ word: string; index: number }> = [];
  let tm: RegExpExecArray | null;
  while ((tm = tokenRegex.exec(cleanAfter)) !== null) {
    tokens.push({ word: tm[0], index: tm.index });
  }

  const consumedTokenIndices = new Set<number>();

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

    if (word === "do") {
      if (nextWord && PREPOSITION_FOLLOWERS.has(nextWord)) {
        continue;
      }
      matches.push({ index: beforeToothLen + index, codes: ["D", "O"] });
      continue;
    }

    if (word === "modo") {
      if (prevWord === "face" || prevWord === "faces" || !nextWord || nextWord === "carie") {
        matches.push({ index: beforeToothLen + index, codes: ["M", "O", "D"] });
      }
      continue;
    }

    if (/^[modvlpi]{2,5}$/.test(word) && word !== "di" && word !== "vi") {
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
        "pdo",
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

export type RestorativeMaterial = "resina" | "ionomero";

/** Material da restauração já escolhida, para manter ao trocar a quantidade de faces. */
export function restorativeMaterialOf(itemIdOrName: string): RestorativeMaterial {
  return normalizeVoiceText(itemIdOrName).includes("ionomero") ? "ionomero" : "resina";
}

/** "restauração em ionômero/CIV", sem confundir com o curativo provisório de CIV. */
function isIonomerRestoration(normSegment: string): boolean {
  return (
    /\b(?:restauracao|restaurar)\b/.test(normSegment) &&
    /\b(?:ionomero|civ)\b/.test(normSegment) &&
    !/\b(?:curativo|forramento|dycal|provisori[oa])\b/.test(normSegment)
  );
}

export function selectRestorativeProcedureByFaceCount(
  catalog: ClinicalProcedureCatalogItem[],
  faceCount: number,
  patientInsurance?: string | null,
  material: RestorativeMaterial = "resina",
): { item: ClinicalProcedureCatalogItem | null; cost: number } {
  const faces = faceCount >= 3 ? "3" : faceCount === 2 ? "2" : "1";
  const idPrefix = `proc-restauracao-${material}-`;
  const item =
    findCatalogItem(catalog, `${idPrefix}${faces}f`, ["restauracao", material, faces]) ??
    findCatalogItem(catalog, `${idPrefix}1f`, ["restauracao", material]);

  const cost = item ? getSuggestedProcedurePrice(item, patientInsurance) : 0;
  return { item, cost };
}

function selectSpecificProcedure(
  normSegment: string,
  toothNumber: number | null,
  catalog: ClinicalProcedureCatalogItem[],
): ClinicalProcedureCatalogItem | null {
  // 0. Se a clínica cadastrou um procedimento customizado que casa diretamente, prioriza-o
  const customDirectMatch = matchCatalogByText(normSegment, catalog, true);
  if (customDirectMatch) {
    return customDirectMatch;
  }

  // 1. Periodontia (Raspagem supra/sub, Gengivoplastia)
  if (/\b(?:raspagem|tartarectomia|tartaro|alisamento\s+radicular|curetagem)\b/.test(normSegment)) {
    if (/\b(?:subgengival|sub\b|alisamento|radicular|curetagem|sextante)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-raspagem-sub", ["raspagem", "subgengival"]);
    }
    return findCatalogItem(catalog, "proc-raspagem-supra", ["raspagem", "supragengival"]);
  }
  if (/\b(?:gengivoplastia|gengivectomia|aumento\s+de\s+coroa)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-gengivoplastia", ["gengivoplastia"]);
  }

  // 2. Clínica Geral & Prevenção / Odontopediatria prevenção
  if (
    /\b(?:odontopediatria|condicionamento)\b/.test(normSegment) ||
    (/\b(?:profilaxia|limpeza|fluor)\b/.test(normSegment) &&
      /\b(?:infantil|crianca|pediatria|kids)\b/.test(normSegment))
  ) {
    return findCatalogItem(catalog, "proc-pediatria-prevencao", ["odontopediatria", "profilaxia"]);
  }
  if (/\b(?:profilaxia|limpeza|atf|ohb|aplicacao\s+de\s+fluor|fluor)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-profilaxia-atf", ["profilaxia"]);
  }
  if (
    /\b(?:avaliacao|planejamento\s+odontologico|exame\s+clinico|consulta\s+inicial)\b/.test(
      normSegment,
    )
  ) {
    if (!/\b(?:digital|setup|3d|alinhador)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-avaliacao-inicial", ["avaliacao"]);
    }
  }
  if (
    /\b(?:urgencia\s+endodontica|urgencia\s+endo|pulpectomia|medicacao\s+intracanal)\b/.test(
      normSegment,
    )
  ) {
    return findCatalogItem(catalog, "proc-urgencia-endo", ["urgencia", "endodontica"]);
  }
  if (/\b(?:urgencia|alivio\s+de\s+dor|emergencia)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-urgencia-alivio-dor", ["urgencia", "dor"]);
  }

  // 3. Dentística & Estética (Clareamento, Faceta, Selante, Curativo)
  if (/\bclareamento\b/.test(normSegment)) {
    if (
      /\b(?:consultorio|sessao)\b/.test(normSegment) &&
      !/\b(?:combinado|caseiro)\b/.test(normSegment)
    ) {
      return findCatalogItem(catalog, "proc-clareamento-consultorio", [
        "clareamento",
        "consultorio",
      ]);
    }
    return findCatalogItem(catalog, "proc-clareamento-combinado", ["clareamento", "combinado"]);
  }
  if (/\bfaceta\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-faceta-resina", ["faceta", "resina"]);
  }
  if (/\bselante\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-selante-preventivo", ["selante"]);
  }
  if (/\b(?:curativo|forramento|civ|dycal|provisorio|ionomero)\b/.test(normSegment)) {
    if (!/\bcoroa\b/.test(normSegment) && !isIonomerRestoration(normSegment)) {
      return findCatalogItem(catalog, "proc-curativo-civ", ["curativo"]);
    }
  }

  // 4. Dente ausente / extraído
  if (/\b(?:ausente|extraido|faltando)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-dente-ausente", ["ausente"]);
  }

  // 5. Cirurgia & Exodontia
  if (/\b(?:extracao|exodontia|extrair)\b/.test(normSegment)) {
    if (/\b(?:siso|incluso|terceiro\s+molar)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-exodontia-siso", ["siso"]);
    }
    if (/\b(?:raiz|residual|radicular)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-exodontia-raiz", ["raiz", "residual"]);
    }
    if (
      (toothNumber !== null && toothNumber >= 51 && toothNumber <= 85) ||
      /\b(?:deciduo|leite|infantil)\b/.test(normSegment)
    ) {
      return findCatalogItem(catalog, "proc-exodontia-deciduo", ["exodontia", "deciduo"]);
    }
    return findCatalogItem(catalog, "proc-exodontia-simples", ["exodontia", "simples"]);
  }

  // 6. Endodontia / Canal
  if (/\b(?:canal|endo|endodontia)\b/.test(normSegment)) {
    if (
      /\bmultirradicular\b/.test(normSegment) ||
      (toothNumber !== null && MOLAR_TOOTH_SET.has(toothNumber))
    ) {
      return findCatalogItem(catalog, "proc-endo-multirradicular", ["canal", "multirradicular"]);
    }
    if (
      /\bbirradicular\b/.test(normSegment) ||
      (toothNumber !== null && UPPER_PREMOLAR_TOOTH_SET.has(toothNumber))
    ) {
      return findCatalogItem(catalog, "proc-endo-birradicular", ["canal", "birradicular"]);
    }
    return findCatalogItem(catalog, "proc-endo-unirradicular", ["canal", "unirradicular"]);
  }

  // 7. Prótese & Reabilitação
  if (/\bcoroa\s+provisoria\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-coroa-provisoria", ["coroa", "provisoria"]);
  }
  if (/\bcoroa\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-coroa-total", ["coroa", "total"]);
  }
  if (
    /\b(?:dentflex|protese\s+(?:parcial\s+)?(?:removivel\s+)?flexivel|ppr\s+flexivel|flexivel)\b/.test(
      normSegment,
    )
  ) {
    return findCatalogItem(catalog, "proc-protese-dentflex", ["dentflex"]);
  }
  if (/\b(?:ppr|protese\s+parcial|estrutura\s+metalica|roach)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-protese-ppr", ["ppr"]);
  }
  if (/\b(?:protese\s+total|dentadura|pt\s+(?:superior|inferior))\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-protese-total", ["protese", "total"]);
  }
  if (
    /\b(?:placa\s+miorrelaxante|placa\s+(?:de\s+)?bruxismo|placa\s+oclusal|placa\s+atm|miorrelaxante|bruxismo|placa)\b/.test(
      normSegment,
    )
  ) {
    if (!/\b(?:toxina|botox|alinhador)\b/.test(normSegment)) {
      return findCatalogItem(catalog, "proc-placa-miorrelaxante", ["placa", "miorrelaxante"]);
    }
  }

  // 8. Ortodontia & Alinhadores
  if (/\b(?:setup|setup\s*3d|planejamento\s+digital)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-aligner-setup", ["setup"]);
  }
  if (/\b(?:esthetic\s+aligner|alinhador(?:es)?)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-aligner-manutencao", ["alinhadores"]);
  }
  if (
    /\b(?:manutencao\s+ortodontica|manutencao\s+orto|aparelho\s+ortodontico|ortodontia)\b/.test(
      normSegment,
    )
  ) {
    return findCatalogItem(catalog, "proc-manutencao-orto", ["manutencao", "ortodontica"]);
  }

  // 9. Harmonização Orofacial (HOF)
  if (/\b(?:toxina|botulinica|botox)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-hof-toxina", ["toxina"]);
  }
  if (/\b(?:fios?\s+(?:de\s+)?(?:sustentacao|pdo)|pdo|bioestimulacao)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-hof-fios-pdo", ["pdo"]);
  }
  if (/\b(?:preenchimento|acido\s+hialuronico|hialuronico)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-hof-preenchimento", ["preenchimento"]);
  }

  // 10. Radiologia & Laserterapia
  if (/\b(?:laserterapia|laser)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-laserterapia-sessao", ["laserterapia"]);
  }
  if (/\b(?:radiografia|periapical|interproximal|raio\s*x|rx)\b/.test(normSegment)) {
    return findCatalogItem(catalog, "proc-rx-periapical", ["radiografia"]);
  }

  // 11. Busca genérica por nome/código em toda a tabela (cobre novos procedimentos padrão ou editados)
  if (!RESTORATIVE_HINT_REGEX.test(normSegment)) {
    return matchCatalogByText(normSegment, catalog, false);
  }

  return null;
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
  if (/\b(?:planejado|planejada|a realizar|orcamento)\b/.test(normSegment)) {
    return "planned";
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
    /^proc-restauracao-(?:resina|ionomero)-/.test(norm) ||
    (norm.includes("restauracao") && /resina composta|ionomero de vidro/.test(norm))
  );
}

export function parseOdontogramVoiceInput(
  transcript: string,
  options: {
    catalog: ClinicalProcedureCatalogItem[];
    patientInsurance?: string | null;
    /** Quando usado no Plano de Tratamento, permite padronizar itens novos como "planned". */
    defaultStatusOverride?: "planned" | "completed";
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

  const segments = splitSegments(raw, catalog);
  const entries: ParsedOdontogramDraft[] = [];
  const ignoredSegments: string[] = [];

  for (const segment of segments) {
    const normSegment = normalizeVoiceText(segment);
    const { toothNumber, invalidCandidate, afterToothText } = extractToothNumber(normSegment);

    if (invalidCandidate !== null) {
      ignoredSegments.push(`${segment} (dente ${invalidCandidate} inválido)`);
      continue;
    }

    const specificItem = selectSpecificProcedure(normSegment, toothNumber, catalog);
    let catalogItem: ClinicalProcedureCatalogItem | null = specificItem;
    let resolvedToothNumber: number;
    let surfaces: SurfaceCode[] = [];
    let declaredFaceCount: number | null = null;
    let warning: string | undefined;

    if (toothNumber !== null) {
      // Dente FDI explícito
      resolvedToothNumber = toothNumber;
      declaredFaceCount = extractDeclaredFaceCount(normSegment);
      const rawSurfaces = extractSurfaces(normSegment, afterToothText);

      if (!catalogItem) {
        // Fallback Dentística (restauração em resina ou ionômero por quantidade de faces)
        const effectiveFaceCount =
          rawSurfaces.length > 0 ? rawSurfaces.length : (declaredFaceCount ?? 1);
        catalogItem = selectRestorativeProcedureByFaceCount(
          catalog,
          effectiveFaceCount,
          options.patientInsurance,
          isIonomerRestoration(normSegment) ? "ionomero" : "resina",
        ).item;
      }

      if (!catalogItem) {
        ignoredSegments.push(segment);
        continue;
      }

      surfaces = catalogItem.requiresSurfaces ? rawSurfaces : [];
      if (catalogItem.requiresSurfaces) {
        if (
          declaredFaceCount !== null &&
          surfaces.length > 0 &&
          declaredFaceCount !== surfaces.length
        ) {
          warning = `Você falou ${declaredFaceCount} face(s), mas foram reconhecidas ${surfaces.length} (${surfaces.join(", ")}). Confira antes de salvar.`;
        } else if (surfaces.length === 0) {
          warning =
            "Nenhuma face específica reconhecida. Selecione as faces (O, M, D, V, L) antes de salvar.";
        }
      }
    } else {
      // Sem número de dente: libera qualquer procedimento reconhecido da tabela
      if (!catalogItem) {
        ignoredSegments.push(segment);
        continue;
      }

      const explicitRegion = extractExplicitRegionCode(normSegment);
      if (explicitRegion !== null) {
        resolvedToothNumber = explicitRegion;
      } else if (catalogItem.defaultTargetType === "tooth") {
        resolvedToothNumber = 0; // Boca Toda / Geral até a doutora escolher o dente específico
        warning =
          "Procedimento dental sem número de dente informado. Selecione o dente ou região antes de salvar.";
      } else {
        resolvedToothNumber = targetTypeToDefaultToothNumber(catalogItem.defaultTargetType);
      }

      surfaces = [];
    }

    const baseDefaultStatus = options.defaultStatusOverride ?? catalogItem.defaultStatus;
    const status = extractStatus(normSegment, baseDefaultStatus);
    const cost = getSuggestedProcedurePrice(catalogItem, options.patientInsurance);
    const notes = extractNotes(normSegment);

    entries.push({
      id: nextDraftId(),
      rawSegment: segment,
      toothNumber: isToothNumber(resolvedToothNumber) ? resolvedToothNumber : resolvedToothNumber,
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
          ? `Não identifiquei procedimento ou dente válido em: "${ignoredSegments[0]}". Ex.: "raspagem", "profilaxia" ou "dente 16 2 faces DO".`
          : 'Não identifiquei procedimento ou dente. Tente dizer: "raspagem", "profilaxia" ou "dente 16 2 faces DO".',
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
