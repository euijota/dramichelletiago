// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();

async function as<T>(uid: string, sql: string) {
  await db.exec(
    `RESET ROLE; SELECT set_config('test.uid', '${uid}', false); SET ROLE authenticated;`,
  );
  try {
    return (await db.query<T>(sql)).rows;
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
    CREATE TABLE patients(id int PRIMARY KEY);
    INSERT INTO patients VALUES (1), (2);
    ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
    CREATE POLICY clinical_staff_admin_only ON patients FOR ALL TO authenticated
      USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
    GRANT ALL ON patients TO authenticated;
    CREATE TABLE crm_followups(id int, contacted_by uuid);
    ALTER TABLE crm_followups ENABLE ROW LEVEL SECURITY;
    CREATE POLICY crm_followups_admin_insert ON crm_followups FOR INSERT TO authenticated
      WITH CHECK (has_role(auth.uid(), 'admin') AND contacted_by = auth.uid());
    GRANT ALL ON crm_followups TO authenticated;
  `);
  await db.exec(await readFile("supabase/migrations/20261210174904_rls_initplan.sql", "utf8"));
});

describe("regras de acesso otimizadas", () => {
  it("passam a usar (SELECT auth.uid()) e continuam valendo só para admin", async () => {
    const { rows } = await db.query<{ qual: string }>(
      "SELECT qual FROM pg_policies WHERE tablename = 'patients'",
    );
    expect(rows[0].qual).toMatch(/SELECT auth\.uid\(\)/i);
    expect(await as(ADMIN, "SELECT id FROM patients ORDER BY id")).toEqual([{ id: 1 }, { id: 2 }]);
    expect(await as(randomUUID(), "SELECT id FROM patients")).toEqual([]);
  });

  it("follow-up continua exigindo que o registro seja no nome de quem fez", async () => {
    await as(ADMIN, `INSERT INTO crm_followups VALUES (1, '${ADMIN}')`);
    await expect(
      as(ADMIN, `INSERT INTO crm_followups VALUES (2, '${randomUUID()}')`),
    ).rejects.toThrow(/row-level security/);
  });
});
