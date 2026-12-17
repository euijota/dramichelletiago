import crypto from "node:crypto";
import { expect, test, devices, type Page } from "@playwright/test";
import { createAdmin, db, loginAdmin } from "./helpers";

// Rotinas e Boas Práticas, Fase 2: equipe convidada lança registros no celular; a Dra. anula,
// configura e importa o backup do Kit RDC v13.

const mobile = { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } };
const PORT = 5180;
// Senha da conta de teste: gerada a cada execução, como no createAdmin.
const STAFF_PASS = `${crypto.randomBytes(12).toString("base64url")}9a`;

/** O link do convite aponta para o Auth local, que redireciona com a sessão no "#". Fora da
 * lista de redirects do Auth local, o destino vira o site_url; trocamos pelo app de teste. */
async function followInvite(actionLink: string) {
  const res = await fetch(actionLink, { redirect: "manual" });
  const location = res.headers.get("location")!;
  expect(location).toContain("#access_token=");
  return `http://localhost:${PORT}/convite${location.slice(location.indexOf("#"))}`;
}

/** Atalho para testes que não exercitam a tela de convite. */
async function inviteLink(email: string, name: string) {
  const { data, error } = await db.auth.admin.generateLink({ type: "invite", email });
  if (error) throw error;
  await db.auth.admin.updateUserById(data.user.id, { app_metadata: { full_name: name } });
  const role = await db.from("user_roles").insert({ user_id: data.user.id, role: "staff" });
  if (role.error) throw role.error;
  return followInvite(data.properties.action_link);
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test("ASB convidada cria a senha e lança carga, livro e log no celular", async ({ browser }) => {
  const suffix = crypto.randomUUID().slice(0, 6);
  const email = `asb-${suffix}@example.test`;
  // A Dra. gera o convite na tela e manda pelo WhatsApp.
  const admin = await createAdmin();
  const dra = await (await browser.newContext(mobile)).newPage();
  await loginAdmin(dra, admin);
  await dra.getByRole("button", { name: "Boas Práticas", exact: true }).click();
  await dra.getByRole("button", { name: "Equipe e configurações" }).click();
  await dra.getByLabel("Nome").fill(`ASB Teste ${suffix}`);
  await dra.getByLabel(/E-mail/).fill(email);
  await dra.getByRole("button", { name: "Gerar convite" }).click();
  const whatsapp = dra.getByRole("link", { name: "Enviar pelo WhatsApp" });
  await expect(whatsapp).toBeVisible();
  const text = decodeURIComponent(
    new URL((await whatsapp.getAttribute("href"))!).searchParams.get("text")!,
  );
  expect(text).toContain(`Olá, ASB Teste ${suffix}!`);
  const link = await followInvite(text.match(/https?:\/\/\S+/)![0]);
  await expect(dra.getByText("ainda não criou a senha")).toBeVisible();

  const context = await browser.newContext(mobile);
  const page = await context.newPage();
  const errors = watchErrors(page);

  await page.goto(link);
  await expect(page.getByText(`Olá, ASB Teste ${suffix}.`)).toBeVisible();
  const submit = page.getByRole("button", { name: "Criar senha e entrar" });
  await page.getByLabel("Senha", { exact: true }).fill("curta1");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Senha", { exact: true }).fill(STAFF_PASS);
  await page.getByLabel("Repita a senha").fill(STAFF_PASS);
  await submit.click();
  await expect(page).toHaveURL(/\/rotinas/);
  await expect(page.getByRole("heading", { name: "Rotinas e Boas Práticas" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Equipe e configurações" })).toHaveCount(0);

  // Carga com indicador biológico: o teste semanal passa a ter data.
  const lote = `E2E-${suffix}`;
  await page.getByLabel("Lote da carga").fill(lote);
  await page.getByLabel("Equipamento").fill("Autoclave E2E");
  await page.getByLabel(/Parâmetros do ciclo/).fill("134 °C, 2,1 bar, 4 min");
  await page.getByLabel("Relação dos pacotes").fill("Kit clínico x3");
  await page.getByLabel(/indicador biológico/).check();
  await expect(page.getByLabel("Operador")).toHaveValue(`ASB Teste ${suffix}`);
  await page.getByRole("button", { name: "Salvar carga" }).click();
  await expect(page.getByText(`Lote ${lote}`)).toBeVisible();
  // Autor vem do banco (app_metadata), não do que a pessoa digita.
  const { data: saved } = await db
    .from("practice_records")
    .select("created_by_name")
    .eq("lote", lote)
    .single();
  expect(saved?.created_by_name).toBe(`ASB Teste ${suffix}`);
  await expect(page.getByText(/Próximo até/)).toBeVisible();
  // Equipe não anula.
  await expect(page.getByRole("button", { name: "Anular" })).toHaveCount(0);
  // Lote repetido é barrado.
  await page.getByLabel("Lote da carga").fill(lote.toLowerCase());
  await page.getByLabel(/Parâmetros do ciclo/).fill("x");
  await page.getByLabel("Relação dos pacotes").fill("x");
  await page.getByRole("button", { name: "Salvar carga" }).click();
  await expect(page.getByText(/Já existe uma carga com o lote/)).toBeVisible();

  // Livro: notificação de eventos adversos do mês anterior.
  await page.getByRole("tab", { name: "Livros de registro" }).click();
  await page.getByLabel("Livro").selectOption("notificacao");
  const prev = new Date();
  prev.setDate(1);
  prev.setMonth(prev.getMonth() - 1);
  const comp = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
  await page.getByLabel("Mês de vigilância").fill(comp);
  await page.getByLabel("Quem notificou").fill(`ASB Teste ${suffix}`);
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect(page.getByText("Registrada.")).toBeVisible();

  // Log do pen-drive.
  await page.getByRole("tab", { name: "Log da autoclave" }).click();
  await page.getByLabel("Arquivo do log").setInputFiles({
    name: "ACT_LOG.TXT",
    mimeType: "text/plain",
    buffer: Buffer.from("128 0 1 0 0 1\n159 6 1 1 0 2\n32 0 1 1 2 4\n"),
  });
  await expect(page.getByText(/ciclos no contador/)).toBeVisible();
  await expect(page.getByText("Ciclo nº 2: código 159, alarme 6")).toBeVisible();
  await expect(page.getByText(/o total pulou de 2 para 4/)).toBeVisible();

  // Documentos: só leitura, sem RH.
  await page.getByRole("button", { name: "Documentos" }).click();
  await expect(
    page.getByText("Plano de Gerenciamento de Resíduos", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Gestão de Recursos Humanos")).toHaveCount(0);
  await expect(page.getByLabel(/Outro documento/)).toHaveCount(0);

  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  // App instalado abre em /painel: a equipe vai direto para Rotinas.
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/rotinas/);
  expect(errors).toEqual([]);
  await context.close();
});

test("Dra. anula com motivo, configura a rotina e desativa a equipe", async ({ browser }) => {
  const suffix = crypto.randomUUID().slice(0, 6);
  const staffEmail = `asb2-${suffix}@example.test`;
  await inviteLink(staffEmail, `ASB Dois ${suffix}`);
  const lote = `ANUL-${suffix}`;
  const { error } = await db.from("practice_records").insert({
    kind: "carga",
    occurred_on: new Date().toISOString().slice(0, 10),
    lote,
    data: {
      equip: "Autoclave",
      resultado: "Aprovado",
      ib: false,
      operador: "ASB",
      parametros: "x",
      pacotes: "x",
    },
  });
  if (error) throw error;

  const admin = await createAdmin();
  const context = await browser.newContext(mobile);
  const page = await context.newPage();
  const errors = watchErrors(page);
  await loginAdmin(page, admin);
  await page.getByRole("button", { name: "Boas Práticas", exact: true }).click();

  // Anular: motivo obrigatório; fica visível com nome e motivo.
  const item = page.getByRole("listitem").filter({ hasText: `Lote ${lote}` });
  await item.getByRole("button", { name: "Anular" }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Anular registro" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Motivo/).fill("Lote digitado errado");
  await confirm.click();
  await expect(item.getByText(/Lote digitado errado/)).toBeVisible();
  await expect(item.getByText("Anulado")).toBeVisible();

  // Configurações: vácuo liga o Bowie & Dick na carga.
  await page.getByRole("button", { name: "Equipe e configurações" }).click();
  await page.getByLabel(/bomba de vácuo/).selectOption("sim");
  await page.getByRole("button", { name: "Salvar rotinas" }).click();
  await expect(page.getByText("Perfil salvo.")).toBeVisible();

  // Equipe: aparece e pode ser desativada.
  const member = page.getByRole("listitem").filter({ hasText: staffEmail });
  await expect(member).toBeVisible();
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  const staffId = users.users.find((u) => u.email === staffEmail)!.id;
  await db.auth.admin.updateUserById(staffId, { password: STAFF_PASS });
  await member.getByRole("button", { name: "Desativar acesso" }).click();
  await member.getByRole("button", { name: "Confirmar desativação" }).click();
  await expect(page.getByText(/Acesso desativado/)).toBeVisible();
  await expect(member).toHaveCount(0);
  // Conta desativada não entra mais.
  const login = await db.auth.signInWithPassword({
    email: staffEmail,
    password: STAFF_PASS,
  });
  expect(login.error?.message).toMatch(/banned/i);

  await page.getByRole("button", { name: "Registros" }).click();
  await expect(page.getByLabel(/Bowie & Dick/)).toBeVisible();

  expect(errors).toEqual([]);
  await context.close();
});

test("Dra. importa o backup do Kit RDC v13 uma única vez", async ({ browser }) => {
  const { count } = await db
    .from("practice_records")
    .select("id", { count: "exact", head: true })
    .not("imported_from", "is", null);
  test.skip(!!count, "O banco local já tem uma importação (rode `supabase db reset`).");

  const backup = {
    perfil: { vacuo: "sim", imersao: "sim", tecido: "nao", raiox: "sim" },
    cargas: [
      {
        data: "2026-12-10",
        lote: "V13-L1",
        equip: "Autoclave",
        resultado: "Aprovado",
        ib: true,
        operador: "Ana",
        parametros: "134 °C",
        pacotes: "Kit",
      },
      {
        data: "2026-12-11",
        lote: "V13-L2",
        equip: "Autoclave",
        resultado: "Aprovado",
        ib: false,
        operador: "Ana",
        parametros: "134 °C",
        pacotes: "Kit",
        anulado: { em: "2026-12-11T15:00:00Z", motivo: "lote errado", por: "Dra. Michelle" },
      },
    ],
    registros: [
      {
        id: "r1",
        livro: "pragas",
        data: "2026-12-01",
        executor: "Dedetiza Ltda",
        documento: "CERT-9",
        registradoEm: "2026-12-01T10:00:00Z",
      },
    ],
    logsAutoclave: [],
    validades: [{ id: "v1", nome: "Licença sanitária V13", data: "2027-05-01" }],
    migracao: 12,
  };
  const admin = await createAdmin();
  const context = await browser.newContext(mobile);
  const page = await context.newPage();
  const errors = watchErrors(page);
  await loginAdmin(page, admin);
  await page.getByRole("button", { name: "Boas Práticas", exact: true }).click();
  await page.getByRole("button", { name: "Equipe e configurações" }).click();
  const file = {
    name: "backup-kit-rdc1002.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  };
  await page.getByLabel("Arquivo de backup do Kit RDC").setInputFiles(file);
  await expect(
    page.getByText("2 carga(s), 1 registro(s) de livro, 0 log(s) e 1 validade(s)."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(page.getByText("Backup importado.")).toBeVisible();

  await page.getByRole("button", { name: "Registros" }).click();
  const anulada = page.getByRole("listitem").filter({ hasText: "Lote V13-L2" });
  await expect(anulada.getByText(/lote errado/)).toBeVisible();
  await expect(anulada.getByText(/importado do Kit RDC v13/)).toBeVisible();
  // Perfil veio junto: imersão liga o livro do desinfetante.
  await page.getByRole("tab", { name: "Livros de registro" }).click();
  await expect(page.getByLabel("Livro").locator("option", { hasText: /imersão/ })).toHaveCount(1);

  // Segunda importação é recusada.
  await page.getByRole("button", { name: "Equipe e configurações" }).click();
  await page.getByLabel("Arquivo de backup do Kit RDC").setInputFiles(file);
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(page.getByText(/já foi importado antes/)).toBeVisible();

  expect(errors).toEqual([]);
  await context.close();
});
