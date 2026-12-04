// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const migration = "supabase/migrations/20261204000015_cleaning_return_alert.sql";

async function patient(alert: string | null = null, notes: string | null = null) {
  const id = randomUUID();
  await db.query(
    "INSERT INTO patients(id, return_alert_date, return_alert_notes) VALUES ($1,$2,$3)",
    [id, alert, notes],
  );
  return id;
}
async function record(patientId: string, title: string, date: string, type = "evolucao") {
  await db.query(
    "INSERT INTO clinical_records(patient_id, record_type, record_date, title) VALUES ($1,$2,$3,$4)",
    [patientId, type, date, title],
  );
}
async function alertOf(id: string) {
  const { rows } = await db.query<{ d: string | null; n: string | null }>(
    "SELECT return_alert_date::text AS d, return_alert_notes AS n FROM patients WHERE id=$1",
    [id],
  );
  return rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;
    CREATE TABLE patients(id uuid PRIMARY KEY, return_alert_date date, return_alert_notes text);
    CREATE TABLE clinical_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid REFERENCES patients(id), record_type text NOT NULL,
      record_date timestamptz NOT NULL DEFAULT now(), title text NOT NULL);`);
});

describe("alerta de retorno após limpeza", () => {
  it("a carga inicial usa a última limpeza de cada paciente", async () => {
    const a = await patient();
    await record(a, "Profilaxia + ATF + OHB", "2026-01-10T13:00:00Z");
    await record(a, "PROFILAXIA+TARTARECTOMIA", "2026-03-05T13:00:00Z");
    const manual = await patient("2027-12-01", "Retorno ortodontia");
    await record(manual, "Profilaxia", "2026-03-05T13:00:00Z");
    await db.exec(await readFile(migration, "utf8"));

    expect(await alertOf(a)).toEqual({
      d: "2026-09-05",
      n: "Retorno de 6 meses — limpeza em 05/03/2026",
    });
    expect(await alertOf(manual)).toEqual({ d: "2027-12-01", n: "Retorno ortodontia" });
  });

  it("nova evolução de limpeza cria o alerta de 6 meses", async () => {
    const id = await patient();
    await record(id, "Profilaxia · Boca Toda / Geral", "2026-12-03T14:00:00Z");
    expect(await alertOf(id)).toEqual({
      d: "2027-06-03",
      n: "Retorno de 6 meses — limpeza em 03/12/2026",
    });
  });

  it("adianta um alerta antigo, mas preserva a nota manual", async () => {
    const id = await patient("2026-01-01", "Ligar para a mãe");
    await record(id, "Limpeza", "2026-12-03T14:00:00Z");
    expect(await alertOf(id)).toEqual({ d: "2027-06-03", n: "Ligar para a mãe" });
  });

  it("usa o dia de Macapá, não o UTC", async () => {
    const id = await patient();
    await record(id, "Profilaxia", "2026-12-04T01:30:00Z"); // 03/12 22:30 em Macapá
    expect((await alertOf(id)).d).toBe("2027-06-03");
  });

  it("ignora outros procedimentos e registros que não são evolução", async () => {
    const id = await patient();
    await record(id, "Clareamento caseiro", "2026-12-03T14:00:00Z");
    await record(id, "Profilaxia", "2026-12-03T14:00:00Z", "pagamento");
    expect(await alertOf(id)).toEqual({ d: null, n: null });
  });
});
