import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageTemplateEditor, type MessageTemplateDraft } from "./MessageTemplateEditor";

const draft: MessageTemplateDraft = {
  name: "Pós-atendimento",
  channel: "whatsapp",
  subject: "",
  body: "Olá, {{patient_first_name}}!",
  is_active: true,
};

describe("Editor de templates de mensagens", () => {
  it("oferece ações de salvar e cancelar dentro do formulário de criação", () => {
    const html = renderToStaticMarkup(
      <MessageTemplateEditor
        initialValue={draft}
        pending={false}
        onCancel={() => {}}
        onSave={() => {}}
        mode="create"
      />,
    );
    expect(html).toMatch(/<form[^>]*>[\s\S]*Novo Template[\s\S]*<\/form>/);
    expect(html).toMatch(/<button type="submit"[^>]*>Salvar<\/button>/);
    expect(html).toMatch(/<button type="button"[^>]*>Cancelar<\/button>/);
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('maxLength="5000"');
    expect(html).toContain("{{booking_url}}");
  });

  it("impede novo envio enquanto a edição está salvando", () => {
    const html = renderToStaticMarkup(
      <MessageTemplateEditor
        initialValue={{ ...draft, channel: "both", subject: "Como você está?" }}
        pending
        onCancel={() => {}}
        onSave={() => {}}
        mode="edit"
      />,
    );
    expect(html).toContain("Editando Template");
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Salvando…<\/button>/);
    expect(html).toContain("Assunto (para e-mail)");
    expect(html).toContain('maxLength="200"');
  });
});
