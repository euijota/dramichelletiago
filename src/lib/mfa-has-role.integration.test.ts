// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();

/** has_role do ponto de vista de uma sessão (usuário + nível de autenticação). */
async function check(sessionUser: string | null, aal: string, target = sessionUser) {
  await db.exec(
    `SELECT set_config('test.uid', '${sessionUser ?? ""}', false), set_config('test.aal', '${aal}', false);`,
  );
  const { rows } = await db.query<{ ok: boolean }>("SELECT public.has_role($1, 'admin') AS ok", [
    target,
  ]);
  return rows[0].ok;
}
async function factor(status: string) {
  await db.exec("DELETE FROM auth.mfa_factors");
  if (status) await db.query("INSERT INTO auth.mfa_factors VALUES ($1, $2)", [ADMIN, status]);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
      AS $$ SELECT jsonb_build_object('aal', nullif(current_setting('test.aal', true), '')) $$;
    CREATE TABLE auth.mfa_factors(user_id uuid, status text);
    CREATE TYPE public.app_role AS ENUM ('admin');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
  `);
  await db.exec(await readFile("supabase/migrations/20261210181147_mfa_has_role.sql", "utf8"));
});

describe("has_role com verificação em duas etapas", () => {
  it("sem app autenticador cadastrado, nada muda", async () => {
    await factor("");
    expect(await check(ADMIN, "aal1")).toBe(true);
  });

  it("com app cadastrado, só vale na sessão que passou pelo código", async () => {
    await factor("verified");
    expect(await check(ADMIN, "aal1")).toBe(false);
    expect(await check(ADMIN, "aal2")).toBe(true);
  });

  it("cadastro não concluído não trava ninguém", async () => {
    await factor("unverified");
    expect(await check(ADMIN, "aal1")).toBe(true);
  });

  it("checagem de outra pessoa ou sem sessão segue a regra antiga", async () => {
    await factor("verified");
    expect(await check(randomUUID(), "aal1", ADMIN)).toBe(true);
    expect(await check(null, "", ADMIN)).toBe(true);
  });

  it("quem não é admin continua sem acesso", async () => {
    await factor("");
    const other = randomUUID();
    expect(await check(other, "aal2")).toBe(false);
  });
});
