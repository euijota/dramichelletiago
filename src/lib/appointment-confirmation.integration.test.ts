// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const token = "a".repeat(64);
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE TABLE public.appointments (
      id uuid PRIMARY KEY,
      patient_name text,
      appointment_date date,
      appointment_time time,
      status text,
      calendar_uid uuid,
      calendar_revision integer,
      service_name text,
      duration_minutes integer,
      patient_email text,
      patient_phone text,
      notes text
    );
    CREATE TABLE public.appointment_link_tokens (
      appointment_id uuid,
      token_hash text,
      allowed_actions text[],
      expires_at timestamptz,
      revoked_at timestamptz
    );
    INSERT INTO public.appointments VALUES (
      '00000000-0000-4000-8000-000000000001', 'Paciente Fictício',
      '2099-12-16', '17:00:00', 'confirmed',
      '00000000-0000-4000-8000-000000000002', 2,
      'Atendimento reservado (Plano: Odontoprev)', 90, 'hidden@example.test', 'hidden', 'hidden'
    );
    INSERT INTO public.appointment_link_tokens VALUES
      ('00000000-0000-4000-8000-000000000001', repeat('a', 64), ARRAY['confirm','cancel'], NOW() + interval '1 day', NULL),
      ('00000000-0000-4000-8000-000000000001', repeat('b', 64), ARRAY['confirm','cancel'], NOW() + interval '1 day', NOW()),
      ('00000000-0000-4000-8000-000000000001', repeat('c', 64), ARRAY['confirm','cancel'], NOW() - interval '1 day', NULL);
  `);
  await db.exec(
    await readFile(
      new URL(
        "../../supabase/migrations/20261214030000_confirmation_card_preview.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
}, 15000);

afterAll(async () => {
  await db?.close();
});

async function preview(tokenHash: string) {
  await db.exec("SET ROLE service_role");
  try {
    const { rows } = await db.query<{ result: Record<string, unknown> }>(
      "SELECT public.clinical_preview_appointment($1) AS result",
      [tokenHash],
    );
    return rows[0].result;
  } finally {
    await db.exec("RESET ROLE");
  }
}

describe("Prévia assinada de confirmação", () => {
  it("entrega somente os detalhes necessários e mantém a ação de cancelar na confirmação", async () => {
    expect(await preview(token)).toEqual({
      code: "ok",
      appointment: {
        patient_name: "Paciente Fictício",
        appointment_date: "2099-12-16",
        appointment_time: "17:00:00",
        status: "confirmed",
        allowed_actions: ["confirm", "cancel"],
        calendar_uid: "00000000-0000-4000-8000-000000000002",
        calendar_revision: 2,
        appointment_plan: "Odontoprev",
        duration_minutes: 90,
      },
    });
  });

  it.each([
    ["Plano: Odontoprev", "Odontoprev"],
    ["Consulta Odontológica (Particular)", "Particular"],
    ["Particular", "Particular"],
    ["Consulta Odontológica (Convênio)", "Convênio não informado"],
    ["Convenio", "Convênio não informado"],
    ["Atendimento reservado (Plano: Outro Convênio)", "Outro Convênio"],
    ["Procedimento clínico livre (contém texto sensível)", null],
    ["Procedimento (Plano: )", null],
  ])("só extrai indicação explícita de plano de %s", async (service, plan) => {
    await db.query("UPDATE public.appointments SET service_name = $1 WHERE true", [service]);
    expect(await preview(token)).toMatchObject({ appointment: { appointment_plan: plan } });
  });

  it("não divulga detalhes a tokens revogados, expirados, desconhecidos ou malformados", async () => {
    for (const bad of ["b".repeat(64), "c".repeat(64), "d".repeat(64), "invalid"]) {
      expect(await preview(bad)).toEqual({ code: "invalid_link" });
    }
  });

  it("não permite chamada direta para anon ou authenticated", async () => {
    const result = await db.query(
      `SELECT
        has_function_privilege('anon', 'public.clinical_preview_appointment(text)', 'EXECUTE') AS anon,
        has_function_privilege('authenticated', 'public.clinical_preview_appointment(text)', 'EXECUTE') AS authenticated,
        has_function_privilege('service_role', 'public.clinical_preview_appointment(text)', 'EXECUTE') AS service_role`,
    );
    expect(result.rows[0]).toEqual({ anon: false, authenticated: false, service_role: true });
  });
});
