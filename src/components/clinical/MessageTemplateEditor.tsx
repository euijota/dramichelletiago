import { useId, useState, type FormEvent } from "react";

export type MessageTemplateDraft = {
  name: string;
  channel: "whatsapp" | "email" | "both";
  subject: string;
  body: string;
  is_active: boolean;
};

type MessageTemplateEditorProps = {
  initialValue: MessageTemplateDraft;
  pending: boolean;
  onCancel: () => void;
  onSave: (draft: MessageTemplateDraft) => void;
  mode: "create" | "edit";
  agendaConfirmation?: boolean;
};

const fieldClass =
  "w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const variables = [
  "patient_first_name",
  "patient_full_name",
  "appointment_date_formatted",
  "appointment_time",
  "appointment_plan",
  "original_appointment_date_formatted",
  "original_appointment_time",
  "service_name",
  "protocol",
  "confirmation_link",
  "cancellation_link",
  "anamnesis_link",
  "booking_url",
  "google_review_link",
  "clinic_name",
  "clinic_short_name",
  "clinic_address",
  "clinic_phone",
  "clinic_whatsapp_link",
  "notes",
];

export function MessageTemplateEditor({
  initialValue,
  pending,
  onCancel,
  onSave,
  mode,
  agendaConfirmation = false,
}: MessageTemplateEditorProps) {
  const id = useId();
  const [draft, setDraft] = useState(initialValue);
  const [error, setError] = useState("");

  function setField<K extends keyof MessageTemplateDraft>(key: K, value: MessageTemplateDraft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const name = draft.name.trim();
    const body = draft.body.trim();
    const subject = draft.subject.trim();
    if (!name || !body) {
      setError("Preencha o nome e o corpo da mensagem.");
      return;
    }
    if (name.length > 100 || body.length > 5000 || subject.length > 200) {
      setError("Confira os limites: nome de 100, mensagem de 5.000 e assunto de 200 caracteres.");
      return;
    }
    onSave({ ...draft, name, body, subject });
  }

  return (
    <form
      aria-labelledby={`${id}-title`}
      aria-busy={pending}
      onSubmit={submit}
      className="mt-6 space-y-4 rounded-xl border border-border bg-muted/50 p-4"
    >
      <h4 id={`${id}-title`} className="font-display text-lg text-foreground">
        {mode === "create" ? "Novo Template" : "Editando Template"}
      </h4>
      {!agendaConfirmation && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-name`} className="text-xs font-semibold">
              Nome
            </label>
            <input
              id={`${id}-name`}
              value={draft.name}
              onChange={(event) => setField("name", event.target.value)}
              maxLength={100}
              required
              disabled={pending}
              className={fieldClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-channel`} className="text-xs font-semibold">
              Canal
            </label>
            <select
              id={`${id}-channel`}
              value={draft.channel}
              onChange={(event) =>
                setField("channel", event.target.value as MessageTemplateDraft["channel"])
              }
              disabled={pending}
              className={fieldClass}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="email">E-mail</option>
              <option value="both">Ambos</option>
            </select>
          </div>
        </div>
      )}

      {!agendaConfirmation && draft.channel !== "whatsapp" && (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-subject`} className="text-xs font-semibold">
            Assunto (para e-mail)
          </label>
          <input
            id={`${id}-subject`}
            value={draft.subject}
            onChange={(event) => setField("subject", event.target.value)}
            maxLength={200}
            disabled={pending}
            className={fieldClass}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${id}-body`} className="text-xs font-semibold">
          Corpo da mensagem
        </label>
        <textarea
          id={`${id}-body`}
          aria-describedby={`${id}-help`}
          value={draft.body}
          onChange={(event) => setField("body", event.target.value)}
          rows={6}
          maxLength={5000}
          required
          disabled={pending}
          className={`${fieldClass} font-mono`}
        />
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {agendaConfirmation
            ? "Este texto é usado nos dois botões manuais da agenda. O link seguro é incluído ao abrir o rascunho."
            : "O painel preenche as variáveis ao abrir o rascunho. Salvar o template não envia mensagens."}
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer font-semibold text-primary">
            Variáveis disponíveis
          </summary>
          <ul className="mt-2 flex list-none flex-wrap gap-2 pl-0">
            {variables.map((variable) => (
              <li key={variable}>
                <code className="inline-block rounded-md bg-background px-2 py-1">
                  {`{{${variable}}}`}
                </code>
              </li>
            ))}
          </ul>
        </details>
      </div>

      {!agendaConfirmation && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.is_active}
            onChange={(event) => setField("is_active", event.target.checked)}
            disabled={pending}
            className="rounded border-border accent-primary"
          />
          Ativo
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:cursor-not-allowed disabled:opacity-65"
        >
          {pending ? "Salvando…" : "Salvar"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-65"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
