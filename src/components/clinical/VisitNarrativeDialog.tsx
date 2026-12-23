import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, Copy, MessageCircle, Mic, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOdontogramVoice } from "@/hooks/useOdontogramVoice";
import { supabase } from "@/integrations/supabase/client";
import { CLINIC } from "@/lib/clinic";
import { addClinicalWarnings } from "@/lib/clinical-warnings";
import { buildWhatsAppUniversalUrl } from "@/lib/crc";
import {
  getTodayBelemIso,
  parseBRLToCents,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/finance";
import {
  isRestorativeCatalogItem,
  selectRestorativeProcedureByFaceCount,
  type SurfaceCode,
} from "@/lib/odontogram-voice";
import {
  calculateTreatmentPlanTotals,
  DECIDUOUS_TOOTH_NUMBERS,
  formatBRLValue,
  getSuggestedProcedurePrice,
  isToothNumber,
  parseMoneyInput,
  PERMANENT_TOOTH_NUMBERS,
  REGION_OPTIONS,
  targetTypeToDefaultToothNumber,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";
import { cn } from "@/lib/utils";
import {
  budgetItemsOf,
  buildVisitMessage,
  formatIsoDateBr,
  matchOpenProcedure,
  parseVisitNarrative,
  type OpenProcedure,
  type VisitDraft,
  type VisitItem,
  type VisitItemKind,
} from "@/lib/visit-narrative";
import { getVisitAiStatus, readVisitWithAi } from "@/lib/visit-ai";
import { redactVisitText, visitDraftFromReading } from "@/lib/visit-ai-draft";
import { saveVisit } from "@/lib/visit-narrative-save";

const KIND_LABELS: Record<VisitItemKind, string> = {
  planned: "A fazer",
  completed: "Feito hoje",
  in_progress: "No laboratório",
  preexisting: "Já existia",
};
const SURFACES: Array<{ code: SurfaceCode; label: string }> = [
  { code: "O", label: "Oclusal / incisal" },
  { code: "M", label: "Mesial" },
  { code: "D", label: "Distal" },
  { code: "V", label: "Vestibular" },
  { code: "L", label: "Lingual / palatina" },
];
const EXAMPLE =
  "Ex.: Alérgica a dipirona. Cárie no 36 oclusal e no 15 mesial. O 26 já tem canal e falta a coroa. Fiz limpeza hoje, pagou 180 no pix. Voltar em 6 meses.";

const FIELD =
  "w-full min-h-11 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const LABEL = "block space-y-1 text-xs font-semibold text-muted-foreground";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";
const SECONDARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

interface VisitNarrativeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: {
    id: string;
    name: string;
    phone: string | null;
    insurance: string | null;
    medical_warning: string | null;
    return_alert_date?: string | null;
    funnel_stage?: string | null;
  };
  /** Preenchido quando o paciente é menor e a mensagem vai para o responsável. */
  guardianName?: string | null;
  catalog: ClinicalProcedureCatalogItem[];
  procedures: OpenProcedure[];
  ensureOdontogramId: (patientId: string) => Promise<string>;
  onSaved: () => void;
}

/**
 * Use `key={patient.id}`: o rascunho é de um paciente e não pode aparecer na ficha de outro.
 */
export function VisitNarrativeDialog({
  open,
  onOpenChange,
  patient,
  guardianName,
  catalog,
  procedures,
  ensureOdontogramId,
  onSaved,
}: VisitNarrativeDialogProps) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<VisitDraft | null>(null);
  const [paidInput, setPaidInput] = useState("");
  const [discountInput, setDiscountInput] = useState("");
  const [createBudget, setCreateBudget] = useState(true);
  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [aiFailed, setAiFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [partlySaved, setPartlySaved] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const doneSteps = useRef(new Set<string>());
  const ids = useRef({ evolution: "", budget: "", payment: "" });

  const { data: ai } = useQuery({
    queryKey: ["visit_ai_status"],
    queryFn: () => getVisitAiStatus(),
    enabled: open,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const aiEnabled = ai?.enabled === true;

  const voice = useOdontogramVoice({
    onFinalTranscript: (heard) =>
      setText((prev) => (prev.trim() ? `${prev.trim()} ${heard}` : heard)),
  });

  const budgetItems = draft ? budgetItemsOf(draft.items) : [];
  const totals = calculateTreatmentPlanTotals(budgetItems, parseMoneyInput(discountInput));
  const automaticMessage = useMemo(
    () =>
      draft
        ? buildVisitMessage({
            recipientName: guardianName || patient.name,
            patientName: guardianName ? patient.name : undefined,
            clinicName: CLINIC.shortName,
            items: draft.items,
            includeBudget: createBudget,
            discount: parseMoneyInput(discountInput),
            installments: draft.installments,
            returnDate: draft.returnDate,
          })
        : "",
    [draft, guardianName, patient.name, createBudget, discountInput],
  );
  const message = customMessage ?? automaticMessage;

  const patchDraft = (patch: Partial<VisitDraft>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const patchItem = (id: string, patch: Partial<VisitItem>) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((item) => {
              if (item.id !== id) return item;
              const next = { ...item, ...patch, warning: undefined };
              next.matchedProcedureId =
                next.kind === "preexisting" ? undefined : matchOpenProcedure(next, procedures);
              return next;
            }),
          }
        : prev,
    );

  const changeProcedure = (item: VisitItem, catalogItemId: string) => {
    const proc = catalog.find((c) => c.id === catalogItemId);
    if (!proc) return;
    const isToothProcedure = proc.defaultTargetType === "tooth";
    patchItem(item.id, {
      catalogItemId: proc.id,
      procedureName: proc.name,
      cost: item.kind === "preexisting" ? 0 : getSuggestedProcedurePrice(proc, patient.insurance),
      surfaces: proc.requiresSurfaces ? item.surfaces : [],
      toothNumber:
        isToothProcedure === isToothNumber(item.toothNumber)
          ? item.toothNumber
          : targetTypeToDefaultToothNumber(proc.defaultTargetType),
    });
  };

  const toggleSurface = (item: VisitItem, code: SurfaceCode) => {
    const surfaces = item.surfaces.includes(code)
      ? item.surfaces.filter((s) => s !== code)
      : [...item.surfaces, code];
    const patch: Partial<VisitItem> = { surfaces };
    // A tabela cobra a restauração pela quantidade de faces
    if (isRestorativeCatalogItem(item.catalogItemId)) {
      const { item: proc, cost } = selectRestorativeProcedureByFaceCount(
        catalog,
        Math.max(1, surfaces.length),
        patient.insurance,
      );
      if (proc) {
        patch.catalogItemId = proc.id;
        patch.procedureName = proc.name;
        if (item.kind !== "preexisting") patch.cost = cost;
      }
    }
    patchItem(item.id, patch);
  };

  const addItem = () => {
    const { item: proc, cost } = selectRestorativeProcedureByFaceCount(
      catalog,
      1,
      patient.insurance,
    );
    const first = proc ?? catalog[0];
    if (!draft || !first) return;
    const item: VisitItem = {
      id: crypto.randomUUID(),
      toothNumber: 11,
      surfaces: [],
      catalogItemId: first.id,
      procedureName: first.name,
      kind: "planned",
      cost,
      notes: "",
      warning: "Escolha o dente e o procedimento.",
    };
    patchDraft({ items: [...draft.items, item] });
  };

  const readWithAi = async (options: Parameters<typeof visitDraftFromReading>[2]) => {
    const { otherPatientName } = parseVisitNarrative(text, options);
    try {
      const reading = await readVisitWithAi({
        data: {
          text: redactVisitText(text, [patient.name, guardianName, otherPatientName]),
          catalog: catalog.map(({ id, name }) => ({ id, name })),
        },
      });
      return reading ? visitDraftFromReading(reading, text, options) : null;
    } catch {
      return null;
    }
  };

  const organize = async () => {
    if (isReading) return;
    if (!text.trim()) {
      toast.error("Escreva ou dite como foi o atendimento.");
      return;
    }
    voice.stopListening();
    const options = {
      catalog,
      patientName: patient.name,
      patientInsurance: patient.insurance,
      openProcedures: procedures,
      todayIso: getTodayBelemIso(),
    };
    setIsReading(aiEnabled);
    const fromAi = aiEnabled ? await readWithAi(options) : null;
    setIsReading(false);
    setAiFailed(aiEnabled && !fromAi);
    const parsed = fromAi ?? parseVisitNarrative(text, options);
    ids.current = {
      evolution: crypto.randomUUID(),
      budget: crypto.randomUUID(),
      payment: crypto.randomUUID(),
    };
    doneSteps.current = new Set();
    setPaidInput(parsed.paidCents ? formatBRLValue(parsed.paidCents / 100) : "");
    setDiscountInput(parsed.discount ? formatBRLValue(parsed.discount) : "");
    setCreateBudget(true);
    setCustomMessage(null);
    setDraft(parsed);
  };

  const save = async () => {
    if (!draft || isSaving) return;
    const paidCents = paidInput.trim() ? parseBRLToCents(paidInput) : null;
    if (paidInput.trim() && paidCents === null) {
      toast.error("Confira o valor pago hoje.");
      return;
    }
    if (paidCents && !draft.paymentMethod) {
      toast.error("Informe a forma do pagamento de hoje.");
      return;
    }
    setIsSaving(true);
    try {
      await saveVisit(
        {
          patientId: patient.id,
          funnelStage: patient.funnel_stage ?? null,
          todayIso: getTodayBelemIso(),
          text: draft.text,
          items: draft.items,
          warnings: draft.warnings.map((w) => w.trim()).filter(Boolean),
          returnDate: draft.returnDate,
          createBudget,
          discount: parseMoneyInput(discountInput),
          installments: draft.installments,
          insuranceTable: patient.insurance?.trim() || "PARTICULAR",
          paidCents,
          paymentMethod: draft.paymentMethod,
          ids: ids.current,
        },
        doneSteps.current,
        { db: supabase, ensureOdontogramId, addWarnings: addClinicalWarnings },
      );
      setSavedMessage(message);
      setPartlySaved(false);
      setText("");
      setDraft(null);
      toast.success("Atendimento salvo no prontuário.");
      onSaved();
    } catch (err) {
      const started = doneSteps.current.size > 0;
      setPartlySaved(started);
      if (started) onSaved();
      const reason = err instanceof Error ? err.message : "erro desconhecido";
      toast.error(
        started
          ? `Só uma parte foi salva: ${reason}. Toque em "Salvar o restante".`
          : `Nada foi salvo: ${reason}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const copyMessage = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Mensagem copiada.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie.");
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (isSaving) return;
    if (!next) {
      voice.stopListening();
      setSavedMessage(null);
    }
    onOpenChange(next);
  };

  const locked = isSaving || partlySaved;
  const whatsappUrl = savedMessage ? buildWhatsAppUniversalUrl(patient.phone, savedMessage) : "#";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="font-display text-2xl font-normal leading-tight">
            {savedMessage !== null
              ? "Atendimento salvo"
              : draft
                ? "Revise antes de salvar"
                : "Como foi o atendimento?"}
          </DialogTitle>
          <DialogDescription>
            {savedMessage !== null
              ? "A mensagem está pronta. Ela só é enviada quando você mandar pelo WhatsApp."
              : draft
                ? `Prontuário de ${patient.name}. Nada foi gravado ainda.`
                : `Conte do seu jeito. Vai para o prontuário de ${patient.name}, depois da sua revisão.`}
          </DialogDescription>
        </DialogHeader>

        {savedMessage !== null ? (
          <div className="space-y-4">
            <label className={LABEL}>
              Mensagem
              <textarea
                className={cn(FIELD, "min-h-56 leading-relaxed")}
                value={savedMessage}
                onChange={(e) => setSavedMessage(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {whatsappUrl !== "#" ? (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={PRIMARY}>
                  <MessageCircle className="h-4 w-4" />
                  Abrir no WhatsApp
                </a>
              ) : (
                <p className="self-center text-sm text-muted-foreground">
                  Paciente sem telefone no cadastro.
                </p>
              )}
              <button type="button" className={SECONDARY} onClick={() => copyMessage(savedMessage)}>
                <Copy className="h-4 w-4" />
                Copiar
              </button>
              <button type="button" className={SECONDARY} onClick={() => handleOpenChange(false)}>
                Fechar
              </button>
            </div>
          </div>
        ) : !draft ? (
          <div className="space-y-4">
            <textarea
              aria-label="Relato do atendimento"
              className={cn(FIELD, "min-h-48 leading-relaxed")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={EXAMPLE}
              disabled={isReading}
            />
            {voice.interimTranscript && (
              <p className="text-sm italic text-muted-foreground" aria-live="polite">
                {voice.interimTranscript}
              </p>
            )}
            {aiEnabled && (
              <p className="text-sm text-muted-foreground">
                O texto é organizado pela IA Claude, da Anthropic. O nome do paciente, CPF, telefone
                e e-mail são retirados antes do envio. Evite citar outras pessoas.
              </p>
            )}
            {voice.error && (
              <p role="alert" className="text-sm text-destructive">
                {voice.error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY} onClick={organize} disabled={isReading}>
                {isReading ? "Organizando..." : "Organizar"}
              </button>
              {voice.isSupported && (
                <button
                  type="button"
                  className={cn(SECONDARY, voice.isListening && "border-primary text-primary")}
                  aria-pressed={voice.isListening}
                  onClick={voice.toggleListening}
                >
                  <Mic className="h-4 w-4" />
                  {voice.isListening ? "Parar de ouvir" : "Ditar"}
                </button>
              )}
            </div>
          </div>
        ) : (
          <fieldset disabled={locked} className="min-w-0 space-y-6">
            {draft.otherPatientName && (
              <p
                role="alert"
                className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 p-3 text-sm text-foreground"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  O relato cita <strong>{draft.otherPatientName}</strong>, mas o prontuário aberto é
                  de <strong>{patient.name}</strong>. Confira antes de salvar.
                </span>
              </p>
            )}

            {aiFailed && (
              <p role="status" className="rounded-xl bg-muted/50 p-3 text-sm text-foreground">
                A IA não respondeu. O texto foi lido pelas regras do painel: confira com mais
                atenção.
              </p>
            )}
            {draft.doubts && draft.doubts.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 p-3 text-sm text-foreground">
                <p className="font-semibold">Confira com atenção</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {draft.doubts.map((doubt) => (
                    <li key={doubt}>{doubt}</li>
                  ))}
                </ul>
              </div>
            )}

            <section className="space-y-3">
              <h3 className="text-base font-semibold">Dentes e procedimentos</h3>
              {draft.items.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Nenhum procedimento reconhecido. O texto ainda pode ser salvo como evolução.
                </p>
              )}
              <ul className="divide-y divide-border">
                {draft.items.map((item) => {
                  const requiresSurfaces = catalog.find(
                    (c) => c.id === item.catalogItemId,
                  )?.requiresSurfaces;
                  return (
                    <li key={item.id} className="space-y-2 py-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2 sm:grid-cols-[8.5rem_minmax(0,1fr)_9rem_7rem_2.75rem]">
                        <select
                          aria-label="Dente ou região"
                          className={FIELD}
                          value={item.toothNumber}
                          onChange={(e) => {
                            const toothNumber = Number(e.target.value);
                            patchItem(item.id, {
                              toothNumber,
                              surfaces: isToothNumber(toothNumber) ? item.surfaces : [],
                            });
                          }}
                        >
                          {REGION_OPTIONS.map((r) => (
                            <option key={r.code} value={r.code}>
                              {r.shortLabel}
                            </option>
                          ))}
                          {[...PERMANENT_TOOTH_NUMBERS, ...DECIDUOUS_TOOTH_NUMBERS].map((n) => (
                            <option key={n} value={n}>
                              Dente {n}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Situação"
                          className={cn(FIELD, "sm:order-3")}
                          value={item.kind}
                          onChange={(e) =>
                            patchItem(item.id, {
                              kind: e.target.value as VisitItemKind,
                              notes: e.target.value === "in_progress" ? "No laboratório" : "",
                            })
                          }
                        >
                          {Object.entries(KIND_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label={`Remover ${item.procedureName}`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer sm:order-5"
                          onClick={() =>
                            patchDraft({ items: draft.items.filter((i) => i.id !== item.id) })
                          }
                        >
                          <X className="h-4 w-4" />
                        </button>
                        <select
                          aria-label="Procedimento"
                          className={cn(FIELD, "col-span-2 sm:order-2 sm:col-span-1")}
                          value={item.catalogItemId}
                          onChange={(e) => changeProcedure(item, e.target.value)}
                        >
                          {!item.catalogItemId && <option value="">{item.procedureName}</option>}
                          {catalog.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <MoneyInput
                          key={`${item.catalogItemId}-${item.kind}`}
                          label="Valor em reais"
                          className="col-span-2 sm:order-4 sm:col-span-1"
                          disabled={item.kind === "preexisting"}
                          value={item.cost}
                          onChange={(cost) => patchItem(item.id, { cost })}
                        />
                      </div>
                      {requiresSurfaces && isToothNumber(item.toothNumber) && (
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Faces">
                          {SURFACES.map(({ code, label }) => {
                            const active = item.surfaces.includes(code);
                            return (
                              <button
                                key={code}
                                type="button"
                                title={label}
                                aria-label={label}
                                aria-pressed={active}
                                onClick={() => toggleSurface(item, code)}
                                className={cn(
                                  "h-11 w-11 rounded-full border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background text-foreground hover:bg-accent/60",
                                )}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {item.matchedProcedureId && (
                        <p className="text-xs text-muted-foreground">
                          {item.kind === "planned"
                            ? "Já está no plano deste paciente. Não será repetido."
                            : "Atualiza o procedimento que já está no plano."}
                        </p>
                      )}
                      {item.warning && (
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          {item.warning}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={SECONDARY} onClick={addItem}>
                <Plus className="h-4 w-4" />
                Adicionar procedimento
              </button>
            </section>

            {budgetItems.length > 0 && (
              <section className="space-y-3 rounded-2xl bg-muted/50 p-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-primary"
                    checked={createBudget}
                    onChange={(e) => setCreateBudget(e.target.checked)}
                  />
                  Salvar orçamento em aberto com os itens a fazer
                </label>
                {createBudget && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className={LABEL}>
                      Desconto (R$)
                      <input
                        className={FIELD}
                        inputMode="decimal"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                      />
                    </label>
                    <label className={LABEL}>
                      Parcelas
                      <select
                        className={FIELD}
                        value={draft.installments}
                        onChange={(e) => patchDraft({ installments: Number(e.target.value) })}
                      >
                        {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n === 1 ? "À vista / a combinar" : `${n}x no cartão`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="self-end text-sm text-muted-foreground">
                      Total
                      <strong className="block font-display text-2xl font-normal text-foreground">
                        R$ {formatBRLValue(totals.total)}
                      </strong>
                    </p>
                  </div>
                )}
              </section>
            )}

            <section className="grid gap-3 sm:grid-cols-3">
              <label className={LABEL}>
                Retorno
                <input
                  type="date"
                  className={FIELD}
                  value={draft.returnDate}
                  onChange={(e) => patchDraft({ returnDate: e.target.value })}
                />
                {patient.return_alert_date && (
                  <span className="block font-normal">
                    Alerta atual: {formatIsoDateBr(patient.return_alert_date)}
                    {draft.returnDate ? ". Será trocado." : ""}
                  </span>
                )}
              </label>
              <label className={LABEL}>
                Pago hoje (R$)
                <input
                  className={FIELD}
                  inputMode="decimal"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                />
              </label>
              <label className={LABEL}>
                Forma de pagamento
                <select
                  className={FIELD}
                  value={draft.paymentMethod ?? ""}
                  onChange={(e) =>
                    patchDraft({ paymentMethod: (e.target.value || null) as PaymentMethod | null })
                  }
                >
                  <option value="">Escolha</option>
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <section className="space-y-3">
              <label className={LABEL}>
                Novos alertas de saúde (um por linha)
                <textarea
                  className={cn(FIELD, "min-h-16")}
                  value={draft.warnings.join("\n")}
                  onChange={(e) =>
                    patchDraft({ warnings: e.target.value ? e.target.value.split("\n") : [] })
                  }
                />
                {patient.medical_warning && (
                  <span className="block font-normal">
                    No cadastro: {patient.medical_warning}. Os novos são somados.
                  </span>
                )}
              </label>
              <label className={LABEL}>
                Texto da evolução
                <textarea
                  className={cn(FIELD, "min-h-24 leading-relaxed")}
                  value={draft.text}
                  onChange={(e) => patchDraft({ text: e.target.value })}
                />
              </label>
              <label className={LABEL}>
                Mensagem para {guardianName ? `o responsável (${guardianName})` : "o paciente"}
                <textarea
                  className={cn(FIELD, "min-h-44 leading-relaxed")}
                  value={message}
                  onChange={(e) => setCustomMessage(e.target.value)}
                />
              </label>
            </section>
          </fieldset>
        )}

        {draft && savedMessage === null && (
          <div className="space-y-2 border-t border-border pt-4">
            {partlySaved && (
              <p role="alert" className="text-sm font-semibold text-destructive">
                Uma parte já está no prontuário. Salve o restante antes de fechar.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={PRIMARY}
                onClick={save}
                disabled={isSaving || !draft.text.trim()}
              >
                <Check className="h-4 w-4" />
                {isSaving ? "Salvando..." : partlySaved ? "Salvar o restante" : "Revisei, salvar"}
              </button>
              {!partlySaved && (
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={isSaving}
                  onClick={() => setDraft(null)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar ao texto
                </button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Guarda o que foi digitado, para "220," não virar "220" no meio da digitação. */
function MoneyInput({
  label,
  value,
  onChange,
  className,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  className?: string;
  disabled?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      disabled={disabled}
      className={cn(FIELD, className)}
      value={typed ?? formatBRLValue(value)}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange((parseBRLToCents(e.target.value) ?? 0) / 100);
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
