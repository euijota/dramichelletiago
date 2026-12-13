import React, { useState } from "react";
import { toast } from "sonner";
import {
  DEFAULT_ANAMNESIS_ANSWERS,
  SYSTEMIC_CONDITIONS_OPTIONS,
  type AnamnesisAnswers,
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
  defaultReason?: string | null;
  onSuccess?: () => void;
  onCancel?: () => void;
  inline?: boolean;
}

export function PatientAnamnesisForm({
  token,
  patientId,
  appointmentId,
  protocol,
  patientName,
  patientPhone,
  patientEmail,
  defaultReason,
  onSuccess,
  onCancel,
  inline = false,
}: PatientAnamnesisFormProps) {
  const [form, setForm] = useState<AnamnesisAnswers>(() => ({
    ...DEFAULT_ANAMNESIS_ANSWERS,
    reasonForVisit: defaultReason || "",
  }));

  const [contactName, setContactName] = useState(patientName || "");
  const [contactPhone, setContactPhone] = useState(patientPhone || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);

  // Helper para atualizar campos simples
  const updateField = <K extends keyof AnamnesisAnswers>(key: K, value: AnamnesisAnswers[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Helper para alternar condições sistêmicas
  const toggleSystemic = (condition: string) => {
    setForm((prev) => {
      const exists = prev.systemicConditions.includes(condition);
      return {
        ...prev,
        systemicConditions: exists
          ? prev.systemicConditions.filter((c) => c !== condition)
          : [...prev.systemicConditions, condition],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!patientId && !contactName.trim()) {
      toast.error("Por favor, preencha seu nome completo.");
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
          answers: form,
        },
      });

      if (result.success) {
        setIsDone(true);
        toast.success("Ficha de anamnese salva com sucesso!");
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
        <h3 className="font-display text-2xl font-bold text-foreground">
          Ficha Pré-Atendimento Concluída!
        </h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          A Dra. Michelle Tiago já recebeu suas informações clínicas e histórico médico no
          prontuário digital. Muito obrigado pela sua colaboração!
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
    <form onSubmit={handleSubmit} className="space-y-8 text-left">
      <p className="text-base leading-relaxed text-muted-foreground">
        São 20 perguntas. Suas respostas são sigilosas e ajudam a Dra. Michelle a planejar a sua
        consulta.
      </p>

      {/* Identificação caso não venha de agendamento logado */}
      {!patientId && (
        <div className="space-y-5">
          <h3 className="flex items-center gap-2 font-display text-xl text-foreground">
            Seus Dados de Identificação
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
            <div>
              <label
                htmlFor="anamnese-ContactName"
                className="mb-2 block font-medium text-foreground"
              >
                Nome Completo *
              </label>
              <input
                id="anamnese-ContactName"
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Seu nome"
                className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label
                htmlFor="anamnese-ContactPhone"
                className="mb-2 block font-medium text-foreground"
              >
                WhatsApp / Telefone
              </label>
              <input
                id="anamnese-ContactPhone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="(00) 00000-0000"
                className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        </div>
      )}

      {/* BLOCO 1: Consulta & Sorriso */}
      <div className="space-y-5 border-t border-border pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-foreground">
          1. Motivo da Consulta & Histórico Odontológico
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
          <div>
            <label
              htmlFor="anamnese-reasonForVisit"
              className="mb-2 block font-medium text-foreground"
            >
              1. Qual o motivo principal da sua consulta?
            </label>
            <input
              id="anamnese-reasonForVisit"
              type="text"
              value={form.reasonForVisit}
              onChange={(e) => updateField("reasonForVisit", e.target.value)}
              placeholder="Ex: Avaliação, dor, limpeza, dente quebrado, estética..."
              className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label
              htmlFor="anamnese-lastDentalTreatment"
              className="mb-2 block font-medium text-foreground"
            >
              2. Quando foi sua última consulta com dentista?
            </label>
            <input
              id="anamnese-lastDentalTreatment"
              type="text"
              value={form.lastDentalTreatment}
              onChange={(e) => updateField("lastDentalTreatment", e.target.value)}
              placeholder="Ex: Menos de 6 meses, há 1 ano, mais de 2 anos..."
              className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-2 block font-medium text-foreground">
              3. Há algo que lhe incomoda no seu sorriso?
            </label>
            <div
              role="group"
              aria-label="3. Há algo que lhe incomoda no seu sorriso?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.smileComplaint === opt}
                    onClick={() => updateField("smileComplaint", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.smileComplaint === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.smileComplaint === "Sim" && (
                <input
                  type="text"
                  value={form.smileComplaintDetails}
                  onChange={(e) => updateField("smileComplaintDetails", e.target.value)}
                  aria-label="O que você gostaria de melhorar? (Ex: Cor amarelada, espaço, formato)"
                  placeholder="O que você gostaria de melhorar? (Ex: Cor amarelada, espaço, formato)"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              4. Já realizou tratamento ortodôntico (usou aparelho)?
            </label>
            <div
              role="group"
              aria-label="4. Já realizou tratamento ortodôntico (usou aparelho)?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.previousOrthodontics === opt}
                  onClick={() => updateField("previousOrthodontics", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.previousOrthodontics === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* BLOCO 2: Alergias & Cuidados Especiais (Crítico) */}
      <div className="space-y-5 border-t border-border pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-destructive">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" /> 2. Alergias & Cuidados
          Clínicos Importantes
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
          <div>
            <label className="mb-2 block font-medium text-foreground">
              5. Tem alergia a algum medicamento? *
            </label>
            <div
              role="group"
              aria-label="5. Tem alergia a algum medicamento? *"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.drugAllergy === opt}
                    onClick={() => updateField("drugAllergy", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.drugAllergy === opt
                        ? opt === "Sim"
                          ? "bg-destructive text-destructive-foreground border-destructive"
                          : "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.drugAllergy === "Sim" && (
                <input
                  type="text"
                  required
                  value={form.drugAllergyDetails}
                  onChange={(e) => updateField("drugAllergyDetails", e.target.value)}
                  aria-label="Qual medicamento? (Ex: Dipirona, Penicilina)"
                  placeholder="Qual medicamento? (Ex: Dipirona, Penicilina)"
                  className="w-full min-h-11 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-destructive"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              6. Teve alguma reação à anestesia local de dentista?
            </label>
            <div
              role="group"
              aria-label="6. Teve alguma reação à anestesia local de dentista?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.localAnesthesiaReaction === opt}
                  onClick={() => updateField("localAnesthesiaReaction", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.localAnesthesiaReaction === opt
                      ? opt === "Sim"
                        ? "bg-destructive text-destructive-foreground border-destructive"
                        : "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              7. Tem reação alérgica a algum alimento?
            </label>
            <div
              role="group"
              aria-label="7. Tem reação alérgica a algum alimento?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.foodAllergy === opt}
                    onClick={() => updateField("foodAllergy", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.foodAllergy === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.foodAllergy === "Sim" && (
                <input
                  type="text"
                  value={form.foodAllergyDetails}
                  onChange={(e) => updateField("foodAllergyDetails", e.target.value)}
                  aria-label="Qual alimento?"
                  placeholder="Qual alimento?"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              8. Quando você se corta, sangra muito ou demora a parar?
            </label>
            <div
              role="group"
              aria-label="8. Quando você se corta, sangra muito ou demora a parar?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.excessiveBleeding === opt}
                  onClick={() => updateField("excessiveBleeding", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.excessiveBleeding === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-2 block font-medium text-foreground">
              9. Já teve desmaios, crises nervosas, epilepsia ou convulsão?
            </label>
            <div
              role="group"
              aria-label="9. Já teve desmaios, crises nervosas, epilepsia ou convulsão?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.faintingOrEpilepsy === opt}
                  onClick={() => updateField("faintingOrEpilepsy", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.faintingOrEpilepsy === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* BLOCO 3: Saúde Geral & Medicamentos */}
      <div className="space-y-5 border-t border-border pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-foreground">
          3. Saúde Geral & Tratamento Médico
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
          <div>
            <label className="mb-2 block font-medium text-foreground">
              10. Está fazendo algum tratamento médico atualmente?
            </label>
            <div
              role="group"
              aria-label="10. Está fazendo algum tratamento médico atualmente?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.medicalTreatment === opt}
                    onClick={() => updateField("medicalTreatment", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.medicalTreatment === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.medicalTreatment === "Sim" && (
                <input
                  type="text"
                  value={form.medicalTreatmentDetails}
                  onChange={(e) => updateField("medicalTreatmentDetails", e.target.value)}
                  aria-label="Qual tratamento médico?"
                  placeholder="Qual tratamento médico?"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              11. Toma algum medicamento de uso contínuo ou frequente?
            </label>
            <div
              role="group"
              aria-label="11. Toma algum medicamento de uso contínuo ou frequente?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.takingMedication === opt}
                    onClick={() => updateField("takingMedication", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.takingMedication === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.takingMedication === "Sim" && (
                <input
                  type="text"
                  value={form.continuousMeds}
                  onChange={(e) => updateField("continuousMeds", e.target.value)}
                  aria-label="Quais remédios?"
                  placeholder="Quais remédios?"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              12. Sua pressão arterial costuma ser normal?
            </label>
            <div
              role="group"
              aria-label="12. Sua pressão arterial costuma ser normal?"
              className="flex gap-2"
            >
              <button
                type="button"
                aria-pressed={form.normalBloodPressure === "Sim"}
                onClick={() => updateField("normalBloodPressure", "Sim")}
                className={cn(
                  "min-h-11 flex-1 px-2 py-2 rounded-full border font-semibold transition-colors cursor-pointer text-center",
                  form.normalBloodPressure === "Sim"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:bg-muted",
                )}
              >
                Sim (Normal)
              </button>
              <button
                type="button"
                aria-pressed={form.normalBloodPressure === "Não"}
                onClick={() => updateField("normalBloodPressure", "Não")}
                className={cn(
                  "min-h-11 flex-1 px-2 py-2 rounded-full border font-semibold transition-colors cursor-pointer text-center",
                  form.normalBloodPressure === "Não"
                    ? "bg-destructive text-destructive-foreground border-destructive"
                    : "bg-background text-muted-foreground border-border hover:bg-muted",
                )}
              >
                Não (Pressão Alta / Baixa)
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              13. Para mulheres: Está grávida no momento?
            </label>
            <div
              role="group"
              aria-label="13. Para mulheres: Está grávida no momento?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.pregnant === opt}
                    onClick={() => updateField("pregnant", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.pregnant === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.pregnant === "Sim" && (
                <input
                  type="text"
                  value={form.pregnantMonth}
                  onChange={(e) => updateField("pregnantMonth", e.target.value)}
                  aria-label="Qual mês ou trimestre?"
                  placeholder="Qual mês ou trimestre?"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BLOCO 4: Saúde Bucal & Sintomas */}
      <div className="space-y-5 border-t border-border pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-foreground">
          4. Saúde Bucal, Gengiva & Hábitos
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
          <div>
            <label className="mb-2 block font-medium text-foreground">
              14. Sua gengiva sangra com facilidade (ao escovar ou passar fio)?
            </label>
            <div
              role="group"
              aria-label="14. Sua gengiva sangra com facilidade (ao escovar ou passar fio)?"
              className="flex gap-2"
            >
              {(["Não", "Às vezes", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.bleedingGums === opt}
                  onClick={() => updateField("bleedingGums", opt)}
                  className={cn(
                    "min-h-11 flex-1 px-2 py-2 rounded-full border font-semibold transition-colors cursor-pointer text-center",
                    form.bleedingGums === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              15. Sente sensibilidade nos dentes (frio, quente, doce)?
            </label>
            <div
              role="group"
              aria-label="15. Sente sensibilidade nos dentes (frio, quente, doce)?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.sensitivity === opt}
                  onClick={() => updateField("sensitivity", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.sensitivity === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              16. Costuma ranger ou apertar os dentes (ao dormir ou no estresse)?
            </label>
            <div
              role="group"
              aria-label="16. Costuma ranger ou apertar os dentes (ao dormir ou no estresse)?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.bruxism === opt}
                  onClick={() => updateField("bruxism", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.bruxism === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              17. Sente dores de cabeça, face, ouvido ou estalos no maxilar?
            </label>
            <div
              role="group"
              aria-label="17. Sente dores de cabeça, face, ouvido ou estalos no maxilar?"
              className="flex gap-2"
            >
              {(["Não", "Sim"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={form.facialOrTmjPain === opt}
                  onClick={() => updateField("facialOrTmjPain", opt)}
                  className={cn(
                    "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                    form.facialOrTmjPain === opt
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              18. Tem hábito de roer unhas ou morder objetos/canetas?
            </label>
            <div
              role="group"
              aria-label="18. Tem hábito de roer unhas ou morder objetos/canetas?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.habits === opt}
                    onClick={() => updateField("habits", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.habits === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.habits === "Sim" && (
                <input
                  type="text"
                  value={form.habitsDetails}
                  onChange={(e) => updateField("habitsDetails", e.target.value)}
                  aria-label="Qual hábito?"
                  placeholder="Qual hábito?"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-foreground">
              19. É fumante (cigarros, palheiro, vape)?
            </label>
            <div
              role="group"
              aria-label="19. É fumante (cigarros, palheiro, vape)?"
              className="flex flex-col gap-2"
            >
              <div className="flex gap-2">
                {(["Não", "Sim"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={form.smoking === opt}
                    onClick={() => updateField("smoking", opt)}
                    className={cn(
                      "min-h-11 min-w-20 py-2 rounded-full border font-semibold transition-colors cursor-pointer",
                      form.smoking === opt
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {form.smoking === "Sim" && (
                <input
                  type="text"
                  value={form.smokingDetails}
                  onChange={(e) => updateField("smokingDetails", e.target.value)}
                  aria-label="Frequência / quantidade por dia"
                  placeholder="Frequência / quantidade por dia"
                  className="w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BLOCO 5: Condições Sistêmicas & Observações */}
      <div className="space-y-5 border-t border-border pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-foreground">
          5. Condições de Saúde & Observações Finais
        </h3>

        <div className="space-y-6 text-sm">
          <div>
            <label className="mb-2 block font-medium text-foreground">
              20. Marque se você possui alguma das condições abaixo:
            </label>
            <div
              role="group"
              aria-label="20. Marque se você possui alguma das condições abaixo:"
              className="flex flex-wrap gap-2"
            >
              {SYSTEMIC_CONDITIONS_OPTIONS.map((cond) => {
                const isSelected = form.systemicConditions.includes(cond);
                return (
                  <button
                    key={cond}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSystemic(cond)}
                    className={cn(
                      "min-h-11 px-3.5 py-2 rounded-full border text-sm font-semibold transition-colors cursor-pointer",
                      isSelected
                        ? "bg-destructive/10 border-destructive/40 text-destructive"
                        : "bg-background border-border text-muted-foreground hover:bg-muted/60",
                    )}
                  >
                    {cond}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="anamnese-notes" className="mb-2 block font-medium text-foreground">
              Observações ou algo importante que a Dra. Michelle precisa saber:
            </label>
            <textarea
              id="anamnese-notes"
              rows={3}
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Ex: Medo de agulha, preferência de horário, histórico cirúrgico..."
              className="w-full min-h-11 rounded-lg border border-border bg-background p-3 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </div>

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
              <span>Gravando no Prontuário...</span>
            </>
          ) : (
            <>
              <span>Enviar Ficha Pré-Atendimento</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
