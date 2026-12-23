import type { BrowserContext } from "@playwright/test";
import { getTodayBelemIso } from "../../src/lib/finance";

export async function mockClinic(
  context: BrowserContext,
  options: { empty?: boolean; failFinance?: boolean } = {},
) {
  const today = getTodayBelemIso();
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "clinica@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    factors: [],
    created_at: "2026-01-01T00:00:00Z",
  };
  const claims = Buffer.from(
    JSON.stringify({
      sub: user.id,
      aud: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
      aal: "aal1",
      role: "authenticated",
    }),
  ).toString("base64url");
  const session = {
    access_token: `eyJhbGciOiJIUzI1NiJ9.${claims}.local-test-only`,
    refresh_token: "local-test-only",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    user,
  };
  await context.addInitScript(
    (value) => localStorage.setItem("sb-127-auth-token", JSON.stringify(value)),
    session,
  );
  const patient = {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Paciente de Demonstração",
    record_number: 42,
    phone: "11900000000",
    phone2: null,
    email: null,
    cpf: null,
    birth_date: "1990-01-01",
    insurance: "Particular",
    medical_warning: "Alergia: penicilina",
    notes: null,
    return_alert_date: yesterday,
    return_alert_notes: "Revisão preventiva",
    gender: null,
    address: null,
    city: null,
    state: null,
    neighborhood: null,
    insurance_number: null,
    created_at: `${today}T08:00:00Z`,
  };
  const appointment = {
    id: "a1",
    patient_id: patient.id,
    patient_name: patient.name,
    service_name: "Avaliação",
    appointment_date: today,
    appointment_time: "10:00:00",
    status: "confirmed",
    patient_phone: patient.phone,
    patient_email: null,
    patient_birth_date: patient.birth_date,
    guardian_name: null,
    notes: null,
    reminder_sent_at: null,
    cancellation_reason: null,
    created_at: `${today}T08:00:00Z`,
    updated_at: `${today}T08:00:00Z`,
    confirmed_at: null,
  };
  const budget = {
    id: "b1",
    patient_id: patient.id,
    title: "Plano de restaurações",
    content: "Valor Total: R$ 1.680,00\nStatus: Em Aberto",
    record_type: "orcamento",
    record_date: `${yesterday}T15:00:00.123+00:00`,
    patients: { name: patient.name },
  };
  const tx = {
    id: "t1",
    patient_id: patient.id,
    transaction_type: "income",
    status: "paid",
    amount_cents: 20000,
    occurred_on: today,
    paid_on: today,
    description: "Consulta",
    patients: { name: patient.name },
  };
  const tables: Record<string, Record<string, unknown>[]> = {
    user_roles: [{ user_id: user.id, role: "admin" }],
    patients: options.empty ? [] : [patient],
    appointments: options.empty
      ? []
      : [
          appointment,
          {
            ...appointment,
            id: "a2",
            patient_name: "Paciente Atendido",
            appointment_time: "08:30:00",
            status: "completed",
          },
          { ...appointment, id: "a3", patient_name: "Paciente Cancelado", status: "cancelled" },
        ],
    odontograms: [{ id: "00000000-0000-4000-8000-000000000003", patient_id: patient.id }],
    clinical_records: options.empty ? [] : [budget],
    financial_transactions: options.empty
      ? []
      : [
          tx,
          {
            ...tx,
            id: "t2",
            status: "pending",
            occurred_on: yesterday,
            paid_on: null,
            amount_cents: 15000,
            description: "Parcela do tratamento",
          },
        ],
  };
  await context.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-expose-headers": "content-range",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: user, headers });
    const table = url.pathname.split("/").at(-1)!;
    if (options.failFinance && table === "financial_transactions")
      return route.fulfill({ status: 503, json: { message: "Falha simulada" }, headers });
    let rows = tables[table] ?? [];
    for (const [field, filter] of url.searchParams.entries()) {
      const dot = filter.indexOf(".");
      const op = filter.slice(0, dot);
      const value = filter.slice(dot + 1);
      if (["eq", "neq", "gte", "lte"].includes(op))
        rows = rows.filter((row) => {
          const actual = String(row[field] ?? "");
          return op === "eq"
            ? actual === value
            : op === "neq"
              ? actual !== value
              : op === "gte"
                ? actual >= value
                : actual <= value;
        });
    }
    const count = rows.length;
    rows = rows.slice(
      Number(url.searchParams.get("offset") ?? 0),
      Number(url.searchParams.get("offset") ?? 0) + Number(url.searchParams.get("limit") ?? 1000),
    );
    const single = request.headers().accept?.includes("application/vnd.pgrst.object+json");
    return route.fulfill({
      status: 200,
      json: single ? (rows[0] ?? null) : rows,
      headers: { ...headers, "content-range": `0-${Math.max(0, count - 1)}/${count}` },
    });
  });
  return { patient, today };
}
