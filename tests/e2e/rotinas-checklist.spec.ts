import crypto from "node:crypto";
import { expect, test, devices, type Page } from "@playwright/test";
import { createAdmin, db, loginAdmin } from "./helpers";

// Rotinas e Boas Práticas, Fase 3: perfil do consultório, checklist dos 51 itens e relatório para
// a vigilância (docs/spec-rotinas-boas-praticas.md).

const mobile = { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } };

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test("Dra. preenche o perfil, marca o checklist e gera o relatório", async ({ browser }) => {
  const suffix = crypto.randomUUID().slice(0, 6);
  const lote = `REL-${suffix}`;
  const today = new Date().toISOString().slice(0, 10);
  await db.from("practice_checklist").delete().gte("item_id", 0);
  const { error } = await db.from("practice_records").insert({
    kind: "carga",
    occurred_on: today,
    lote,
    data: {
      equip: "Autoclave Rel",
      resultado: "Aprovado",
      ib: true,
      operador: "Ana",
      parametros: "134 °C",
      pacotes: "Kit",
    },
  });
  if (error) throw error;

  const admin = await createAdmin();
  const context = await browser.newContext(mobile);
  const page = await context.newPage();
  const errors = watchErrors(page);
  await loginAdmin(page, admin);
  await page.getByRole("button", { name: "Boas Práticas", exact: true }).click();

  // Perfil: sem raio-X, 1 dentista, já funcionava em 16/12/2025 (liminar).
  await page.getByRole("button", { name: "Equipe e configurações" }).click();
  await page.getByLabel("Tem equipamento de raio-X?").selectOption("nao");
  await page.getByLabel(/já funcionava em 16\/12\/2025/).selectOption("sim");
  await page.getByLabel("Nome do serviço").fill(`Consultório E2E ${suffix}`);
  await page.getByLabel("Responsável técnico (RT)").fill("Dra. Teste");
  await page.getByLabel("CRO do RT").fill("AP-1234");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByText("Perfil salvo.")).toBeVisible();

  // Checklist: raio-X vira N/A sozinho; liminar tira 8 itens da conta.
  await page.getByRole("button", { name: "Checklist" }).click();
  await expect(page.getByText("Suspensos pela liminar: 8")).toBeVisible();
  const radiologia = page
    .getByRole("listitem")
    .filter({ hasText: "Equipamento de raio-X cadastrado" });
  await expect(radiologia.getByText(/não tem raio-X/)).toBeVisible();
  await expect(radiologia.getByRole("button", { name: "Conforme", exact: true })).toHaveCount(0);

  const item1 = page.getByRole("listitem").filter({ hasText: "Licença sanitária vigente emitida" });
  await item1.getByRole("button", { name: "Conforme", exact: true }).click();
  await expect(item1.getByRole("button", { name: "Conforme", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const sdbpf = page.getByRole("listitem").filter({ hasText: "SDBPF aprovada e assinada" });
  await sdbpf.getByRole("button", { name: "Não conforme" }).click();
  await expect(
    page.getByRole("heading", { name: "Prioridades: itens não conformes" }),
  ).toBeVisible();
  await expect(page.getByText("Conformes: 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Não conformes: 1", { exact: true })).toBeVisible();

  // Gravou no banco (não só na tela).
  await expect
    .poll(
      async () =>
        (await db.from("practice_checklist").select("item_id, status").order("item_id")).data,
    )
    .toEqual([
      { item_id: 1, status: "ok" },
      { item_id: 11, status: "bad" },
    ]);

  // Relatório.
  await page.getByRole("button", { name: "Relatório RDC" }).click();
  const [report] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: "Abrir relatório" }).click(),
  ]);
  const reportErrors = watchErrors(report);
  await expect(
    report.getByRole("heading", { name: /Relatório de registros e adequação/ }),
  ).toBeVisible();
  await expect(report.getByText(`Consultório E2E ${suffix}`)).toBeVisible();
  await expect(report.getByText("Dra. Teste, CRO AP-1234").first()).toBeVisible();
  await expect(report.getByText(/Suspensos: 8/)).toBeVisible();
  await expect(
    report.getByRole("cell", { name: /SDBPF aprovada e assinada/ }).first(),
  ).toBeVisible();
  await expect(report.getByRole("cell", { name: lote })).toBeVisible();
  await expect(report.getByRole("heading", { name: "Declaração e assinaturas" })).toBeVisible();
  await expect(report.getByRole("button", { name: /Imprimir ou salvar em PDF/ })).toBeVisible();
  // Na impressão, o botão some.
  await report.emulateMedia({ media: "print" });
  await expect(report.getByRole("button", { name: /Imprimir ou salvar em PDF/ })).toBeHidden();
  await report.emulateMedia({ media: "screen" });
  expect(await report.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
    false,
  );

  expect(errors).toEqual([]);
  expect(reportErrors).toEqual([]);
  await context.close();
});

test("relatório de período passado mostra o teste semanal daquela data, não vencido até hoje", async ({
  browser,
}) => {
  const suffix = crypto.randomUUID().slice(0, 6);
  const { error } = await db.from("practice_records").insert({
    kind: "carga",
    occurred_on: "2026-01-10",
    lote: `JAN-${suffix}`,
    data: {
      equip: "Autoclave",
      resultado: "Aprovado",
      ib: true,
      operador: "Ana",
      parametros: "x",
      pacotes: "x",
    },
  });
  if (error) throw error;
  const admin = await createAdmin();
  const page = await (await browser.newContext(mobile)).newPage();
  await loginAdmin(page, admin);
  await page.goto("/relatorio-rdc?de=2026-01-01&ate=2026-01-12");
  const row = page.getByRole("row").filter({ hasText: "Teste semanal da autoclave" });
  await expect(row).toContainText("situação em 12/01/2026");
  await expect(row).toContainText("17/01/2026");
  await expect(row).toContainText("Vence em 5 dia(s)");
  await expect(page.getByText("Período dos registros")).toBeVisible();
  await expect(page.getByRole("cell", { name: `JAN-${suffix}` })).toBeVisible();
});
