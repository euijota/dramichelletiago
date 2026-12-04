// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();
const PATIENT = randomUUID();

async function as<T>(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(
    `RESET ROLE; SELECT set_config('test.uid', '${uid}', false); SET ROLE authenticated;`,
  );
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE app_role AS ENUM ('admin');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE FUNCTION has_role(u uuid, r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = u AND role = r) $$;
    INSERT INTO user_roles VALUES ('${ADMIN}', 'admin');
    CREATE TABLE patients(id uuid PRIMARY KEY);
    INSERT INTO patients VALUES ('${PATIENT}');
  `);
  await db.exec(await readFile("supabase/migrations/20261204232652_crm_followups.sql", "utf8"));
});

describe("registro de contatos do follow-up", () => {
  it("a equipe registra o contato e ele fica no nome de quem fez", async () => {
    await as(
      ADMIN,
      "INSERT INTO crm_followups(patient_id, reason, outcome) VALUES ($1, 'falta', 'agendou')",
      [PATIENT],
    );
    const rows = await as<{ contacted_by: string }>(
      ADMIN,
      "SELECT contacted_by FROM crm_followups",
    );
    expect(rows).toEqual([{ contacted_by: ADMIN }]);
  });

  it("não dá para registrar em nome de outra pessoa, editar ou apagar", async () => {
    await expect(
      as(
        ADMIN,
        "INSERT INTO crm_followups(patient_id, reason, outcome, contacted_by) VALUES ($1, 'falta', 'agendou', $2)",
        [PATIENT, randomUUID()],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(as(ADMIN, "UPDATE crm_followups SET outcome = 'sem_interesse'")).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(ADMIN, "DELETE FROM crm_followups")).rejects.toThrow(/permission denied/);
  });

  it("quem não é admin não lê nem registra", async () => {
    const other = randomUUID();
    expect(await as(other, "SELECT * FROM crm_followups")).toEqual([]);
    await expect(
      as(
        other,
        "INSERT INTO crm_followups(phone_digits, reason, outcome) VALUES ('96999990000', 'retorno', 'sem_resposta')",
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("exige paciente ou telefone e um motivo/resultado válido", async () => {
    await expect(
      as(ADMIN, "INSERT INTO crm_followups(reason, outcome) VALUES ('falta', 'agendou')"),
    ).rejects.toThrow();
    await expect(
      as(
        ADMIN,
        "INSERT INTO crm_followups(patient_id, reason, outcome) VALUES ($1, 'outro', 'agendou')",
        [PATIENT],
      ),
    ).rejects.toThrow();
  });
});
