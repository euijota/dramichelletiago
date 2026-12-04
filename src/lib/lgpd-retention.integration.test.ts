// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;

async function appt(
  date: string,
  opts: {
    status?: string;
    patientId?: string | null;
    createdAt?: string;
    reason?: string | null;
  } = {},
) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO appointments(id, patient_id, appointment_date, status, patient_name, patient_phone,
       patient_email, notes, legacy_patient_id, cancellation_reason, created_at)
     VALUES ($1, $2, $3, $4, 'Maria Souza', '96999990000', 'maria@example.com', 'dor no dente', 77, $5, $6)`,
    [
      id,
      opts.patientId ?? null,
      date,
      opts.status ?? "cancelled",
      opts.reason ?? "Viagem com a família",
      opts.createdAt ?? `${date}T12:00:00Z`,
    ],
  );
  return id;
}
const row = async (id: string) =>
  (
    await db.query<Record<string, string | number | null>>(
      `SELECT patient_name, patient_phone, patient_email, notes, legacy_patient_id, cancellation_reason
       FROM appointments WHERE id = $1`,
      [id],
    )
  ).rows[0];
const run = async () =>
  (await db.query<{ n: number }>("SELECT public.lgpd_anonymize_expired_appointments() AS n"))
    .rows[0].n;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled');
    CREATE TABLE appointments(id uuid PRIMARY KEY, patient_id uuid, appointment_date date,
      status appointment_status NOT NULL, patient_name text NOT NULL, patient_phone text NOT NULL,
      patient_email text, notes text, legacy_patient_id integer, cancellation_reason text,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE clinical_notification_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      appointment_id uuid, patient_name text NOT NULL, patient_phone text, frozen_payload jsonb);
    CREATE TABLE crm_followups(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), patient_id uuid,
      phone_digits text, contacted_at timestamptz NOT NULL DEFAULT now());
  `);
  await db.exec(await readFile("supabase/migrations/20261204225609_lgpd_retention.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/20261204234049_lgpd_retention_v2.sql", "utf8"));
});

describe("prazo de guarda dos agendamentos (LGPD)", () => {
  it("anonimiza só o vencido, criado há mais de 5 anos, sem prontuário e não realizado", async () => {
    const vencido = await appt("2019-01-10");
    await db.query(
      `INSERT INTO clinical_notification_events(appointment_id, patient_name, patient_phone, frozen_payload)
       VALUES ($1, 'Maria Souza', '96999990000', '{"to":"x"}')`,
      [vencido],
    );
    const recente = await appt("2025-01-10");
    const realizado = await appt("2019-01-10", { status: "completed" });
    const comProntuario = await appt("2019-01-10", { patientId: randomUUID() });
    // Erro de digitação: data de 1965, mas cadastrado agora (o caso real encontrado).
    const digitadoErrado = await appt("1965-10-21", {
      status: "confirmed",
      createdAt: new Date().toISOString(),
    });

    expect(await run()).toBe(1);
    expect(await row(vencido)).toEqual({
      patient_name: "Anonimizado (LGPD)",
      patient_phone: "",
      patient_email: null,
      notes: null,
      legacy_patient_id: null,
      cancellation_reason: null,
    });
    const { rows: ev } = await db.query<Record<string, unknown>>(
      "SELECT patient_name, patient_phone, frozen_payload FROM clinical_notification_events WHERE appointment_id = $1",
      [vencido],
    );
    expect(ev[0]).toEqual({
      patient_name: "Anonimizado (LGPD)",
      patient_phone: null,
      frozen_payload: null,
    });
    for (const id of [recente, realizado, comProntuario, digitadoErrado]) {
      expect((await row(id)).patient_name).toBe("Maria Souza");
    }
  });

  it("mantém 'Faltou' para os índices e limpa o telefone do follow-up antigo", async () => {
    const faltou = await appt("2019-03-01", { reason: "Faltou" });
    await db.query(
      "INSERT INTO crm_followups(phone_digits, contacted_at) VALUES ('999990000', '2019-03-05T12:00:00Z'), ('988887777', now())",
    );
    expect(await run()).toBe(1);
    expect((await row(faltou)).cancellation_reason).toBe("Faltou");
    const { rows } = await db.query<{ phone_digits: string }>(
      "SELECT phone_digits FROM crm_followups ORDER BY contacted_at",
    );
    expect(rows.map((r) => r.phone_digits)).toEqual(["anonimizado", "988887777"]);
  });

  it("rodar de novo não conta o que já foi anonimizado", async () => {
    expect(await run()).toBe(0);
  });
});
