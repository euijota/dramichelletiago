// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();
const OTHER = randomUUID();

/** Executa como o usuário logado do painel (RLS ativo), não como dono do banco. */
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
    CREATE TABLE patients(id uuid PRIMARY KEY, name text, record_number integer);
    CREATE TABLE clinical_records(id uuid PRIMARY KEY, patient_id uuid REFERENCES patients(id) ON DELETE CASCADE, title text);
    CREATE TABLE odontograms(id uuid PRIMARY KEY, patient_id uuid REFERENCES patients(id) ON DELETE CASCADE);
    CREATE TABLE odontogram_procedures(id uuid PRIMARY KEY, odontogram_id uuid REFERENCES odontograms(id) ON DELETE CASCADE);
    DO $$ DECLARE t text; BEGIN
      FOREACH t IN ARRAY ARRAY['patients','clinical_records','odontograms','odontogram_procedures'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY clinical_staff_admin_only ON %I FOR ALL TO authenticated
          USING (has_role(auth.uid(), ''admin'')) WITH CHECK (has_role(auth.uid(), ''admin''))', t);
        EXECUTE format('GRANT ALL ON %I TO authenticated', t);
      END LOOP; END $$;
  `);
  await db.exec(await readFile("supabase/migrations/20261204210711_clinical_archive.sql", "utf8"));
});

let patient: string;
let record: string;
let procedure: string;
beforeEach(async () => {
  [patient, record, procedure] = [randomUUID(), randomUUID(), randomUUID()];
  const odontogram = randomUUID();
  await db.query("INSERT INTO patients VALUES ($1, 'Maria', 1)", [patient]);
  await db.query(
    "INSERT INTO clinical_records(id, patient_id, title) VALUES ($1, $2, 'Evolução')",
    [record, patient],
  );
  await db.query("INSERT INTO odontograms VALUES ($1, $2)", [odontogram, patient]);
  await db.query("INSERT INTO odontogram_procedures(id, odontogram_id) VALUES ($1, $2)", [
    procedure,
    odontogram,
  ]);
});

describe("arquivamento do prontuário", () => {
  it("o painel não consegue mais apagar paciente, evolução nem procedimento", async () => {
    for (const t of ["patients", "clinical_records", "odontograms", "odontogram_procedures"]) {
      await expect(as(ADMIN, `DELETE FROM ${t}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("evolução arquivada some do painel, mas continua guardada", async () => {
    await as(ADMIN, "SELECT clinical_archive('record', $1)", [record]);
    expect(await as(ADMIN, "SELECT id FROM clinical_records WHERE id = $1", [record])).toEqual([]);
    const { rows } = await db.query<{ archived_by: string }>(
      "SELECT archived_by FROM clinical_records WHERE id = $1",
      [record],
    );
    expect(rows[0].archived_by).toBe(ADMIN);
  });

  it("procedimento arquivado some do odontograma", async () => {
    await as(ADMIN, "SELECT clinical_archive('procedure', $1)", [procedure]);
    expect(
      await as(ADMIN, "SELECT id FROM odontogram_procedures WHERE id = $1", [procedure]),
    ).toEqual([]);
  });

  it("paciente arquivado some junto com as evoluções e pode ser restaurado", async () => {
    await as(ADMIN, "SELECT clinical_archive('patient', $1)", [patient]);
    expect(await as(ADMIN, "SELECT id FROM patients WHERE id = $1", [patient])).toEqual([]);
    expect(await as(ADMIN, "SELECT id FROM clinical_records WHERE id = $1", [record])).toEqual([]);
    const archived = await as<{ id: string }>(ADMIN, "SELECT id FROM clinical_archived_patients()");
    expect(archived.map((r) => r.id)).toContain(patient);

    await as(ADMIN, "SELECT clinical_restore_patient($1)", [patient]);
    expect(await as(ADMIN, "SELECT id FROM clinical_records WHERE id = $1", [record])).toHaveLength(
      1,
    );
  });

  it("quem não é admin não arquiva nem lista arquivados", async () => {
    await expect(as(OTHER, "SELECT clinical_archive('record', $1)", [record])).rejects.toThrow(
      /Acesso negado/,
    );
    await expect(as(OTHER, "SELECT * FROM clinical_archived_patients()")).rejects.toThrow(
      /Acesso negado/,
    );
  });

  it("arquivar duas vezes avisa em vez de passar calado", async () => {
    await as(ADMIN, "SELECT clinical_archive('record', $1)", [record]);
    await expect(as(ADMIN, "SELECT clinical_archive('record', $1)", [record])).rejects.toThrow(
      /já arquivado/,
    );
  });
});
