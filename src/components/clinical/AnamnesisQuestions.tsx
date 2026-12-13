import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import {
  NO_SYSTEMIC_CONDITION,
  SYSTEMIC_CONDITIONS_OPTIONS,
  YES_NO_OPTIONS,
  type AnamnesisAnswers,
  type AnamnesisQuestion,
} from "@/lib/anamnesis";
import { cn } from "@/lib/utils";

const SECTIONS = [
  "Motivo da Consulta & Histórico Odontológico",
  "Alergias & Cuidados Clínicos Importantes",
  "Saúde Geral & Tratamento Médico",
  "Saúde Bucal, Gengiva & Hábitos",
  "Condições de Saúde & Observações Finais",
] as const;

export const INPUT_CLASS =
  "w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring aria-invalid:border-destructive";
export const LABEL_CLASS = "mb-2 block font-medium text-foreground";

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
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

/** Perguntas da anamnese, usadas na ficha do site e na do painel. `missing` marca os erros. */
export function AnamnesisQuestions({
  questions,
  answers,
  missing,
  notesLabel,
  onChange,
}: {
  questions: readonly AnamnesisQuestion[];
  answers: Partial<AnamnesisAnswers>;
  missing: ReadonlyArray<keyof AnamnesisAnswers>;
  notesLabel: string;
  onChange: (patch: Partial<AnamnesisAnswers>) => void;
}) {
  return (
    <>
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
            {questions.map(
              (question, position) =>
                question.section === index + 1 && (
                  <Question
                    key={question.key}
                    question={question}
                    number={position + 1}
                    answers={answers}
                    invalid={missing.includes(question.key)}
                    onChange={onChange}
                  />
                ),
            )}
            {index === SECTIONS.length - 1 && (
              <div className="sm:col-span-2">
                <label htmlFor="anamnese-notes" className={LABEL_CLASS}>
                  {notesLabel}
                </label>
                <textarea
                  id="anamnese-notes"
                  rows={3}
                  maxLength={5000}
                  value={answers.notes ?? ""}
                  onChange={(e) => onChange({ notes: e.target.value })}
                  placeholder="Ex: Medo de agulha, preferência de horário, histórico cirúrgico..."
                  className={cn(INPUT_CLASS, "p-3")}
                />
              </div>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
