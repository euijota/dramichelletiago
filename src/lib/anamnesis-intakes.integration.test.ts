// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();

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
async function intake(name = "Maria Souza") {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO anamnesis_intakes(patient_name, patient_phone, source, content, answers, warnings_count)
     VALUES ($1, '96999990000', 'formulario_publico_avulso', 'Alergia: dipirona', '{"drugAllergy":"Sim"}', 1)
     RETURNING id`,
    [name],
  );
  return rows[0].id;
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
    CREATE TABLE patients(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
      phone text, email text, origin text, archived_at timestamptz);
    CREATE TABLE appointments(id uuid PRIMARY KEY);
    CREATE TABLE clinical_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      patient_id uuid REFERENCES patients(id), record_type text NOT NULL,
      record_date timestamptz NOT NULL, title text, content text NOT NULL, metadata jsonb);
  `);
  await db.exec(await readFile("supabase/migrations/20261210174159_anamnesis_intakes.sql", "utf8"));
});

describe("fila de entrada da anamnese", () => {
  it("vincular a paciente existente grava a anamnese no prontuário dele", async () => {
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO patients(name, phone) VALUES ('Maria Souza', '96999990000') RETURNING id",
    );
    const existing = rows[0].id;
    const id = await intake();
    const [{ anamnesis_intake_link: linked }] = await as<{ anamnesis_intake_link: string }>(
      ADMIN,
      "SELECT anamnesis_intake_link($1, $2)",
      [id, existing],
    );
    expect(linked).toBe(existing);
    const rec = await db.query<{ content: string; verified: string; ok: boolean }>(
      "SELECT content, metadata->>'is_verified' AS verified, (metadata->'answers'->>'drugAllergy') = 'Sim' AS ok FROM clinical_records WHERE patient_id = $1",
      [existing],
    );
    expect(rec.rows[0]).toEqual({ content: "Alergia: dipirona", verified: "true", ok: true });
    // data do registro = momento do envio (não meia-noite UTC, que cairia no dia anterior)
    const sameMoment = await db.query<{ ok: boolean }>(
      "SELECT r.record_date = i.created_at AS ok FROM clinical_records r JOIN anamnesis_intakes i ON i.clinical_record_id = r.id WHERE i.id = $1",
      [id],
    );
    expect(sameMoment.rows[0].ok).toBe(true);
    const { rows: st } = await db.query<{ status: string }>(
      "SELECT status FROM anamnesis_intakes WHERE id = $1",
      [id],
    );
    expect(st[0].status).toBe("linked");
    // não dá para vincular de novo
    await expect(as(ADMIN, "SELECT anamnesis_intake_link($1, $2)", [id, existing])).rejects.toThrow(
      /já tratado/,
    );
  });

  it("sem paciente escolhido, cria um cadastro novo com os dados do envio", async () => {
    const id = await intake("João Novo");
    const [{ anamnesis_intake_link: created }] = await as<{ anamnesis_intake_link: string }>(
      ADMIN,
      "SELECT anamnesis_intake_link($1)",
      [id],
    );
    const { rows } = await db.query<{ name: string; origin: string }>(
      "SELECT name, origin FROM patients WHERE id = $1",
      [created],
    );
    expect(rows[0]).toEqual({ name: "João Novo", origin: "Anamnese Web" });
  });

  it("descartar apaga os dados pessoais e as respostas", async () => {
    const id = await intake();
    await as(ADMIN, "SELECT anamnesis_intake_discard($1)", [id]);
    const { rows } = await db.query<Record<string, unknown>>(
      "SELECT status, patient_name, patient_phone, content, answers FROM anamnesis_intakes WHERE id = $1",
      [id],
    );
    expect(rows[0]).toEqual({
      status: "discarded",
      patient_name: null,
      patient_phone: null,
      content: null,
      answers: null,
    });
  });

  it("quem não é admin não lê a fila nem age sobre ela, e ninguém escreve direto", async () => {
    const id = await intake();
    const other = randomUUID();
    expect(await as(other, "SELECT * FROM anamnesis_intakes")).toEqual([]);
    await expect(as(other, "SELECT anamnesis_intake_discard($1)", [id])).rejects.toThrow(
      /Acesso negado/,
    );
    await expect(
      as(ADMIN, "INSERT INTO anamnesis_intakes(source) VALUES ('formulario_publico_avulso')"),
    ).rejects.toThrow(/permission denied/);
    await expect(as(ADMIN, "DELETE FROM anamnesis_intakes")).rejects.toThrow(/permission denied/);
  });
});
