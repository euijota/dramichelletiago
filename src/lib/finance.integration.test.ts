// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;

const ADMIN_ID = randomUUID();
const OTHER_USER_ID = randomUUID();

async function asRole(role: "postgres" | "authenticated" | "anon", uid?: string) {
  if (role === "postgres") {
    await db.exec("RESET ROLE;");
    return;
  }
  await db.exec(`SET ROLE ${role};`);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [uid ?? ""]);
}

beforeAll(async () => {
  db = new PGlite();

  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;

    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    CREATE TYPE public.app_role AS ENUM ('admin', 'patient');

    CREATE TABLE public.user_roles (
      user_id uuid NOT NULL,
      role public.app_role NOT NULL,
      PRIMARY KEY (user_id, role)
    );

    CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
      SELECT EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_id = _user_id AND role = _role
      );
    $$;

    CREATE TABLE public.patients (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL
    );

    CREATE TABLE public.appointments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL
    );

    CREATE TABLE public.clinical_records (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE
    );
  `);

  await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')`, [ADMIN_ID]);

  const migrationSql = await readFile(
    new URL(
      "../../supabase/migrations/20261209140000_create_financial_transactions.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(migrationSql);
});

beforeEach(async () => {
  await asRole("postgres");
  await db.exec(
    `TRUNCATE public.financial_transactions, public.clinical_records, public.appointments, public.patients CASCADE;`,
  );
});

afterAll(async () => {
  await db?.close();
});

describe("financial_transactions migration & RLS (SQL)", () => {
  it("enforces positive amount_cents, valid payment_method, non-empty description, and paid_on when paid", async () => {
    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, paid_on)
         VALUES ('income', 'Teste', 0, 'pix', '2026-12-09')`,
      ),
    ).rejects.toThrow();

    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, paid_on)
         VALUES ('income', 'Teste', 1000, 'bitcoin', '2026-12-09')`,
      ),
    ).rejects.toThrow();

    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, paid_on)
         VALUES ('income', '   ', 1000, 'pix', '2026-12-09')`,
      ),
    ).rejects.toThrow();

    // status = 'paid' exige paid_on preenchido
    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status, paid_on)
         VALUES ('income', 'Sem data de caixa', 1000, 'pix', 'paid', NULL)`,
      ),
    ).rejects.toThrow();
  });

  it("blocks non-admin, anon, and physical DELETE while allowing admin to settle old pending into today paid_on", async () => {
    await asRole("authenticated", ADMIN_ID);
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status, occurred_on, paid_on)
       VALUES ('income', 'Profilaxia', 25000, 'pix', 'pending', '2026-12-01', NULL)
       RETURNING id`,
    );
    const txId = inserted.rows[0].id;

    // Non-admin cannot read or insert
    await asRole("authenticated", OTHER_USER_ID);
    const otherRead = await db.query(`SELECT id FROM public.financial_transactions`);
    expect(otherRead.rows).toHaveLength(0);

    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status)
         VALUES ('income', 'Invasão', 1000, 'pix', 'pending')`,
      ),
    ).rejects.toThrow();

    // Anon has no privileges
    await asRole("anon");
    await expect(db.query(`SELECT id FROM public.financial_transactions`)).rejects.toThrow();

    // Admin settles old pending into today's cashbox while preserving original occurred_on
    await asRole("authenticated", ADMIN_ID);
    await db.query(
      `UPDATE public.financial_transactions SET status = 'paid', paid_on = '2026-12-09', paid_at = now() WHERE id = $1`,
      [txId],
    );

    const settled = await db.query<{
      status: string;
      occurred_on: string;
      paid_on: string;
    }>(
      `SELECT status, occurred_on::text, paid_on::text FROM public.financial_transactions WHERE id = $1`,
      [txId],
    );
    expect(settled.rows[0].status).toBe("paid");
    expect(settled.rows[0].occurred_on).toBe("2026-12-01");
    expect(settled.rows[0].paid_on).toBe("2026-12-09");

    // Physical DELETE is revoked even for authenticated admin (soft-cancel only)
    await expect(
      db.query(`DELETE FROM public.financial_transactions WHERE id = $1`, [txId]),
    ).rejects.toThrow();

    await db.query(`UPDATE public.financial_transactions SET status = 'cancelled' WHERE id = $1`, [
      txId,
    ]);
    const finalRow = await db.query<{ status: string }>(
      `SELECT status FROM public.financial_transactions WHERE id = $1`,
      [txId],
    );
    expect(finalRow.rows[0].status).toBe("cancelled");
  });

  it("sets patient_id to NULL when an unlinked patient is deleted", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name) VALUES ('Paciente') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;

    const txRes = await db.query<{ id: string }>(
      `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status, occurred_on, paid_on, patient_id)
       VALUES ('income', 'Consulta', 20000, 'cash', 'paid', '2026-12-09', '2026-12-09', $1)
       RETURNING id`,
      [patientId],
    );

    await db.query(`DELETE FROM public.patients WHERE id = $1`, [patientId]);

    const check = await db.query<{ patient_id: string | null }>(
      `SELECT patient_id FROM public.financial_transactions WHERE id = $1`,
      [txRes.rows[0].id],
    );
    expect(check.rows[0].patient_id).toBeNull();
  });
});
