// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

let db: PGlite;
const ADMIN = randomUUID();
const OTHER = randomUUID();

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
    CREATE TYPE app_role AS ENUM ('admin', 'patient');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE FUNCTION has_role(u uuid, r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = u AND role = r) $$;
    INSERT INTO user_roles VALUES ('${ADMIN}', 'admin'), ('${OTHER}', 'patient');
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA storage TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  `);
  await db.exec(
    await readFile("supabase/migrations/20261217120000_practice_documents.sql", "utf8"),
  );
});

const insertDraft = (key: string, version = 1) =>
  as<{ id: string }>(
    ADMIN,
    "INSERT INTO practice_documents(doc_key, title, version, content) VALUES ($1, 'PGRSS', $2, '## Classificação') RETURNING id",
    [key, version],
  );

describe("documentos de boas práticas no banco", () => {
  it("rascunho é editável; aprovado vira imutável e ganha prazo de 2 anos", async () => {
    const [{ id }] = await insertDraft("pgrss");
    await as(ADMIN, "UPDATE practice_documents SET content = 'texto revisto' WHERE id = $1", [id]);
    await as(
      ADMIN,
      "UPDATE practice_documents SET approved_by = 'Dra. Fulana', approved_on = '2026-12-10' WHERE id = $1",
      [id],
    );
    const [row] = await as<{
      review_due: string;
      created_by: string;
      approved_by_user: string;
      content: string;
    }>(
      ADMIN,
      "SELECT review_due::text, created_by::text, approved_by_user::text, content FROM practice_documents WHERE id = $1",
      [id],
    );
    expect(row).toEqual({
      review_due: "2028-12-10",
      created_by: ADMIN,
      approved_by_user: ADMIN,
      content: "texto revisto",
    });

    await expect(
      as(ADMIN, "UPDATE practice_documents SET content = 'x' WHERE id = $1", [id]),
    ).rejects.toThrow(/aprovada/);
    await expect(as(ADMIN, "DELETE FROM practice_documents WHERE id = $1", [id])).rejects.toThrow(
      /aprovada/,
    );
  });

  it("só um rascunho por documento, e o rascunho pode ser descartado", async () => {
    const [{ id }] = await insertDraft("agua");
    await expect(insertDraft("agua", 2)).rejects.toThrow();
    await as(ADMIN, "DELETE FROM practice_documents WHERE id = $1", [id]);
    await insertDraft("agua", 2);
  });

  it("recusa aprovação com data futura ou sem nome", async () => {
    const [{ id }] = await insertDraft("maos");
    await expect(
      as(
        ADMIN,
        "UPDATE practice_documents SET approved_by = 'Dra. Fulana', approved_on = current_date + 1 WHERE id = $1",
        [id],
      ),
    ).rejects.toThrow(/futura/);
    await expect(
      as(ADMIN, "UPDATE practice_documents SET approved_on = current_date WHERE id = $1", [id]),
    ).rejects.toThrow();
  });

  it("autor e versão não podem ser trocados pelo aparelho", async () => {
    const [{ id }] = await as<{ id: string }>(
      ADMIN,
      "INSERT INTO practice_documents(doc_key, title, version, created_by) VALUES ('psp', 'PSP', 1, $1) RETURNING id",
      [OTHER],
    );
    await as(ADMIN, "UPDATE practice_documents SET version = 9 WHERE id = $1", [id]);
    const [row] = await as<{ created_by: string; version: number }>(
      ADMIN,
      "SELECT created_by::text, version FROM practice_documents WHERE id = $1",
      [id],
    );
    expect(row).toEqual({ created_by: ADMIN, version: 1 });
  });

  it("quem não é administrador não lê nem grava documentos nem anexos", async () => {
    expect(await as(OTHER, "SELECT id FROM practice_documents")).toEqual([]);
    await expect(
      as(OTHER, "INSERT INTO practice_documents(doc_key, title, version) VALUES ('rh', 'RH', 1)"),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        OTHER,
        "INSERT INTO storage.objects(bucket_id, name) VALUES ('practice-documents', 'rh/x.pdf')",
      ),
    ).rejects.toThrow(/row-level security/);
    await as(
      ADMIN,
      "INSERT INTO storage.objects(bucket_id, name) VALUES ('practice-documents', 'rh/x.pdf')",
    );
    expect(await as(OTHER, "SELECT name FROM storage.objects")).toEqual([]);
    expect(await as(ADMIN, "SELECT name FROM storage.objects")).toEqual([{ name: "rh/x.pdf" }]);
    // Anexo é evidência: nem o administrador apaga.
    await as(ADMIN, "DELETE FROM storage.objects");
    expect(await as(ADMIN, "SELECT name FROM storage.objects")).toHaveLength(1);
  });
});
