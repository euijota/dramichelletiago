import { supabase } from "@/integrations/supabase/client";

export type PracticeAccess = { isAdmin: boolean; isStaff: boolean };

/** Papéis da própria sessão (a política "Users can view own roles" libera a leitura). */
export async function loadPracticeAccess(): Promise<PracticeAccess> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { isAdmin: false, isStaff: false };
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", auth.user.id);
  const roles = new Set((data ?? []).map((r) => r.role));
  return { isAdmin: roles.has("admin"), isStaff: roles.has("staff") };
}

/** Para onde vai quem acabou de entrar: equipe direto para Rotinas e Boas Práticas. */
export async function homePath(): Promise<"/painel" | "/rotinas"> {
  const { isAdmin, isStaff } = await loadPracticeAccess();
  return isStaff && !isAdmin ? "/rotinas" : "/painel";
}
