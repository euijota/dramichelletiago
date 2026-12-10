import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Check,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useOdontogramVoice } from "@/hooks/useOdontogramVoice";
import {
  isRestorativeCatalogItem,
  selectRestorativeProcedureByFaceCount,
  type ParsedOdontogramDraft,
  type SurfaceCode,
} from "@/lib/odontogram-voice";
import {
  formatBRLValue,
  getSuggestedProcedurePrice,
  type ClinicalProcedureCatalogItem,
} from "@/lib/procedures";
import { cn } from "@/lib/utils";

const SURFACE_OPTIONS: ReadonlyArray<{ code: SurfaceCode; label: string }> = [
  { code: "O", label: "O/I" },
  { code: "M", label: "M" },
  { code: "D", label: "D" },
  { code: "V", label: "V" },
  { code: "L", label: "L/P" },
];

const EXAMPLE_COMMANDS = [
  "Dente 16, 2 faces DO",
  "Dente 24, cárie MO",
  "Dente 36, 3 faces MOD",
  "Dente 11, faceta V",
];

export interface OdontogramVoiceBarProps {
  catalog: ClinicalProcedureCatalogItem[];
  patientInsurance?: string | null;
  drafts: ParsedOdontogramDraft[];
  autoSave: boolean;
  isSaving: boolean;
  lastHeardText?: string | null;
  onAutoSaveChange: (v: boolean) => void;
  onVoiceTranscript: (text: string, alternatives?: string[]) => void | "stop";
  onUpdateDraft: (id: string, patch: Partial<ParsedOdontogramDraft>) => void;
  onToggleDraftSurface: (id: string, surface: SurfaceCode) => void;
  onRemoveDraft: (id: string) => void;
  onClearDrafts: () => void;
  onSaveAllDrafts: () => void;
  onFocusTooth: (toothNumber: number) => void;
  onClose: () => void;
}

export function OdontogramVoiceBar({
  catalog,
  patientInsurance,
  drafts,
  autoSave,
  isSaving,
  lastHeardText,
  onAutoSaveChange,
  onVoiceTranscript,
  onUpdateDraft,
  onToggleDraftSurface,
  onRemoveDraft,
  onClearDrafts,
  onSaveAllDrafts,
  onFocusTooth,
  onClose,
}: OdontogramVoiceBarProps) {
  const [quickInput, setQuickInput] = useState("");
  const [localLastTranscript, setLocalLastTranscript] = useState("");

  const { isSupported, isListening, interimTranscript, error, stopListening, toggleListening } =
    useOdontogramVoice({
      onFinalTranscript: (text, alternatives) => {
        setLocalLastTranscript(text);
        const outcome = onVoiceTranscript(text, alternatives);
        if (outcome === "stop") {
          stopListening();
        }
      },
    });

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    setLocalLastTranscript(trimmed);
    const outcome = onVoiceTranscript(trimmed);
    if (outcome === "stop") {
      stopListening();
    }
    setQuickInput("");
  };

  const handleExampleClick = (example: string) => {
    setLocalLastTranscript(example);
    onVoiceTranscript(example);
  };

  const handleCloseClick = () => {
    stopListening();
    onClose();
  };

  const totalDraftCost = drafts.reduce((acc, item) => acc + (Number(item.cost) || 0), 0);
  const displayTranscript = interimTranscript || lastHeardText || localLastTranscript;

  return (
    <div
      className="rounded-3xl bg-card border border-primary/30 shadow-petal p-4 sm:p-5 space-y-4"
      role="region"
      aria-label="Ditado por voz para Dentística no Odontograma"
    >
      {/* Cabeçalho do Ditado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={toggleListening}
            disabled={!isSupported}
            aria-pressed={isListening}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed",
              isListening
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-accent text-accent-foreground border border-primary/25 hover:bg-primary hover:text-primary-foreground",
            )}
          >
            {isListening ? (
              <>
                <span className="w-2 h-2 rounded-full bg-primary-foreground animate-pulse" />
                <Mic className="h-4 w-4" />
                <span>Ouvindo · Parar</span>
              </>
            ) : (
              <>
                {isSupported ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                <span>{isSupported ? "Iniciar Ditado (pt-BR)" : "Voz indisponível aqui"}</span>
              </>
            )}
          </button>

          <div>
            <h4 className="font-display text-base sm:text-lg text-foreground leading-tight">
              Ditado Clínico · Dentística
            </h4>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-primary shrink-0" />
              <span>Dite apenas dente, faces e achado (nunca o nome do paciente).</span>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => onAutoSaveChange(e.target.checked)}
              className="rounded border-border accent-primary cursor-pointer"
            />
            <span>Salvar automático</span>
          </label>

          <button
            type="button"
            onClick={handleCloseClick}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Fechar painel de ditado"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Transcrição ao vivo / erro */}
      {(displayTranscript || error || isListening || !isSupported) && (
        <div
          aria-live="polite"
          className={cn(
            "rounded-2xl px-3.5 py-2.5 text-xs border flex items-center justify-between gap-2",
            error
              ? "bg-destructive/10 border-destructive/30 text-destructive"
              : isListening
                ? "bg-accent/70 border-primary/25 text-foreground"
                : "bg-muted/60 border-border text-muted-foreground",
          )}
        >
          <div className="min-w-0 flex-1">
            {error ? (
              <span>{error}</span>
            ) : interimTranscript ? (
              <span className="italic text-foreground">“{interimTranscript}”</span>
            ) : displayTranscript ? (
              <span>
                Último comando:{" "}
                <strong className="font-semibold text-foreground">“{displayTranscript}”</strong>
              </span>
            ) : !isSupported ? (
              <span>
                Ditado direto indisponível neste navegador. No celular/iPhone, toque no campo abaixo
                e use o microfone do teclado para ditar.
              </span>
            ) : (
              <span>
                Aguardando fala… Ex.: <em>“Dente 16, 2 faces DO”</em> ou <em>“Salvar tudo”</em>.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Campo de comando rápido (fallback / teclado) */}
      <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="Digite ou dite pelo teclado do celular: ex. dente 16 2 faces DO"
          aria-label="Comando rápido de odontograma"
          className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          disabled={!quickInput.trim()}
          className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-deep text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Interpretar</span>
        </button>
      </form>

      {/* Exemplos rápidos clicáveis */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-muted-foreground flex items-center gap-1 mr-1">
          <Sparkles className="h-3 w-3 text-primary" />
          Exemplos:
        </span>
        {EXAMPLE_COMMANDS.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => handleExampleClick(example)}
            className="px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground hover:bg-accent border border-border/80 transition-colors cursor-pointer"
          >
            {example}
          </button>
        ))}
      </div>

      {/* Fila de rascunhos ditados */}
      {drafts.length > 0 && (
        <div className="pt-3 border-t border-border/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Fila para confirmar ({drafts.length}{" "}
              {drafts.length === 1 ? "dente ditado" : "dentes ditados"})
            </span>
            <span className="text-xs font-semibold text-primary">
              Subtotal: R$ {formatBRLValue(totalDraftCost)}
            </span>
          </div>

          <div className="space-y-2.5">
            {drafts.map((draft) => {
              const isRestorative = isRestorativeCatalogItem(
                draft.catalogItemId || draft.procedureName,
              );
              return (
                <div
                  key={draft.id}
                  className="rounded-2xl border border-border bg-background/80 p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusTooth(draft.toothNumber)}
                        className="px-2.5 py-1 rounded-lg bg-primary/12 text-primary font-mono font-bold text-xs hover:bg-primary/20 transition-colors cursor-pointer"
                        title="Destacar dente na arcada"
                      >
                        Dente {draft.toothNumber}
                      </button>

                      {/* Toggle das 5 faces */}
                      <div className="flex flex-wrap items-center gap-1">
                        {SURFACE_OPTIONS.map((opt) => {
                          const active = draft.surfaces.includes(opt.code);
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              onClick={() => onToggleDraftSurface(draft.id, opt.code)}
                              aria-pressed={active}
                              className={cn(
                                "px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer",
                                active
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-card text-muted-foreground border-border hover:text-foreground",
                              )}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveDraft(draft.id)}
                      className="p-1 rounded-md text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      aria-label={`Remover dente ${draft.toothNumber} da fila`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                    <div className="sm:col-span-6">
                      <select
                        value={draft.catalogItemId}
                        onChange={(e) => {
                          const selected = catalog.find((c) => c.id === e.target.value);
                          if (!selected) return;
                          const suggested = getSuggestedProcedurePrice(selected, patientInsurance);
                          onUpdateDraft(draft.id, {
                            catalogItemId: selected.id,
                            procedureName: selected.name,
                            cost: suggested,
                          });
                        }}
                        aria-label={`Procedimento do dente ${draft.toothNumber}`}
                        className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-input bg-card text-foreground"
                      >
                        {catalog.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          onUpdateDraft(draft.id, {
                            status: e.target.value as ParsedOdontogramDraft["status"],
                          })
                        }
                        aria-label={`Status do dente ${draft.toothNumber}`}
                        className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-input bg-card text-foreground"
                      >
                        <option value="planned">Planejado</option>
                        <option value="in_progress">Em Andamento</option>
                        <option value="completed">Concluído</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={Number.isFinite(draft.cost) ? draft.cost : 0}
                        onChange={(e) =>
                          onUpdateDraft(draft.id, {
                            cost: Math.max(0, parseFloat(e.target.value || "0") || 0),
                          })
                        }
                        aria-label={`Valor do dente ${draft.toothNumber}`}
                        className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-input bg-card text-foreground"
                      />
                    </div>
                  </div>

                  {isRestorative && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {draft.notes ? `Achado: ${draft.notes} · ` : ""}
                        Ajuste automático 1/2/3+ faces ativo conforme a tabela.
                      </span>
                      {draft.surfaces.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const { item, cost } = selectRestorativeProcedureByFaceCount(
                              catalog,
                              draft.surfaces.length,
                              patientInsurance,
                            );
                            if (item) {
                              onUpdateDraft(draft.id, {
                                catalogItemId: item.id,
                                procedureName: item.name,
                                cost,
                                warning: undefined,
                              });
                            }
                          }}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          Sincronizar com {draft.surfaces.length}{" "}
                          {draft.surfaces.length === 1 ? "face" : "faces"}
                        </button>
                      )}
                    </div>
                  )}

                  {draft.warning && (
                    <div className="flex items-start gap-1.5 text-[11px] text-warning-foreground bg-warning/20 border border-warning/40 rounded-lg px-2.5 py-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{draft.warning}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClearDrafts}
              disabled={isSaving}
              className="px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
            >
              Limpar fila
            </button>
            <button
              type="button"
              onClick={onSaveAllDrafts}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary-deep text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{isSaving ? "Salvando..." : `Salvar ${drafts.length} no Odontograma`}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
