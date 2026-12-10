// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();

async function as<T>(sql: string, params: unknown[] = []) {
  await db.exec(
    `RESET ROLE; SELECT set_config('test.uid', '${ADMIN}', false); SET ROLE authenticated;`,
  );
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}
const audit = async () =>
  (
    await db.query<{ action: string; detail: string; actor: string }>(
      "SELECT action, detail, actor FROM clinical_audit_log ORDER BY id",
    )
  ).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TABLE clinical_audit_log (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      at timestamptz NOT NULL DEFAULT now(), actor uuid, action text NOT NULL,
      table_name text NOT NULL, record_id uuid, patient_id uuid, detail text);
    CREATE FUNCTION clinical_audit_immutable() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'imutável'; END; $$;
    CREATE FUNCTION sync_archived_clinical_record_finance() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RETURN NEW; END; $$;
    CREATE TABLE financial_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      transaction_type text NOT NULL, description text NOT NULL, amount_cents integer NOT NULL,
      status text NOT NULL, paid_on date, paid_at timestamptz, patient_id uuid,
      updated_at timestamptz NOT NULL DEFAULT now());
    -- Como em produção: privilégios padrão dão tudo ao authenticated.
    GRANT ALL ON financial_transactions TO authenticated;
  `);
  await db.exec(await readFile("supabase/migrations/20261210173234_financial_audit.sql", "utf8"));
});

describe("financeiro: sem exclusão e com auditoria", () => {
  it("o painel não apaga lançamento nem altera o valor", async () => {
    const [{ id }] = await as<{ id: string }>(
      "INSERT INTO financial_transactions(transaction_type, description, amount_cents, status) VALUES ('income', 'Limpeza', 15000, 'pending') RETURNING id",
    );
    await expect(as("DELETE FROM financial_transactions")).rejects.toThrow(/permission denied/);
    await expect(
      as("UPDATE financial_transactions SET amount_cents = 1 WHERE id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
  });

  it("baixar e cancelar continuam funcionando e entram na trilha", async () => {
    await db.exec("DELETE FROM clinical_audit_log");
    const [{ id }] = await as<{ id: string }>(
      "INSERT INTO financial_transactions(transaction_type, description, amount_cents, status, patient_id) VALUES ('income', 'Restauração', 20000, 'pending', gen_random_uuid()) RETURNING id",
    );
    await as(
      "UPDATE financial_transactions SET status = 'paid', paid_on = current_date, paid_at = now(), updated_at = now() WHERE id = $1",
      [id],
    );
    await as("UPDATE financial_transactions SET updated_at = now() WHERE id = $1", [id]);
    await as("UPDATE financial_transactions SET status = 'cancelled' WHERE id = $1", [id]);

    expect(await audit()).toEqual([
      { action: "insert", detail: "entrada (pending)", actor: ADMIN },
      { action: "update", detail: "status: pending → paid", actor: ADMIN },
      { action: "update", detail: "status: paid → cancelled", actor: ADMIN },
    ]);
  });
});
