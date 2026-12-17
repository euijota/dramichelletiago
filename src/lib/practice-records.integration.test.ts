// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();
const STAFF = randomUUID();
const PATIENT = randomUUID();

async function as<T>(uid: string, sql: string, params: unknown[] = [], name = "Fulana ASB") {
  await db.exec(
    `RESET ROLE; SELECT set_config('test.uid', '${uid}', false), set_config('test.name', '${name}', false); SET ROLE authenticated;`,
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
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
      AS $$ SELECT jsonb_build_object('email', 'x@example.test',
        'app_metadata', jsonb_build_object('full_name', current_setting('test.name', true)),
        'user_metadata', jsonb_build_object('full_name', current_setting('test.forged', true))) $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE TYPE app_role AS ENUM ('admin', 'patient');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE FUNCTION has_role(u uuid, r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = u AND role = r) $$;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA storage TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  `);
  for (const f of [
    "20261217154544_practice_documents.sql",
    "20261217171342_staff_role.sql",
    "20261217171422_practice_records.sql",
    "20261217180757_practice_records_no_import.sql",
    "20261217183702_practice_checklist.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${f}`, "utf8"));
  await db.exec(`INSERT INTO user_roles VALUES
    ('${ADMIN}', 'admin'), ('${STAFF}', 'staff'), ('${PATIENT}', 'patient');`);
});

const carga = (uid: string, lote: string, name = "Fulana ASB") =>
  as<{ id: string; created_by_name: string }>(
    uid,
    `INSERT INTO practice_records(kind, occurred_on, lote, data)
     VALUES ('carga', '2026-12-17', $1, '{"resultado":"Aprovado"}') RETURNING id, created_by_name`,
    [lote],
    name,
  );

describe("registros da RDC no banco", () => {
  it("equipe lança carga; o nome vem da sessão; lote é único mesmo com caixa diferente", async () => {
    const [row] = await carga(STAFF, "L-001");
    expect(row.created_by_name).toBe("Fulana ASB");
    await expect(carga(STAFF, " l-001 ")).rejects.toThrow();
  });

  it("nome alterado pela própria pessoa (user_metadata) não vale como autor", async () => {
    await db.exec("SELECT set_config('test.forged', 'Dra. Michelle', false)");
    const [row] = await carga(STAFF, "L-FORJA", "");
    expect(row.created_by_name).toBe("x@example.test");
  });

  it("registro não se edita nem se apaga; só admin anula, uma vez, com motivo", async () => {
    const [{ id }] = await carga(STAFF, "L-002");
    await expect(
      as(ADMIN, "UPDATE practice_records SET data = '{}' WHERE id = $1", [id]),
    ).rejects.toThrow(/não pode ser editado/);
    // Sem política de DELETE, nem o admin alcança a linha; o trigger é a segunda trava.
    await as(ADMIN, "DELETE FROM practice_records WHERE id = $1", [id]);
    expect(await as(ADMIN, "SELECT id FROM practice_records WHERE id = $1", [id])).toHaveLength(1);
    await expect(db.query("DELETE FROM practice_records WHERE id = $1", [id])).rejects.toThrow(
      /não pode ser apagado/,
    );
    // Equipe não anula: a política esconde a linha do UPDATE.
    await as(STAFF, "UPDATE practice_records SET annul_reason = 'lançado errado' WHERE id = $1", [
      id,
    ]);
    await expect(
      as(ADMIN, "UPDATE practice_records SET annul_reason = '' WHERE id = $1", [id]),
    ).rejects.toThrow(/motivo/);
    await as(
      ADMIN,
      "UPDATE practice_records SET annul_reason = 'lote digitado errado' WHERE id = $1",
      [id],
      "Dra. Fulana",
    );
    const [r] = await as<{ annulled_by_name: string; annulled_at: string | null }>(
      ADMIN,
      "SELECT annulled_by_name, annulled_at FROM practice_records WHERE id = $1",
      [id],
    );
    expect(r.annulled_by_name).toBe("Dra. Fulana");
    expect(r.annulled_at).not.toBeNull();
    await expect(
      as(ADMIN, "UPDATE practice_records SET annul_reason = 'de novo' WHERE id = $1", [id]),
    ).rejects.toThrow(/já anulado/);
    // Lote de carga anulada continua reservado.
    await expect(carga(ADMIN, "L-002")).rejects.toThrow();
  });

  it("anulação e autor enviados no lançamento são ignorados", async () => {
    await as(
      ADMIN,
      "INSERT INTO practice_records(kind, occurred_on, lote, annulled_at, annul_reason, created_by_name) VALUES ('carga', '2026-12-17', 'L-X', now(), 'xxx', 'Outra pessoa')",
    );
    const [x] = await as<{ annulled_at: string | null; created_by_name: string }>(
      ADMIN,
      "SELECT annulled_at, created_by_name FROM practice_records WHERE lote = 'L-X'",
    );
    expect(x).toEqual({ annulled_at: null, created_by_name: "Fulana ASB" });
  });

  it("paciente não vê nem lança nada", async () => {
    expect(await as(PATIENT, "SELECT id FROM practice_records")).toEqual([]);
    await expect(carga(PATIENT, "L-P")).rejects.toThrow(/row-level security/);
    expect(await as(PATIENT, "SELECT id FROM practice_deadlines")).toEqual([]);
  });

  it("equipe lê documentos aprovados, menos RH, e não lê rascunhos", async () => {
    await as(
      ADMIN,
      `INSERT INTO practice_documents(doc_key, title, version, approved_by, approved_on, file_path) VALUES
        ('pgrss', 'PGRSS', 1, 'Dra. Fulana', '2026-12-01', 'pgrss/a.pdf'),
        ('rh', 'RH', 1, 'Dra. Fulana', '2026-12-01', 'rh/b.pdf')`,
    );
    await as(
      ADMIN,
      "INSERT INTO practice_documents(doc_key, title, version) VALUES ('psp', 'PSP', 1)",
    );
    await as(
      ADMIN,
      `INSERT INTO storage.objects(bucket_id, name) VALUES
        ('practice-documents', 'pgrss/a.pdf'), ('practice-documents', 'rh/b.pdf')`,
    );
    const docs = await as<{ doc_key: string }>(
      STAFF,
      "SELECT doc_key FROM practice_documents ORDER BY doc_key",
    );
    expect(docs.map((d) => d.doc_key)).toEqual(["pgrss"]);
    await as(
      STAFF,
      "INSERT INTO storage.objects(bucket_id, name) VALUES ('practice-documents', 'registros/log.txt')",
    );
    await expect(
      as(
        STAFF,
        "INSERT INTO storage.objects(bucket_id, name) VALUES ('practice-documents', 'rh/c.pdf')",
      ),
    ).rejects.toThrow(/row-level security/);
    const files = await as<{ name: string }>(
      STAFF,
      "SELECT name FROM storage.objects ORDER BY name",
    );
    expect(files.map((f) => f.name)).toEqual(["pgrss/a.pdf", "registros/log.txt"]);
  });

  it("equipe lê validades e perfil, mas não altera", async () => {
    await as(
      ADMIN,
      "INSERT INTO practice_deadlines(name, due_on) VALUES ('Licença sanitária', '2027-03-01')",
    );
    await as(ADMIN, `INSERT INTO practice_settings(profile) VALUES ('{"vacuo":"sim"}')`);
    expect(await as(STAFF, "SELECT name FROM practice_deadlines")).toHaveLength(1);
    await expect(as(STAFF, "INSERT INTO practice_deadlines(name) VALUES ('X')")).rejects.toThrow(
      /row-level security/,
    );
    await as(STAFF, `UPDATE practice_settings SET profile = '{}'`);
    const [s] = await as<{ profile: { vacuo: string } }>(
      STAFF,
      "SELECT profile FROM practice_settings",
    );
    expect(s.profile.vacuo).toBe("sim");
  });

  it("só a Dra. marca o checklist; a equipe lê; quem marcou vem da sessão", async () => {
    await as(
      ADMIN,
      "INSERT INTO practice_checklist(item_id, status, updated_by_name) VALUES (1, 'ok', 'Outra')",
      [],
      "Dra. Fulana",
    );
    const [row] = await as<{ updated_by_name: string }>(
      STAFF,
      "SELECT updated_by_name FROM practice_checklist WHERE item_id = 1",
    );
    expect(row.updated_by_name).toBe("Dra. Fulana");
    await expect(
      as(STAFF, "INSERT INTO practice_checklist(item_id, status) VALUES (2, 'ok')"),
    ).rejects.toThrow(/row-level security/);
    await as(STAFF, "UPDATE practice_checklist SET status = 'bad' WHERE item_id = 1");
    await as(STAFF, "DELETE FROM practice_checklist WHERE item_id = 1");
    const [still] = await as<{ status: string }>(
      ADMIN,
      "SELECT status FROM practice_checklist WHERE item_id = 1",
    );
    expect(still.status).toBe("ok");
    await expect(
      as(ADMIN, "INSERT INTO practice_checklist(item_id, status) VALUES (3, 'talvez')"),
    ).rejects.toThrow();
    expect(await as(PATIENT, "SELECT item_id FROM practice_checklist")).toEqual([]);
  });
});
