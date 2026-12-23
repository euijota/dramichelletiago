import {
  isRestorativeCatalogItem,
  selectRestorativeProcedureByFaceCount,
} from "@/lib/odontogram-voice";
import {
  getSuggestedProcedurePrice,
  isToothNumber,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";
import type { VisitReading } from "@/lib/visit-ai";
import {
  addToIsoDate,
  matchOpenProcedure,
  parseVisitNarrative,
  mentionedNumbers,
  type OpenProcedure,
  type VisitDraft,
  type VisitItem,
} from "@/lib/visit-narrative";

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const PARTICLES = new Set(["de", "da", "do", "das", "dos", "e"]);

/**
 * Tira do relato o que identifica a pessoa antes de enviar à IA: nomes conhecidos, CPF,
 * telefone e e-mail. Outros nomes ditados soltos no texto podem passar.
 */
export function redactVisitText(text: string, names: Array<string | null | undefined>): string {
  let result = text
    .normalize("NFC")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-mail]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[documento]")
    .replace(/\(?\b\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}\b/g, "[telefone]");
  const words = new Set(
    names
      .flatMap((name) => (name ?? "").split(/\s+/))
      .map(fold)
      .filter((word) => word.length > 2 && !PARTICLES.has(word)),
  );
  const firstNames = new Set(names.map((name) => fold((name ?? "").trim().split(/\s+/)[0] ?? "")));
  let afterName = false;
  result = result.replace(/[\p{L}'’]+|[^\p{L}'’]+/gu, (part) => {
    if (!/\p{L}/u.test(part)) {
      if (/\S/.test(part)) afterName = false;
      return part;
    }
    const word = fold(part);
    if (afterName && PARTICLES.has(word)) return part;
    // Sobrenome solto só com maiúscula: "rosa" ou "coroa" no meio da frase é palavra comum.
    const isName = words.has(word) && (firstNames.has(word) || afterName || /^\p{Lu}/u.test(part));
    afterName = isName;
    return isName ? "paciente" : part;
  });
  return result.replace(/\bpaciente(?:\s+(?:(?:de|da|do|das|dos|e)\s+)?paciente\b)+/gi, "paciente");
}

/** Junta a leitura da IA com a tabela de preços e as conferências locais. */
export function visitDraftFromReading(
  reading: VisitReading,
  original: string,
  options: {
    catalog: ClinicalProcedureCatalogItem[];
    patientName: string;
    patientInsurance?: string | null;
    openProcedures?: OpenProcedure[];
    todayIso: string;
  },
): VisitDraft {
  const { catalog, patientInsurance, todayIso } = options;
  const local = parseVisitNarrative(original, options);
  const mentioned = mentionedNumbers(original);

  const items = reading.items.map((found): VisitItem => {
    const validTarget = isToothNumber(found.tooth) || (found.tooth >= 0 && found.tooth <= 4);
    const toothNumber = validTarget ? found.tooth : 0;
    const isTooth = isToothNumber(toothNumber);
    let entry = catalog.find((c) => c.id === found.procedure_id);
    const surfaces = isTooth ? [...new Set(found.surfaces)] : [];
    // A tabela cobra a restauração pela quantidade de faces: quem conta é o código, não a IA.
    if (entry && isRestorativeCatalogItem(entry.id) && surfaces.length > 0) {
      entry =
        selectRestorativeProcedureByFaceCount(catalog, surfaces.length, patientInsurance).item ??
        entry;
    }
    const preexisting = found.status === "preexisting";
    const item: VisitItem = {
      id: crypto.randomUUID(),
      toothNumber,
      surfaces: entry && !entry.requiresSurfaces ? [] : surfaces,
      catalogItemId: entry?.id ?? "",
      procedureName: entry?.name ?? (found.description.trim().slice(0, 120) || "Procedimento"),
      kind: found.status,
      cost: entry && !preexisting ? getSuggestedProcedurePrice(entry, patientInsurance) : 0,
      notes: preexisting
        ? "Já existente antes da consulta"
        : found.status === "in_progress"
          ? /laborat/i.test(`${found.description} ${original}`)
            ? "No laboratório"
            : "Em andamento"
          : /c[aá]rie/i.test(found.description)
            ? "Cárie"
            : "",
    };
    if (!validTarget || (isTooth && !mentioned.has(toothNumber))) {
      item.warning = "Este dente não aparece no relato. Confira antes de salvar.";
    } else if (!entry) {
      item.warning = "Fora da tabela de preços. Informe o valor.";
    } else if (entry.requiresSurfaces && surfaces.length === 0 && !preexisting) {
      item.warning = "Faces não informadas. Confira antes de salvar.";
    }
    if (!preexisting)
      item.matchedProcedureId = matchOpenProcedure(item, options.openProcedures ?? []);
    return item;
  });

  // Alerta achado por qualquer uma das leituras fica: é melhor sobrar um para ela tirar.
  const warnings = [...reading.health_alerts, ...local.warnings]
    .map((w) => w.trim())
    .filter((w, i, all) => w && all.findIndex((o) => fold(o) === fold(w)) === i);

  const subtotal = items
    .filter((i) => i.kind === "planned" && !i.matchedProcedureId)
    .reduce((sum, i) => sum + i.cost, 0);
  const discount = reading.discount
    ? Math.max(
        0,
        reading.discount.type === "percent"
          ? Math.round(subtotal * Math.min(100, reading.discount.value)) / 100
          : reading.discount.value,
      )
    : 0;

  return {
    text: original.normalize("NFC").trim(),
    items,
    warnings,
    returnDate: returnDateOf(reading, todayIso),
    discount,
    installments: Math.min(24, Math.max(1, reading.installments ?? 1)),
    paidCents:
      reading.paid_today && reading.paid_today.amount_brl > 0
        ? Math.round(reading.paid_today.amount_brl * 100)
        : null,
    paymentMethod: reading.paid_today?.method ?? null,
    otherPatientName: local.otherPatientName,
    doubts: reading.doubts.map((d) => d.trim()).filter(Boolean),
  };
}

function returnDateOf(reading: VisitReading, todayIso: string): string {
  const date = reading.return_date;
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))) {
    return date > todayIso ? date : "";
  }
  const period = reading.return_in;
  if (!period || period.amount <= 0 || period.amount > 400) return "";
  switch (period.unit) {
    case "day":
      return addToIsoDate(todayIso, period.amount, "day");
    case "week":
      return addToIsoDate(todayIso, period.amount * 7, "day");
    case "month":
      return addToIsoDate(todayIso, period.amount, "month");
    case "year":
      return addToIsoDate(todayIso, period.amount * 12, "month");
  }
}
