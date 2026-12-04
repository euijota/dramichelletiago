// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();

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
const audit = async (where = "true") =>
  (
    await db.query<{
      actor: string | null;
      action: string;
      table_name: string;
      patient_id: string;
      detail: string | null;
    }>(
      `SELECT actor, action, table_name, patient_id, detail FROM clinical_audit_log WHERE ${where} ORDER BY id`,
    )
  ).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
    CREATE TABLE profiles(user_id uuid, full_name text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE app_role AS ENUM ('admin');
    CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE FUNCTION has_role(u uuid, r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = u AND role = r) $$;
    INSERT INTO user_roles VALUES ('${ADMIN}', 'admin');
    CREATE TABLE patients(id uuid PRIMARY KEY, name text, record_number integer);
    CREATE TABLE clinical_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), patient_id uuid REFERENCES patients(id), title text);
    CREATE TABLE odontograms(id uuid PRIMARY KEY, patient_id uuid REFERENCES patients(id));
    CREATE TABLE odontogram_procedures(id uuid PRIMARY KEY, odontogram_id uuid REFERENCES odontograms(id));
    CREATE TABLE appointments(id uuid PRIMARY KEY, patient_id uuid, appointment_date date, appointment_time time,
      status appointment_status NOT NULL DEFAULT 'pending', cancellation_reason text);
    CREATE UNIQUE INDEX slot ON appointments(appointment_date, appointment_time)
      WHERE status IN ('pending', 'confirmed');
    DO $$ DECLARE t text; BEGIN
      FOREACH t IN ARRAY ARRAY['patients','clinical_records','odontograms','odontogram_procedures','appointments'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY clinical_staff_admin_only ON %I FOR ALL TO authenticated
          USING (has_role(auth.uid(), ''admin'')) WITH CHECK (has_role(auth.uid(), ''admin''))', t);
        EXECUTE format('GRANT ALL ON %I TO authenticated', t);
      END LOOP; END $$;
  `);
  // A 2ª etapa depende das colunas de arquivamento da 1ª.
  await db.exec(await readFile("supabase/migrations/20261204210711_clinical_archive.sql", "utf8"));
  await db.exec(
    await readFile("supabase/migrations/20261204214417_lgpd_audit_appointments.sql", "utf8"),
  );
  await db.exec(
    await readFile("supabase/migrations/20261204220607_clinical_patient_audit.sql", "utf8"),
  );
  await db.query("INSERT INTO auth.users VALUES ($1, 'dra@example.com')", [ADMIN]);
});

describe("trilha de auditoria do prontuário", () => {
  it("registra quem criou, alterou e arquivou, sem copiar o conteúdo", async () => {
    const p = randomUUID();
    await as(ADMIN, "INSERT INTO patients VALUES ($1, 'Maria', 1)", [p]);
    const [rec] = await as<{ id: string }>(
      ADMIN,
      "INSERT INTO clinical_records(patient_id, title) VALUES ($1, 'Alergia a dipirona') RETURNING id",
      [p],
    );
    await as(ADMIN, "UPDATE clinical_records SET title = 'x' WHERE id = $1", [rec.id]);
    await as(ADMIN, "SELECT clinical_archive('record', $1)", [rec.id]);

    const log = await audit(`patient_id = '${p}'`);
    expect(log.map((l) => `${l.table_name}:${l.action}`)).toEqual([
      "patients:insert",
      "clinical_records:insert",
      "clinical_records:update",
      "clinical_records:archive",
    ]);
    expect(log.every((l) => l.actor === ADMIN)).toBe(true);
    expect(JSON.stringify(log)).not.toContain("dipirona");
  });

  it("procedimento do odontograma é ligado ao paciente", async () => {
    const [p, o, proc] = [randomUUID(), randomUUID(), randomUUID()];
    await db.query("INSERT INTO patients VALUES ($1, 'João', 2)", [p]);
    await db.query("INSERT INTO odontograms VALUES ($1, $2)", [o, p]);
    await as(ADMIN, "INSERT INTO odontogram_procedures VALUES ($1, $2)", [proc, o]);
    expect(
      (await audit(`table_name = 'odontogram_procedures' AND patient_id = '${p}'`))[0].action,
    ).toBe("insert");
  });

  it("abertura e exportação informadas pelo painel entram na trilha", async () => {
    const p = randomUUID();
    await db.query("INSERT INTO patients VALUES ($1, 'Ana', 3)", [p]);
    await as(ADMIN, "SELECT clinical_log_access('view', $1)", [p]);
    await as(ADMIN, "SELECT clinical_log_access('export', $1, 'receita')", [p]);
    const log = await audit(`patient_id = '${p}' AND action IN ('view','export')`);
    expect(log.map((l) => `${l.action}:${l.detail ?? ""}`)).toEqual(["view:", "export:receita"]);
    await expect(as(randomUUID(), "SELECT clinical_log_access('view', $1)", [p])).rejects.toThrow(
      /Acesso negado/,
    );
  });

  it("histórico do paciente mostra quem fez cada ação, mais recente primeiro", async () => {
    const p = randomUUID();
    await db.exec("SELECT set_config('test.uid', '', false)"); // rotina do sistema, sem usuário
    await db.query("INSERT INTO patients VALUES ($1, 'Bia', 4)", [p]);
    await as(ADMIN, "SELECT clinical_log_access('view', $1)", [p]);
    const rows = await as<{ action: string; actor_label: string }>(
      ADMIN,
      "SELECT action, actor_label FROM clinical_patient_audit($1)",
      [p],
    );
    expect(rows).toEqual([
      { action: "view", actor_label: "dra@example.com" },
      { action: "insert", actor_label: "Sistema (site/rotina automática)" },
    ]);
    await expect(as(randomUUID(), "SELECT * FROM clinical_patient_audit($1)", [p])).rejects.toThrow(
      /Acesso negado/,
    );
  });

  it("ninguém altera nem apaga a trilha", async () => {
    await expect(as(ADMIN, "DELETE FROM clinical_audit_log")).rejects.toThrow(/permission denied/);
    await expect(
      as(ADMIN, "INSERT INTO clinical_audit_log(action, table_name) VALUES ('view','x')"),
    ).rejects.toThrow(/permission denied/);
    await expect(db.query("DELETE FROM clinical_audit_log")).rejects.toThrow(
      /não pode ser alterada/,
    );
  });
});

describe("agendamento removido da agenda", () => {
  it("vira cancelado e arquivado, libera o horário e o painel não apaga", async () => {
    const a = randomUUID();
    await db.query(
      "INSERT INTO appointments(id, appointment_date, appointment_time) VALUES ($1, '2027-01-10', '09:00')",
      [a],
    );
    await expect(as(ADMIN, "DELETE FROM appointments WHERE id = $1", [a])).rejects.toThrow(
      /permission denied/,
    );

    await as(ADMIN, "SELECT clinical_archive('appointment', $1)", [a]);
    expect(await as(ADMIN, "SELECT id FROM appointments WHERE id = $1", [a])).toEqual([]);
    const { rows } = await db.query<{ status: string; cancellation_reason: string }>(
      "SELECT status, cancellation_reason FROM appointments WHERE id = $1",
      [a],
    );
    expect(rows[0]).toEqual({
      status: "cancelled",
      cancellation_reason: "Removido da agenda pelo consultório",
    });
    // horário liberado para um novo agendamento
    await db.query(
      "INSERT INTO appointments(id, appointment_date, appointment_time) VALUES ($1, '2027-01-10', '09:00')",
      [randomUUID()],
    );
  });
});
