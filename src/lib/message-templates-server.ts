import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireAdmin } from "@/integrations/supabase/auth-middleware";
import type { MessageTemplate, TemplateType } from "@/lib/message-templates";

import {
  AGENDA_CONFIRMATION_TEMPLATE_ID,
  AGENDA_CONFIRMATION_TEMPLATE_NAME,
} from "@/lib/agenda-confirmation-message";

const templateTypeSchema = z.enum([
  "booking_confirmation",
  "booking_confirmed",
  "booking_cancelled",
  "reminder_24h",
  "reminder_1h",
  "post_appointment",
  "custom",
]);

const messageTemplateSchema = z.object({
  type: templateTypeSchema,
  name: z.string().trim().min(1).max(100),
  channel: z.enum(["whatsapp", "email", "both"]),
  subject: z.string().max(200).optional(),
  body: z.string().trim().min(1).max(5000),
  is_active: z.boolean().default(true),
  quick_whatsapp_key: z.enum(["manual", "pos_falta"]).default("manual"),
});

export const listMessageTemplates = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { data, error } = await supabaseAdmin
      .from("message_templates")
      .select("*")
      .order("type")
      .order("is_default", { ascending: false })
      .order("name")
      .order("id");

    if (error) throw new Error(error.message);
    return data as MessageTemplate[];
  });

/**
 * Modelo ativo de um tipo. Função comum do servidor (cron e agendamento), de propósito
 * NÃO é createServerFn: não deve existir como endpoint público.
 */
export async function getMessageTemplate(type: TemplateType): Promise<MessageTemplate | null> {
  const { data, error } = await supabaseAdmin
    .from("message_templates")
    .select("*")
    .eq("type", templateTypeSchema.parse(type))
    .eq("is_active", true)
    .is("quick_whatsapp_key", null)
    .order("is_default", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[message-templates] falha ao carregar modelo:", error.message);
    throw new Error("Não foi possível carregar o modelo de mensagem.");
  }
  return data as MessageTemplate | null;
}

export const createMessageTemplate = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(messageTemplateSchema)
  .handler(async ({ data }) => {
    const { data: inserted, error } = await supabaseAdmin
      .from("message_templates")
      .insert({ ...data, is_default: false })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return inserted as MessageTemplate;
  });

// Edita somente o modelo dos botões manuais da agenda. O cron não lê este registro.
export const saveAgendaConfirmationTemplate = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(z.object({ body: z.string().trim().min(1).max(5000) }))
  .handler(async ({ data }) => {
    const { data: saved, error } = await supabaseAdmin
      .from("message_templates")
      .upsert({
        id: AGENDA_CONFIRMATION_TEMPLATE_ID,
        type: "reminder_24h",
        name: AGENDA_CONFIRMATION_TEMPLATE_NAME,
        channel: "whatsapp",
        body: data.body,
        is_active: true,
        is_default: false,
        quick_whatsapp_key: "manual",
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return saved as MessageTemplate;
  });

export const updateMessageTemplate = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(
    z.object({
      id: z.string().uuid(),
      name: z.string().trim().min(1).max(100).optional(),
      channel: z.enum(["whatsapp", "email", "both"]).optional(),
      subject: z.string().max(200).optional(),
      body: z.string().trim().min(1).max(5000).optional(),
      is_active: z.boolean().optional(),
      is_default: z.boolean().optional(),
      quick_whatsapp_key: z.literal("pos_falta").optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { id, is_default, is_active, ...updates } = data;
    if (is_default === true) {
      const { data: selected, error } = await supabaseAdmin
        .from("message_templates")
        .select("quick_whatsapp_key")
        .eq("id", id)
        .single();
      if (error) throw new Error(error.message);
      if (selected.quick_whatsapp_key || updates.quick_whatsapp_key) {
        throw new Error("Este modelo é apenas para uso manual.");
      }
    }

    // If setting as default, unset other defaults for this type
    if (is_default) {
      const { data: current } = await supabaseAdmin
        .from("message_templates")
        .select("type")
        .eq("id", id)
        .single();

      if (current) {
        await supabaseAdmin
          .from("message_templates")
          .update({ is_default: false })
          .eq("type", current.type)
          .neq("id", id)
          .is("quick_whatsapp_key", null);
      }
    }

    // If deactivating a default, activate another
    if (is_active === false) {
      const { data: current } = await supabaseAdmin
        .from("message_templates")
        .select("type, is_default")
        .eq("id", id)
        .single();

      if (current?.is_default) {
        await supabaseAdmin
          .from("message_templates")
          .update({ is_default: true })
          .eq("type", current.type)
          .neq("id", id)
          .eq("is_active", true)
          .is("quick_whatsapp_key", null)
          .limit(1);
      }
    }

    const { data: updated, error } = await supabaseAdmin
      .from("message_templates")
      .update({
        ...updates,
        ...(is_default !== undefined && { is_default }),
        ...(is_active !== undefined && { is_active }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error(error.message);
    return updated as MessageTemplate;
  });

export const deleteMessageTemplate = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { data: current } = await supabaseAdmin
      .from("message_templates")
      .select("type, is_default")
      .eq("id", data.id)
      .single();

    const { error } = await supabaseAdmin.from("message_templates").delete().eq("id", data.id);

    if (error) throw new Error(error.message);

    // If deleted was default, promote another
    if (current?.is_default) {
      await supabaseAdmin
        .from("message_templates")
        .update({ is_default: true })
        .eq("type", current.type)
        .eq("is_active", true)
        .is("quick_whatsapp_key", null)
        .order("created_at")
        .limit(1);
    }

    return { success: true };
  });

export const initializeDefaultTemplates = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { DEFAULT_TEMPLATES } = await import("@/lib/message-templates");
    const nowIso = new Date().toISOString();

    for (const tmpl of DEFAULT_TEMPLATES) {
      const { data: existing } = await supabaseAdmin
        .from("message_templates")
        .select("id")
        .eq("type", tmpl.type)
        .eq("is_default", true)
        .maybeSingle();

      if (existing) {
        await supabaseAdmin
          .from("message_templates")
          .update({
            name: tmpl.name,
            channel: tmpl.channel,
            subject: tmpl.subject ?? null,
            body: tmpl.body,
            is_active: tmpl.is_active,
            is_default: true,
            updated_at: nowIso,
          })
          .eq("id", existing.id);
      } else {
        await supabaseAdmin.from("message_templates").insert({
          ...tmpl,
          is_default: true,
        });
      }
    }

    return { success: true, count: DEFAULT_TEMPLATES.length };
  });
