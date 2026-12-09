export interface OutboundGuardEnv {
  VERCEL_ENV?: string;
  DISABLE_EXTERNAL_NOTIFICATIONS?: string;
}

/**
 * Bloqueia disparos externos (Formspree, Resend, WhatsApp, Apps Script, Sentry)
 * quando rodando em deploy Preview da Vercel ou com desativação explícita.
 */
export function areExternalNotificationsBlocked(
  env: OutboundGuardEnv = typeof process !== "undefined" ? process.env : {},
): boolean {
  if (env.VERCEL_ENV?.trim().toLowerCase() === "preview") {
    return true;
  }

  const disabledFlag = env.DISABLE_EXTERNAL_NOTIFICATIONS?.trim().toLowerCase();
  return disabledFlag === "true" || disabledFlag === "1";
}
