import { supabase } from "@/integrations/supabase/client";

/** A sessão tem só a senha, mas a conta exige o código do app autenticador. */
export async function needsMfaCode(): Promise<boolean> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** Confere o código de 6 dígitos do app autenticador e eleva a sessão. */
export async function verifyMfaCode(code: string): Promise<void> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  const factor = data.totp[0];
  if (!factor) throw new Error("Nenhum app autenticador cadastrado nesta conta.");
  const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: code.trim(),
  });
  if (verifyError) throw new Error("Código incorreto ou expirado. Tente o código atual do app.");
}
