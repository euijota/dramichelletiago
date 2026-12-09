// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;

const ADMIN_ID = randomUUID();
const OTHER_USER_ID = randomUUID();

async function asRole(role: "postgres" | "authenticated" | "anon" | "service_role", uid?: string) {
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

    CREATE OR REPLACE FUNCTION auth.role() RETURNS text
    LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.role', true), '');
    $$;

    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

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
      name text NOT NULL,
      funnel_stage text
    );

    CREATE TABLE public.appointments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
      patient_name text NOT NULL DEFAULT 'Paciente Fictício',
      appointment_date date NOT NULL DEFAULT '2026-12-10',
      appointment_time time NOT NULL DEFAULT '14:30:00',
      status text NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE public.appointment_link_tokens (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      allowed_actions text[] NOT NULL DEFAULT ARRAY['confirm', 'cancel'],
      expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
      revoked_at timestamptz
    );

    CREATE TABLE public.clinical_records (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
      record_type text NOT NULL DEFAULT 'pagamento',
      record_date timestamptz NOT NULL DEFAULT now(),
      title text,
      content text NOT NULL DEFAULT '',
      archived_at timestamptz
    );

    GRANT SELECT, INSERT, UPDATE ON public.patients, public.clinical_records TO authenticated;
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
    `TRUNCATE public.financial_transactions, public.clinical_records, public.appointment_link_tokens, public.appointments, public.patients CASCADE;`,
  );
});

afterAll(async () => {
  await db?.close();
});

describe("financial_transactions migration, atomicity & calendar_uid (SQL)", () => {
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

    await asRole("authenticated", OTHER_USER_ID);
    const otherRead = await db.query(`SELECT id FROM public.financial_transactions`);
    expect(otherRead.rows).toHaveLength(0);

    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status)
         VALUES ('income', 'Invasão', 1000, 'pix', 'pending')`,
      ),
    ).rejects.toThrow();

    await asRole("anon");
    await expect(db.query(`SELECT id FROM public.financial_transactions`)).rejects.toThrow();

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

  it("rolls back both clinical_records and financial_transactions on failure and allows clean retry without duplicates", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name, funnel_stage) VALUES ('Paciente Fictício', 'orcamento') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;

    await asRole("authenticated", ADMIN_ID);

    // 1. Falha no insert de financial_transactions (payment_method inválido) faz rollback do clinical_records
    await expect(
      db.query(
        `SELECT public.clinical_record_patient_payment($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          patientId,
          "Pagamento (Inválido) — R$ 250,00",
          "Conteúdo",
          "Avaliação",
          25000,
          "metodo_invalido",
          "paid",
          "Consulta / Procedimento",
          "tratamento",
        ],
      ),
    ).rejects.toThrow();

    await asRole("postgres");
    const recsAfterFail = await db.query(
      `SELECT id FROM public.clinical_records WHERE patient_id = $1`,
      [patientId],
    );
    const txAfterFail = await db.query(
      `SELECT id FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(recsAfterFail.rows).toHaveLength(0);
    expect(txAfterFail.rows).toHaveLength(0);

    // 2. Retry válido grava exatamente 1 registro no prontuário e 1 lançamento vinculado no Caixa
    await asRole("authenticated", ADMIN_ID);
    const okRes = await db.query<{
      result: { clinical_record_id: string; transaction_id: string };
    }>(
      `SELECT public.clinical_record_patient_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) AS result`,
      [
        patientId,
        "Pagamento (PIX) — R$ 250,00",
        "Conteúdo",
        "Avaliação",
        25000,
        "pix",
        "paid",
        "Consulta / Procedimento",
        "tratamento",
      ],
    );

    await asRole("postgres");
    const recsAfterRetry = await db.query<{ id: string }>(
      `SELECT id FROM public.clinical_records WHERE patient_id = $1`,
      [patientId],
    );
    const txAfterRetry = await db.query<{
      id: string;
      clinical_record_id: string;
      amount_cents: number;
    }>(
      `SELECT id, clinical_record_id, amount_cents FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(recsAfterRetry.rows).toHaveLength(1);
    expect(txAfterRetry.rows).toHaveLength(1);
    expect(txAfterRetry.rows[0].clinical_record_id).toBe(okRes.rows[0].result.clinical_record_id);
    expect(txAfterRetry.rows[0].amount_cents).toBe(25000);
  });

  it("approves budget and records payment atomically (rolls back on invalid amount, succeeds on retry)", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name, funnel_stage) VALUES ('Paciente Orçamento', 'orcamento') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;

    const budgetRes = await db.query<{ id: string }>(
      `INSERT INTO public.clinical_records (patient_id, record_type, title, content)
       VALUES ($1, 'orcamento', 'Orçamento Plano A [Aberto]', 'Total: R$ 1.500,00')
       RETURNING id`,
      [patientId],
    );
    const budgetId = budgetRes.rows[0].id;

    await asRole("authenticated", ADMIN_ID);

    // 1. Valor inválido (0) aborta toda a operação e preserva o orçamento [Aberto]
    await expect(
      db.query(
        `SELECT public.clinical_approve_budget_with_payment($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          budgetId,
          patientId,
          "Orçamento Plano A [Aprovado]",
          "Total: R$ 1.500,00",
          "Recebimento de Orçamento — Plano A",
          "Status Financeiro: Pago",
          "Recebimento de Orçamento — Plano A",
          0,
          "pix",
        ],
      ),
    ).rejects.toThrow();

    await asRole("postgres");
    const budgetStillOpen = await db.query<{ title: string }>(
      `SELECT title FROM public.clinical_records WHERE id = $1`,
      [budgetId],
    );
    const paymentsAfterFail = await db.query(
      `SELECT id FROM public.clinical_records WHERE patient_id = $1 AND record_type = 'pagamento'`,
      [patientId],
    );
    const txAfterFail = await db.query(
      `SELECT id FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(budgetStillOpen.rows[0].title).toBe("Orçamento Plano A [Aberto]");
    expect(paymentsAfterFail.rows).toHaveLength(0);
    expect(txAfterFail.rows).toHaveLength(0);

    // 2. Retry válido aprova orçamento e cria 1 pagamento no prontuário + 1 no Caixa
    await asRole("authenticated", ADMIN_ID);
    await db.query(
      `SELECT public.clinical_approve_budget_with_payment($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        budgetId,
        patientId,
        "Orçamento Plano A [Aprovado]",
        "Total: R$ 1.500,00",
        "Recebimento de Orçamento — Plano A",
        "Status Financeiro: Pago",
        "Recebimento de Orçamento — Plano A",
        150000,
        "pix",
      ],
    );

    await asRole("postgres");
    const budgetApproved = await db.query<{ title: string }>(
      `SELECT title FROM public.clinical_records WHERE id = $1`,
      [budgetId],
    );
    const paymentsAfterOk = await db.query(
      `SELECT id FROM public.clinical_records WHERE patient_id = $1 AND record_type = 'pagamento'`,
      [patientId],
    );
    const txAfterOk = await db.query<{ amount_cents: number }>(
      `SELECT amount_cents FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(budgetApproved.rows[0].title).toBe("Orçamento Plano A [Aprovado]");
    expect(paymentsAfterOk.rows).toHaveLength(1);
    expect(txAfterOk.rows).toHaveLength(1);
    expect(txAfterOk.rows[0].amount_cents).toBe(150000);
  });

  it("is idempotent on clinical_record_patient_payment retry after connection drop (same idempotency_key)", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name, funnel_stage) VALUES ('Paciente Retry', 'orcamento') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;

    await asRole("authenticated", ADMIN_ID);

    // 1º envio: grava no banco normalmente (mas suponha que a resposta caiu antes de chegar ao cliente)
    const first = await db.query<{
      result: { clinical_record_id: string; transaction_id: string; idempotent: boolean };
    }>(
      `SELECT public.clinical_record_patient_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result`,
      [
        patientId,
        "Pagamento (PIX) — R$ 280,00",
        "Conteúdo",
        "Limpeza",
        28000,
        "pix",
        "paid",
        "Consulta / Procedimento",
        "tratamento",
        "idem-pay-001",
      ],
    );
    expect(first.rows[0].result.idempotent).toBe(false);

    // 2º envio (retry do cliente com a mesma chave): devolve os mesmos IDs sem duplicar
    const retry = await db.query<{
      result: { clinical_record_id: string; transaction_id: string; idempotent: boolean };
    }>(
      `SELECT public.clinical_record_patient_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result`,
      [
        patientId,
        "Pagamento (PIX) — R$ 280,00",
        "Conteúdo",
        "Limpeza",
        28000,
        "pix",
        "paid",
        "Consulta / Procedimento",
        "tratamento",
        "idem-pay-001",
      ],
    );
    expect(retry.rows[0].result.idempotent).toBe(true);
    expect(retry.rows[0].result.clinical_record_id).toBe(first.rows[0].result.clinical_record_id);
    expect(retry.rows[0].result.transaction_id).toBe(first.rows[0].result.transaction_id);

    // 3º envio com outra chave (novo pagamento legítimo): cria uma segunda linha normalmente
    const secondPayment = await db.query<{
      result: { clinical_record_id: string; transaction_id: string; idempotent: boolean };
    }>(
      `SELECT public.clinical_record_patient_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result`,
      [
        patientId,
        "Pagamento (PIX) — R$ 280,00",
        "Conteúdo",
        "Limpeza",
        28000,
        "pix",
        "paid",
        "Consulta / Procedimento",
        "tratamento",
        "idem-pay-002",
      ],
    );
    expect(secondPayment.rows[0].result.idempotent).toBe(false);
    expect(secondPayment.rows[0].result.transaction_id).not.toBe(
      first.rows[0].result.transaction_id,
    );

    await asRole("postgres");
    const recs = await db.query(`SELECT id FROM public.clinical_records WHERE patient_id = $1`, [
      patientId,
    ]);
    const txs = await db.query(
      `SELECT id FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(recs.rows).toHaveLength(2);
    expect(txs.rows).toHaveLength(2);
  });

  it("is idempotent on repeated clinical_approve_budget_with_payment calls for the same budget", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name, funnel_stage) VALUES ('Paciente Orçamento Retry', 'orcamento') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;
    const budgetRes = await db.query<{ id: string }>(
      `INSERT INTO public.clinical_records (patient_id, record_type, title, content)
       VALUES ($1, 'orcamento', 'Orçamento Plano B [Aberto]', 'Total: R$ 900,00')
       RETURNING id`,
      [patientId],
    );
    const budgetId = budgetRes.rows[0].id;

    await asRole("authenticated", ADMIN_ID);
    const first = await db.query<{
      result: { clinical_record_id: string; transaction_id: string; idempotent: boolean };
    }>(
      `SELECT public.clinical_approve_budget_with_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) AS result`,
      [
        budgetId,
        patientId,
        "Orçamento Plano B [Aprovado]",
        "Total: R$ 900,00",
        "Recebimento de Orçamento — Plano B",
        "Status Financeiro: Pago",
        "Recebimento de Orçamento — Plano B",
        90000,
        "pix",
      ],
    );
    expect(first.rows[0].result.idempotent).toBe(false);

    const retry = await db.query<{
      result: { clinical_record_id: string; transaction_id: string; idempotent: boolean };
    }>(
      `SELECT public.clinical_approve_budget_with_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) AS result`,
      [
        budgetId,
        patientId,
        "Orçamento Plano B [Aprovado]",
        "Total: R$ 900,00",
        "Recebimento de Orçamento — Plano B",
        "Status Financeiro: Pago",
        "Recebimento de Orçamento — Plano B",
        90000,
        "pix",
      ],
    );
    expect(retry.rows[0].result.idempotent).toBe(true);
    expect(retry.rows[0].result.clinical_record_id).toBe(first.rows[0].result.clinical_record_id);
    expect(retry.rows[0].result.transaction_id).toBe(first.rows[0].result.transaction_id);

    await asRole("postgres");
    const payments = await db.query(
      `SELECT id FROM public.clinical_records WHERE patient_id = $1 AND record_type = 'pagamento'`,
      [patientId],
    );
    const txs = await db.query(
      `SELECT id FROM public.financial_transactions WHERE patient_id = $1`,
      [patientId],
    );
    expect(payments.rows).toHaveLength(1);
    expect(txs.rows).toHaveLength(1);
  });

  it("enforces unique idempotency_key on direct financial_transactions inserts (SQLSTATE 23505)", async () => {
    await asRole("authenticated", ADMIN_ID);
    await db.query(
      `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status, occurred_on, paid_on, idempotency_key)
       VALUES ('income', 'Consulta Avulsa', 20000, 'pix', 'paid', '2026-12-09', '2026-12-09', 'idem-tx-001')`,
    );

    await expect(
      db.query(
        `INSERT INTO public.financial_transactions (transaction_type, description, amount_cents, payment_method, status, occurred_on, paid_on, idempotency_key)
         VALUES ('income', 'Consulta Avulsa', 20000, 'pix', 'paid', '2026-12-09', '2026-12-09', 'idem-tx-001')`,
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("automatically cancels linked financial_transaction when clinical_record is archived", async () => {
    const patRes = await db.query<{ id: string }>(
      `INSERT INTO public.patients (name) VALUES ('Paciente Arquivo') RETURNING id`,
    );
    const patientId = patRes.rows[0].id;

    await asRole("authenticated", ADMIN_ID);
    const res = await db.query<{ result: { clinical_record_id: string; transaction_id: string } }>(
      `SELECT public.clinical_record_patient_payment($1, 'Pag', 'Cont', 'Desc', 30000, 'cash', 'paid', 'Consulta / Procedimento', 'tratamento') AS result`,
      [patientId],
    );

    await asRole("postgres");
    await db.query(`UPDATE public.clinical_records SET archived_at = now() WHERE id = $1`, [
      res.rows[0].result.clinical_record_id,
    ]);

    const tx = await db.query<{ status: string }>(
      `SELECT status FROM public.financial_transactions WHERE id = $1`,
      [res.rows[0].result.transaction_id],
    );
    expect(tx.rows[0].status).toBe("cancelled");
  });

  it("preserves fixed calendar_uid and increments calendar_revision on appointment reschedule", async () => {
    const apptRes = await db.query<{ id: string; calendar_uid: string; calendar_revision: number }>(
      `INSERT INTO public.appointments (patient_name, appointment_date, appointment_time, status)
       VALUES ('Paciente Remarcação', '2026-12-10', '14:30:00', 'pending')
       RETURNING id, calendar_uid::text, calendar_revision`,
    );
    const apptId = apptRes.rows[0].id;
    const tokenHash = createHash("sha256").update("token-remarcacao-123").digest("hex");
    await db.query(
      `INSERT INTO public.appointment_link_tokens (appointment_id, token_hash) VALUES ($1, $2)`,
      [apptId, tokenHash],
    );

    const preview1 = await db.query<{ result: any }>(
      `SELECT public.clinical_preview_appointment($1) AS result`,
      [tokenHash],
    );
    expect(preview1.rows[0].result.code).toBe("ok");
    expect(preview1.rows[0].result.appointment.calendar_uid).toBe(apptRes.rows[0].calendar_uid);
    expect(preview1.rows[0].result.appointment.calendar_revision).toBe(0);
    expect(preview1.rows[0].result.appointment).not.toHaveProperty("id");

    // Remarcação de data e horário
    await db.query(
      `UPDATE public.appointments
       SET appointment_date = '2026-12-20', appointment_time = '16:00:00', status = 'confirmed'
       WHERE id = $1`,
      [apptId],
    );

    const preview2 = await db.query<{ result: any }>(
      `SELECT public.clinical_preview_appointment($1) AS result`,
      [tokenHash],
    );
    expect(preview2.rows[0].result.appointment.calendar_uid).toBe(apptRes.rows[0].calendar_uid);
    expect(preview2.rows[0].result.appointment.calendar_revision).toBe(1);
    expect(preview2.rows[0].result.appointment.appointment_date).toBe("2026-12-20");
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
