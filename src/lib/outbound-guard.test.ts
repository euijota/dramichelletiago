import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRIVACY_NOTICE_VERSION } from "./booking";
import { areExternalNotificationsBlocked } from "./outbound-guard";
import {
  dispatchAppointmentExternalNotifications,
  type AppointmentExternalNotificationInput,
} from "./notify-server";

vi.mock("@/lib/message-templates-server", () => ({
  getMessageTemplate: vi.fn().mockResolvedValue(null),
}));

const sampleInput: AppointmentExternalNotificationInput = {
  data: {
    appointmentDate: "2026-12-15",
    appointmentTime: "15:00:00",
    patientName: "Paciente Ficticio",
    patientBirthDate: "1990-06-15",
    guardianName: null,
    patientPhone: "(96) 98111-2222",
    patientEmail: "ficticio@example.test",
    serviceName: "Avaliacao Odontologica",
    notes: "Teste sem envio externo",
    protocol: "AG-1234ABCD",
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
  },
  dbSaved: true,
  appointmentId: "550e8400-e29b-41d4-a716-446655440000",
  durationMinutes: 60,
  confirmationLink: "https://dramichelletiago.com.br/confirmar/token-teste",
  cancellationLink: "https://dramichelletiago.com.br/cancelar/token-teste",
};

describe("Trava de envios externos no Preview (areExternalNotificationsBlocked)", () => {
  it("bloqueia quando VERCEL_ENV=preview (independente de maiúsculas ou espaços)", () => {
    expect(areExternalNotificationsBlocked({ VERCEL_ENV: "preview" })).toBe(true);
    expect(areExternalNotificationsBlocked({ VERCEL_ENV: " Preview " })).toBe(true);
  });

  it("bloqueia quando DISABLE_EXTERNAL_NOTIFICATIONS=true ou 1", () => {
    expect(areExternalNotificationsBlocked({ DISABLE_EXTERNAL_NOTIFICATIONS: "true" })).toBe(true);
    expect(areExternalNotificationsBlocked({ DISABLE_EXTERNAL_NOTIFICATIONS: "1" })).toBe(true);
  });

  it("mantém liberado em produção e quando não há trava configurada", () => {
    expect(areExternalNotificationsBlocked({ VERCEL_ENV: "production" })).toBe(false);
    expect(areExternalNotificationsBlocked({})).toBe(false);
    expect(
      areExternalNotificationsBlocked({
        VERCEL_ENV: "production",
        DISABLE_EXTERNAL_NOTIFICATIONS: "false",
      }),
    ).toBe(false);
  });
});

describe("Despacho externo do agendamento (Formspree, Resend, Webhook, Apps Script, wa.me)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("em Preview bloqueia Formspree hardcoded e todos os canais externos mesmo com chaves presentes", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("WHATSAPP_WEBHOOK_URL", "https://wa-hook.example.test/send");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/test-deploy/exec");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "secret-123");

    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});

    const result = await dispatchAppointmentExternalNotifications(sampleInput);

    expect(result).toEqual({ blocked: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("em Produção preserva o despacho completo com todas as integrações configuradas", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "re_live_key");
    vi.stubEnv("WHATSAPP_WEBHOOK_URL", "https://wa-hook.example.test/send");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/live-deploy/exec");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "secret-live-123");

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true })));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => {});

    const result = await dispatchAppointmentExternalNotifications(sampleInput);

    expect(result).toEqual({ blocked: false });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toEqual([
      "https://api.resend.com/emails",
      "https://wa-hook.example.test/send",
      "https://formspree.io/f/xbjnqpyz",
      "https://script.google.com/macros/s/live-deploy/exec",
      expect.stringMatching(/^https:\/\/wa\.me\/5596981112222\?text=/),
    ]);
  });

  it("em Produção sem integrações opcionais mantém Formspree e wa.me sem acionar Resend/Webhook/Apps Script", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("WHATSAPP_WEBHOOK_URL", "");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_URL", "");
    vi.stubEnv("GOOGLE_APPS_SCRIPT_SECRET", "");

    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await dispatchAppointmentExternalNotifications(sampleInput);

    expect(result).toEqual({ blocked: false });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toEqual([
      "https://formspree.io/f/xbjnqpyz",
      expect.stringMatching(/^https:\/\/wa\.me\/5596981112222\?text=/),
    ]);
  });
});
