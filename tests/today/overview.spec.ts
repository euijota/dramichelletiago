import { expect, test } from "@playwright/test";
import { mockClinic } from "./fixtures";

test("abre Hoje por padrão e navega para o prontuário e a aba de orçamento", async ({
  context,
  page,
}) => {
  const { patient } = await mockClinic(context);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: "Hoje no consultório" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Recebido neste mês/ })).toContainText("200,00");
  await expect(page.getByRole("button", { name: /^A receber/ })).toContainText("150,00");
  await expect(page.getByText("Paciente Cancelado", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Plano de restaurações · Há 1 dia")).toBeVisible();
  const proposals = page.getByRole("region", { name: "Orçamentos aguardando resposta" });
  await proposals.getByRole("button", { name: /Paciente de Demonstração/ }).click();
  await expect(page.getByRole("tab", { name: "Orçamentos", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText(patient.name, { exact: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

for (const width of [1440, 768, 390, 375, 414]) {
  test(`Hoje funciona a ${width}px e oferece ações acessíveis`, async ({ context, page }) => {
    await mockClinic(context);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/painel");
    await expect(
      page
        .getByRole("region", { name: "Para chamar de volta" })
        .getByRole("link", { name: /Chamar .* para retorno no WhatsApp/ }),
    ).toHaveAttribute("href", /api.whatsapp.com\/send\?phone=5511900000000&text=/);
    await expect(page.getByRole("region", { name: "Pagamentos em atraso" })).toContainText(
      "150,00",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const schedule = page.getByRole("region", { name: "Atendimentos de hoje" });
    await expect(
      schedule.getByRole("button", { name: "Ver prontuário de Paciente Atendido" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Novo agendamento" })).toHaveCount(
      width < 640 ? 1 : 0,
    );
    await page.screenshot({ path: `artifacts/hoje-${width}.png`, fullPage: true });
    await page
      .getByRole("button", { name: "Ver todos: Atendimentos de hoje", exact: true })
      .click();
    await expect(page.locator("#agenda-calendar")).toBeVisible();
  });
}

test("base vazia mostra estados vazios sem dados fictícios", async ({ context, page }) => {
  await mockClinic(context, { empty: true });
  await page.goto("/painel");
  await expect(page.getByText("Nenhuma consulta agendada para hoje.")).toBeVisible();
  await expect(page.getByText("Nenhum orçamento em aberto para acompanhar.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^A receber/ })).toContainText("R$");
  await expect(page.getByRole("region", { name: "Pagamentos em atraso" })).toHaveCount(0);
});

test("falha financeira não esconde os atendimentos nem exibe zero", async ({ context, page }) => {
  await mockClinic(context, { failFinance: true });
  await page.goto("/painel");
  await expect(page.getByRole("region", { name: "Atendimentos de hoje" })).toContainText(
    "Paciente de Demonstração",
  );
  await expect(
    page.getByRole("region", { name: "Pagamentos em atraso" }).getByRole("alert"),
  ).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("button", { name: /^A receber/ })).toContainText(
    "Dados indisponíveis",
  );
});

test("Registrar abre o plano e a ficha do paciente correto", async ({ context, page }) => {
  await mockClinic(context);
  await page.goto("/painel");
  await page
    .getByRole("button", { name: "Registrar atendimento de Paciente de Demonstração", exact: true })
    .click();
  await expect(
    page.getByRole("tab", { name: "Plano e Ficha Clínica", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});

test("a nova entrada continua protegida por login", async ({ page }) => {
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/auth$/);
  await expect(page.getByRole("heading", { name: "Entrar no painel" })).toBeVisible();
});

test("de Hoje até o atendimento contado e salvo", async ({ context, page }) => {
  await mockClinic(context);
  const writes: string[] = [];
  page.on("request", (request) => {
    if (["POST", "PATCH"].includes(request.method()))
      writes.push(new URL(request.url()).pathname.split("/").at(-1)!);
  });
  await page.goto("/painel");
  await page
    .getByRole("button", { name: "Registrar atendimento de Paciente de Demonstração", exact: true })
    .click();
  await page.getByRole("button", { name: "Contar atendimento" }).click();
  await page
    .getByRole("textbox", { name: "Relato do atendimento" })
    .fill("Alérgica a dipirona. Cárie no 36 oclusal. Fiz limpeza hoje, pagou 180 no pix.");
  await page.getByRole("button", { name: "Organizar" }).click();
  await expect(page.getByText("Nada foi gravado ainda.", { exact: false })).toBeVisible();
  expect(writes).not.toContain("clinical_records");
  await page.getByRole("button", { name: "Revisei, salvar" }).click();
  await expect(page.getByRole("heading", { name: "Atendimento salvo" })).toBeVisible();
  expect(writes.filter((name) => name === "clinical_records")).toHaveLength(2);
  expect(writes).toContain("odontogram_procedures");
  expect(writes.filter((name) => name === "clinical_record_patient_payment")).toHaveLength(1);
});
