// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;

async function appt(date: string, status = "cancelled", patientId: string | null = null) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO appointments(id, patient_id, appointment_date, status, patient_name, patient_phone, patient_email, notes)
     VALUES ($1, $2, $3, $4, 'Maria Souza', '96999990000', 'maria@example.com', 'dor no dente')`,
    [id, patientId, date, status],
  );
  return id;
}
const row = async (id: string) =>
  (
    await db.query<Record<string, string | null>>(
      "SELECT patient_name, patient_phone, patient_email, notes FROM appointments WHERE id = $1",
      [id],
    )
  ).rows[0];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled');
    CREATE TABLE appointments(id uuid PRIMARY KEY, patient_id uuid, appointment_date date,
      status appointment_status NOT NULL, patient_name text NOT NULL, patient_phone text NOT NULL,
      patient_email text, notes text);
  `);
  await db.exec(await readFile("supabase/migrations/20261204225609_lgpd_retention.sql", "utf8"));
});

describe("prazo de guarda dos agendamentos (LGPD)", () => {
  it("anonimiza só agendamento vencido, sem prontuário e não realizado", async () => {
    const vencido = await appt("2019-01-10");
    const recente = await appt("2025-01-10");
    const realizado = await appt("2019-01-10", "completed");
    const comProntuario = await appt("2019-01-10", "cancelled", randomUUID());

    const { rows } = await db.query<{ n: number }>(
      "SELECT public.lgpd_anonymize_expired_appointments() AS n",
    );
    expect(rows[0].n).toBe(1);
    expect(await row(vencido)).toEqual({
      patient_name: "Anonimizado (LGPD)",
      patient_phone: "",
      patient_email: null,
      notes: null,
    });
    for (const id of [recente, realizado, comProntuario]) {
      expect((await row(id)).patient_name).toBe("Maria Souza");
    }
  });

  it("rodar de novo não conta o que já foi anonimizado", async () => {
    const { rows } = await db.query<{ n: number }>(
      "SELECT public.lgpd_anonymize_expired_appointments() AS n",
    );
    expect(rows[0].n).toBe(0);
  });
});
