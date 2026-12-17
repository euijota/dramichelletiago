import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/integrations/supabase/auth-middleware";

// Contas da equipe (perfil "staff"): só lançam e leem Rotinas e Boas Práticas.
// A Dra. gera o link de convite e manda pelo WhatsApp (o e-mail padrão do Supabase no plano
// gratuito não entrega para qualquer endereço). A pessoa cria a senha em /convite.
// O nome fica em app_metadata, que só o servidor grava: é ele que assina os registros.
// Desativar bloqueia o login e tira o perfil; os registros mantêm o nome.

export type StaffMember = {
  userId: string;
  name: string;
  email: string;
  lastSignIn: string | null;
};

const originSchema = z
  .string()
  .url()
  .transform((u) => new URL(u).origin);

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

async function assertStaff(userId: string) {
  const db = await admin();
  const { data, error } = await db.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const roles = (data ?? []).map((r) => r.role);
  if (!roles.includes("staff") || roles.includes("admin"))
    throw new Error("Esta conta não é da equipe.");
}

export const listStaff = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async (): Promise<StaffMember[]> => {
    const db = await admin();
    const { data, error } = await db.from("user_roles").select("user_id").eq("role", "staff");
    if (error) throw new Error(error.message);
    const members = await Promise.all(
      (data ?? []).map(async ({ user_id }) => {
        const { data: u } = await db.auth.admin.getUserById(user_id);
        return {
          userId: user_id,
          name: String(u.user?.app_metadata?.full_name ?? ""),
          email: u.user?.email ?? "",
          lastSignIn: u.user?.last_sign_in_at ?? null,
        };
      }),
    );
    return members.sort((a, b) => a.name.localeCompare(b.name));
  });

export const inviteStaff = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((input: { email: string; name: string; origin: string }) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email().max(200),
        name: z.string().trim().min(3).max(120),
        origin: originSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const link = await db.auth.admin.generateLink({
      type: "invite",
      email: data.email,
      options: { data: { full_name: data.name }, redirectTo: `${data.origin}/convite` },
    });
    if (link.error) {
      if (/already|registered|exists/i.test(link.error.message))
        throw new Error("Este e-mail já tem conta no sistema. Use outro e-mail.");
      throw new Error("Não foi possível gerar o convite. Tente de novo.");
    }
    const userId = link.data.user.id;
    const meta = await db.auth.admin.updateUserById(userId, {
      app_metadata: { full_name: data.name },
    });
    if (meta.error) throw new Error("Não foi possível gravar o nome. Tente de novo.");
    const { error } = await db.from("user_roles").insert({ user_id: userId, role: "staff" });
    if (error) throw new Error("Não foi possível gravar o perfil. Tente de novo.");
    return { link: link.data.properties.action_link };
  });

/** Novo link para quem ainda não criou a senha (o anterior expira). */
export const renewStaffLink = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((input: { userId: string; origin: string }) =>
    z.object({ userId: z.string().uuid(), origin: originSchema }).parse(input),
  )
  .handler(async ({ data }) => {
    await assertStaff(data.userId);
    const db = await admin();
    const { data: u, error } = await db.auth.admin.getUserById(data.userId);
    if (error || !u.user?.email) throw new Error("Conta não encontrada.");
    const link = await db.auth.admin.generateLink({
      type: "magiclink",
      email: u.user.email,
      options: { redirectTo: `${data.origin}/convite` },
    });
    if (link.error) throw new Error("Não foi possível gerar o link. Tente de novo.");
    return { link: link.data.properties.action_link };
  });

export const revokeStaff = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((input: { userId: string }) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await assertStaff(data.userId);
    const db = await admin();
    const ban = await db.auth.admin.updateUserById(data.userId, { ban_duration: "876000h" });
    if (ban.error) throw new Error("Não foi possível bloquear o acesso. Tente de novo.");
    const del = await db.from("user_roles").delete().eq("user_id", data.userId).eq("role", "staff");
    if (del.error) throw new Error(del.error.message);
    return { ok: true as const };
  });
