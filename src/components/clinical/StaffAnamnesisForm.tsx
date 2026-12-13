import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  missingAnamnesisAnswers,
  STAFF_ANAMNESIS_QUESTIONS,
  type AnamnesisAnswers,
} from "@/lib/anamnesis";
import { AnamnesisQuestions } from "./AnamnesisQuestions";

/**
 * Ficha preenchida pela equipe. O rascunho vem de fora, guardado por paciente: as respostas
 * de uma pessoa nunca podem aparecer na ficha de outra.
 */
export function StaffAnamnesisForm({
  answers,
  onChange,
  onSave,
}: {
  answers: Partial<AnamnesisAnswers>;
  onChange: (patch: Partial<AnamnesisAnswers>) => void;
  /** Chamado só com a ficha completa. */
  onSave: (answers: Partial<AnamnesisAnswers>) => Promise<void>;
}) {
  const [showErrors, setShowErrors] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const missing = missingAnamnesisAnswers(answers, STAFF_ANAMNESIS_QUESTIONS);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missing.length > 0) {
      setShowErrors(true);
      toast.error(
        missing.length === 1
          ? "Falta 1 resposta na anamnese."
          : `Faltam ${missing.length} respostas na anamnese.`,
      );
      const target = formRef.current?.querySelector<HTMLElement>(`#anamnese-${missing[0]}`);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
      return;
    }
    setIsSaving(true);
    try {
      await onSave(answers);
      setShowErrors(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
      <p className="text-xs text-muted-foreground">
        As {STAFF_ANAMNESIS_QUESTIONS.length} perguntas são obrigatórias e nenhuma vem marcada.
        Confirme cada resposta com o paciente.
      </p>
      <div className="max-h-[620px] space-y-6 overflow-y-auto p-1.5">
        <AnamnesisQuestions
          questions={STAFF_ANAMNESIS_QUESTIONS}
          answers={answers}
          missing={showErrors ? missing : []}
          notesLabel="Outra enfermidade ou observações adicionais (opcional):"
          onChange={onChange}
        />
      </div>
      <button
        type="submit"
        disabled={isSaving}
        className="w-full min-h-11 rounded-xl bg-primary hover:bg-primary-deep text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
      >
        {isSaving ? "Salvando..." : "Salvar Anamnese"}
      </button>
    </form>
  );
}
