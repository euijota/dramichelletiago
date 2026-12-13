import React, { useRef, useState } from "react";
import { toast } from "sonner";
import {
  ANAMNESIS_QUESTIONS,
  missingAnamnesisAnswers,
  NO_SYSTEMIC_CONDITION,
  SYSTEMIC_CONDITIONS_OPTIONS,
  YES_NO_OPTIONS,
  type AnamnesisAnswers,
  type AnamnesisQuestion,
} from "@/lib/anamnesis";
import { submitPatientAnamnesis } from "@/lib/anamnesis-server";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PatientAnamnesisFormProps {
  token?: string | null;
  patientId?: string | null;
  appointmentId?: string | null;
  protocol?: string | null;
  patientName?: string | null;
  patientPhone?: string | null;
  patientEmail?: string | null;
  onSuccess?: () => void;
  onCancel?: () => void;
  inline?: boolean;
}

const SECTIONS = [
  "Motivo da Consulta & Histórico Odontológico",
  "Alergias & Cuidados Clínicos Importantes",
  "Saúde Geral & Tratamento Médico",
  "Saúde Bucal, Gengiva & Hábitos",
  "Condições de Saúde & Observações Finais",
] as const;

const INPUT_CLASS =
  "w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring aria-invalid:border-destructive";
const LABEL_CLASS = "mb-2 block font-medium text-foreground";

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="mt-2 text-sm font-medium text-destructive">
      {children}
    </p>
  );
}

function Question({
  question,
  number,
  answers,
  invalid,
  onChange,
}: {
  question: AnamnesisQuestion;
  number: number;
  answers: Partial<AnamnesisAnswers>;
  invalid: boolean;
  onChange: (patch: Partial<AnamnesisAnswers>) => void;
}) {
  const id = `anamnese-${question.key}`;
  const errorId = `${id}-erro`;
  const text = `${number}. ${question.label}\u00a0*`;
  const value = answers[question.key];
  const wrapper = cn(question.wide && "sm:col-span-2");

  if (question.type === "text") {
    return (
      <div className={wrapper}>
        <label htmlFor={id} className={LABEL_CLASS}>
          {text}
        </label>
        <input
          id={id}
          type="text"
          maxLength={500}
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          value={(value as string) ?? ""}
          onChange={(e) => onChange({ [question.key]: e.target.value })}
          placeholder={question.placeholder}
          className={INPUT_CLASS}
        />
        {invalid && <FieldError id={errorId}>Responda esta pergunta.</FieldError>}
      </div>
    );
  }

  if (question.type === "conditions") {
    const selected = answers.systemicConditions ?? [];
    const toggle = (condition: string) => {
      if (selected.includes(condition)) {
        onChange({ systemicConditions: selected.filter((c) => c !== condition) });
      } else if (condition === NO_SYSTEMIC_CONDITION) {
        onChange({ systemicConditions: [condition] });
      } else {
        onChange({
          systemicConditions: [...selected.filter((c) => c !== NO_SYSTEMIC_CONDITION), condition],
        });
      }
    };
    return (
      <fieldset
        id={id}
        tabIndex={-1}
        className={cn(wrapper, "outline-none")}
        aria-describedby={invalid ? errorId : undefined}
      >
        <legend className={LABEL_CLASS}>{text}</legend>
        <div className="flex flex-wrap gap-2">
          {[...SYSTEMIC_CONDITIONS_OPTIONS, NO_SYSTEMIC_CONDITION].map((condition) => {
            const isSelected = selected.includes(condition);
            return (
              <button
                key={condition}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggle(condition)}
                className={cn(
                  "min-h-11 px-3.5 py-2 rounded-full border text-sm font-semibold transition-colors cursor-pointer",
                  !isSelected && "bg-background border-border text-muted-foreground hover:bg-muted",
                  isSelected && condition === NO_SYSTEMIC_CONDITION
                    ? "bg-primary border-primary text-primary-foreground"
                    : isSelected && "bg-destructive/10 border-destructive/40 text-destructive",
                  invalid && "border-destructive",
                )}
              >
                {condition}
              </button>
            );
          })}
        </div>
        {invalid && (
          <FieldError id={errorId}>Marque as que você tem ou “{NO_SYSTEMIC_CONDITION}”.</FieldError>
        )}
      </fieldset>
    );
  }

  const { detail } = question;
  const showDetail = detail && value === "Sim";
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      className={cn(wrapper, "outline-none")}
      aria-describedby={invalid ? errorId : undefined}
    >
      <legend className={LABEL_CLASS}>{text}</legend>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {(question.options ?? YES_NO_OPTIONS).map(([option, optionLabel]) => (
            <button
              key={option}
              type="button"
              aria-pressed={value === option}
              onClick={() =>
                onChange({
                  [question.key]: option,
                  // ao sair do "Sim", o detalhe digitado não segue escondido na ficha
                  ...(detail && option !== "Sim" ? { [detail.key]: "" } : {}),
                })
              }
              className={cn(
                "min-h-11 min-w-20 px-4 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                value !== option
                  ? "bg-background text-muted-foreground border-border hover:bg-muted"
                  : question.alert === option
                    ? "bg-destructive text-destructive-foreground border-destructive"
                    : "bg-primary text-primary-foreground border-primary",
                invalid && !value && "border-destructive",
              )}
            >
              {optionLabel}
            </button>
          ))}
        </div>
        {showDetail && (
          <input
            id={`${id}-detalhe`}
            type="text"
            maxLength={500}
            required
            aria-label={detail.placeholder}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            value={(answers[detail.key] as string) ?? ""}
            onChange={(e) => onChange({ [detail.key]: e.target.value })}
            placeholder={detail.placeholder}
            className={INPUT_CLASS}
          />
        )}
      </div>
      {invalid && (
        <FieldError id={errorId}>
          {showDetail ? "Preencha o campo acima." : "Responda esta pergunta."}
        </FieldError>
      )}
    </fieldset>
  );
}

export function PatientAnamnesisForm({
  token,
  patientId,
  appointmentId,
  protocol,
  patientName,
  patientPhone,
  patientEmail,
  onSuccess,
  onCancel,
}: PatientAnamnesisFormProps) {
  // Começa vazio de propósito: resposta presumida em ficha de saúde é risco clínico.
  const [answers, setAnswers] = useState<Partial<AnamnesisAnswers>>({});
  const [contactName, setContactName] = useState(patientName || "");
  const [contactPhone, setContactPhone] = useState(patientPhone || "");
  const [showErrors, setShowErrors] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const missing = missingAnamnesisAnswers(answers);
  const nameMissing = !patientId && contactName.trim().length < 2;
  const phoneMissing = !patientId && contactPhone.replace(/\D/g, "").length < 10;
  const pending = missing.length + Number(nameMissing) + Number(phoneMissing);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (pending > 0) {
      setShowErrors(true);
      toast.error(
        pending === 1 ? "Falta 1 resposta na ficha." : `Faltam ${pending} respostas na ficha.`,
      );
      const firstId = nameMissing
        ? "anamnese-ContactName"
        : phoneMissing
          ? "anamnese-ContactPhone"
          : `anamnese-${missing[0]}`;
      const target = formRef.current?.querySelector<HTMLElement>(`#${firstId}`);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitPatientAnamnesis({
        data: {
          token: token || undefined,
          patientId: patientId || undefined,
          appointmentId: appointmentId || undefined,
          protocol: protocol || undefined,
          patientName: contactName.trim() || undefined,
          patientPhone: contactPhone.trim() || undefined,
          patientEmail: patientEmail || undefined,
          answers,
        },
      });

      if (result.success) {
        setIsDone(true);
        toast.success("Ficha enviada.");
        if (onSuccess) onSuccess();
      } else {
        throw new Error("Não foi possível salvar o formulário.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      console.error("[PatientAnamnesisForm] Submit error:", msg);
      toast.error("Erro ao enviar a ficha. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isDone) {
    return (
      <div className="rounded-lg border border-border bg-accent/60 p-8 text-center space-y-4">
        <div className="mx-auto w-16 h-16 bg-background text-primary rounded-full flex items-center justify-center">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <h3 className="font-display text-2xl font-bold text-foreground">Ficha enviada</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          Recebemos suas respostas. A equipe vai conferir a ficha e depois incluí-la no seu
          prontuário. Se algo mudar ou tiver sido preenchido errado, avise a clínica.
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-4 px-6 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-xs hover:bg-primary-deep transition-colors cursor-pointer"
          >
            Fechar
          </button>
        )}
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-8 text-left">
      <p className="text-base leading-relaxed text-muted-foreground">
        São {ANAMNESIS_QUESTIONS.length} perguntas, todas obrigatórias. Suas respostas são sigilosas
        e ajudam a Dra. Michelle a planejar a sua consulta.
      </p>

      {/* Identificação caso não venha de agendamento logado */}
      {!patientId && (
        <div className="space-y-5">
          <h3 className="font-display text-xl text-foreground">Seus Dados de Identificação</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
            <div>
              <label htmlFor="anamnese-ContactName" className={LABEL_CLASS}>
                Nome Completo *
              </label>
              <input
                id="anamnese-ContactName"
                type="text"
                autoComplete="name"
                required
                aria-invalid={showErrors && nameMissing}
                aria-describedby={showErrors && nameMissing ? "anamnese-nome-erro" : undefined}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Seu nome"
                className={INPUT_CLASS}
              />
              {showErrors && nameMissing && (
                <FieldError id="anamnese-nome-erro">Informe seu nome completo.</FieldError>
              )}
            </div>
            <div>
              <label htmlFor="anamnese-ContactPhone" className={LABEL_CLASS}>
                WhatsApp / Telefone *
              </label>
              <input
                id="anamnese-ContactPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                aria-invalid={showErrors && phoneMissing}
                aria-describedby={showErrors && phoneMissing ? "anamnese-fone-erro" : undefined}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="(00) 00000-0000"
                className={INPUT_CLASS}
              />
              {showErrors && phoneMissing && (
                <FieldError id="anamnese-fone-erro">Informe o telefone com DDD.</FieldError>
              )}
            </div>
          </div>
        </div>
      )}

      {SECTIONS.map((title, index) => (
        <div key={title} className="space-y-5 border-t border-border pt-8">
          <h3
            className={cn(
              "flex items-center gap-2 font-display text-xl",
              index === 1 ? "text-destructive" : "text-foreground",
            )}
          >
            {index === 1 && <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />}
            {index + 1}. {title}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
            {ANAMNESIS_QUESTIONS.map(
              (question, position) =>
                question.section === index + 1 && (
                  <Question
                    key={question.key}
                    question={question}
                    number={position + 1}
                    answers={answers}
                    invalid={showErrors && missing.includes(question.key)}
                    onChange={(patch) => setAnswers((prev) => ({ ...prev, ...patch }))}
                  />
                ),
            )}
            {index === SECTIONS.length - 1 && (
              <div className="sm:col-span-2">
                <label htmlFor="anamnese-notes" className={LABEL_CLASS}>
                  Observações ou algo importante que a Dra. Michelle precisa saber (opcional):
                </label>
                <textarea
                  id="anamnese-notes"
                  rows={3}
                  maxLength={5000}
                  value={answers.notes ?? ""}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Ex: Medo de agulha, preferência de horário, histórico cirúrgico..."
                  className={cn(INPUT_CLASS, "p-3")}
                />
              </div>
            )}
          </div>
        </div>
      ))}

      {showErrors && pending > 0 && (
        <p role="status" className="text-sm font-medium text-destructive">
          {pending === 1 ? "Falta 1 resposta." : `Faltam ${pending} respostas.`} Elas estão marcadas
          em vermelho acima.
        </p>
      )}

      {/* Botões de Ação */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-5 py-3 rounded-full border border-border text-xs font-semibold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            Pular por agora
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto min-h-12 px-8 py-3 rounded-full bg-primary hover:bg-primary-deep text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Enviando...</span>
            </>
          ) : (
            <span>Enviar Ficha Pré-Atendimento</span>
          )}
        </button>
      </div>
    </form>
  );
}
