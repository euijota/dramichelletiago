import { expect, test, devices } from "@playwright/test";
import { createAdmin, db, loginAdmin, samplePdf } from "./helpers";

// Rotinas e Boas Práticas, Fase 1 (docs/spec-rotinas-boas-praticas.md): no celular.

const mobile = { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } };

test.beforeEach(async () => {
  await db.from("practice_documents").delete().is("approved_on", null);
});

test("doutora escreve, anexa e aprova um documento no celular; a revisão guarda o histórico", async ({
  browser,
}) => {
  const admin = await createAdmin();
  const context = await browser.newContext(mobile);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await loginAdmin(page, admin);
  await page.getByRole("button", { name: "Boas Práticas", exact: true }).click();
  await page.getByRole("button", { name: "Documentos", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Rotinas e Boas Práticas" })).toBeVisible();

  // Documento do catálogo: roteiro da RDC e rascunho com as seções.
  await page.getByRole("button", { name: /Protocolo de Urgências e Emergências/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Kit de emergência:")).toBeVisible();
  await expect(dialog.getByLabel(/Texto do documento/)).toHaveValue(/## Kit de emergência/);
  await page.keyboard.press("Escape");

  // Documento extra (art. 113 XVII), novo a cada execução: o banco local guarda as versões.
  const title = `Licença sanitária E2E ${Date.now()}`;
  await page.getByLabel(/Outro documento/).fill(title);
  await page.getByRole("button", { name: "Adicionar" }).click();
  const text = dialog.getByLabel(/Texto do documento/);
  await text.fill("Licença válida até 2027. E2E.");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "urgencia assinado.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await samplePdf("PROTOCOLO DE URGENCIA - E2E")),
  });
  await dialog.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText("Rascunho salvo.")).toBeVisible();

  await dialog.getByRole("button", { name: "Aprovar versão" }).click();
  const confirm = dialog.getByRole("button", { name: "Confirmar aprovação" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Responsável legal que aprovou").fill("Dra. Responsável E2E");
  await confirm.click();
  await expect(page.getByText("Versão aprovada.")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Abrir anexo \(urgencia assinado\.pdf\)/ }).first(),
  ).toBeVisible();

  // Revisão: nova versão; a aprovada não muda e vai para o histórico.
  await dialog.getByRole("button", { name: "Criar revisão (versão 2)" }).click();
  await dialog.getByLabel(/Texto do documento/).fill("Texto revisto");
  await dialog.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(dialog.getByText(/rascunho da versão 2/)).toBeVisible();
  await dialog.getByRole("button", { name: "Descartar rascunho" }).click();
  await expect(page.getByText("Rascunho descartado.")).toBeVisible();
  await expect(
    dialog.getByText(/Versão 1 · aprovada em .* por Dra\. Responsável E2E · vigente/),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  const row = page.getByRole("button", { name: new RegExp(title) });
  await expect(row).toContainText("Em dia");
  await expect(row).toContainText("Versão 1, aprovada em");

  const { data } = await db
    .from("practice_documents")
    .select("version, approved_by, file_path, content")
    .eq("title", title)
    .single();
  expect(data).toMatchObject({ version: 1, approved_by: "Dra. Responsável E2E" });
  expect(data?.file_path).toMatch(/^outro-licenca-sanitaria-e2e-\d+\/[0-9a-f-]+\.pdf$/);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
  await context.close();
});
