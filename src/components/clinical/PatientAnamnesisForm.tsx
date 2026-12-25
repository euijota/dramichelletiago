import React, { useRef, useState } from "react";
import { toast } from "sonner";
import {
  ANAMNESIS_QUESTIONS,
  missingAnamnesisAnswers,
  type AnamnesisAnswers,
} from "@/lib/anamnesis";
import { submitPatientAnamnesis } from "@/lib/anamnesis-server";
import { AnamnesisQuestions, FieldError, INPUT_CLASS, LABEL_CLASS } from "./AnamnesisQuestions";
import { CheckCircle2, Loader2 } from "lucide-react";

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

/**
 * Quantas perguntas obrigatórias já estão respondidas, pela mesma regra do envio.
 * `announce` avisa o leitor de tela só a cada 5 respostas e ao completar.
 */
export function AnamnesisProgress({
  answers,
  announce = false,
}: {
  answers: Partial<AnamnesisAnswers>;
  announce?: boolean;
}) {
  const total = ANAMNESIS_QUESTIONS.length;
  const done = total - missingAnamnesisAnswers(answers).length;
  const label = `${done} de ${total} perguntas obrigatórias respondidas`;
  const milestone = done === total ? total : done - (done % 5);

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <progress
        value={done}
        max={total}
        aria-label={label}
        className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
      />
      {announce && (
        <p role="status" className="sr-only">
          {milestone > 0 ? `${milestone} de ${total} perguntas obrigatórias respondidas.` : ""}
        </p>
      )}
    </div>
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
        e ajudam a Dra. Michelle a planejar a sua consulta. Preencha antes da consulta; em caso de
        dúvida, fale com a equipe.
      </p>

      <AnamnesisProgress answers={answers} announce />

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

      <AnamnesisQuestions
        questions={ANAMNESIS_QUESTIONS}
        answers={answers}
        missing={showErrors ? missing : []}
        notesLabel="Observações ou algo importante que a Dra. Michelle precisa saber (opcional):"
        onChange={(patch) => setAnswers((prev) => ({ ...prev, ...patch }))}
      />

      {showErrors && pending > 0 && (
        <p role="status" className="text-sm font-medium text-destructive">
          {pending === 1 ? "Falta 1 resposta." : `Faltam ${pending} respostas.`} Elas estão marcadas
          em vermelho acima.
        </p>
      )}

      {/* Repetido perto do envio: no celular o topo da ficha já saiu da tela. */}
      <AnamnesisProgress answers={answers} />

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
