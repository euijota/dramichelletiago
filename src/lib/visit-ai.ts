import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/integrations/supabase/auth-middleware";

/** O que a IA devolve. Sem preços: eles vêm sempre da tabela do consultório. */
export const visitReadingSchema = z.object({
  items: z.array(
    z.object({
      tooth: z.number().int(),
      surfaces: z.array(z.enum(["O", "M", "D", "V", "L"])),
      procedure_id: z.string().nullable(),
      description: z.string(),
      status: z.enum(["planned", "in_progress", "completed", "preexisting"]),
    }),
  ),
  health_alerts: z.array(z.string()),
  return_in: z
    .object({ amount: z.number().int(), unit: z.enum(["day", "week", "month", "year"]) })
    .nullable(),
  return_date: z.string().nullable(),
  discount: z.object({ value: z.number(), type: z.enum(["percent", "brl"]) }).nullable(),
  installments: z.number().int().nullable(),
  paid_today: z
    .object({
      amount_brl: z.number(),
      method: z.enum(["pix", "cash", "debit", "credit", "transfer"]).nullable(),
    })
    .nullable(),
  doubts: z.array(z.string()),
});

export type VisitReading = z.infer<typeof visitReadingSchema>;

const requestSchema = z.object({
  text: z.string().trim().min(1).max(6000),
  catalog: z
    .array(z.object({ id: z.string().max(100), name: z.string().max(200) }))
    .min(1)
    .max(400),
});

export type VisitReadingRequest = z.infer<typeof requestSchema>;

/** A leitura por IA só existe com a chave E com a autorização da Dra. ligadas no servidor. */
export const getVisitAiStatus = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { isVisitAiEnabled } = await import("@/lib/visit-ai.server");
    return { enabled: isVisitAiEnabled() };
  });

/** Devolve `null` quando a IA está desligada ou falha: a tela segue com as regras locais. */
export const readVisitWithAi = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(requestSchema)
  .handler(async ({ data }): Promise<VisitReading | null> => {
    const { readVisit } = await import("@/lib/visit-ai.server");
    return readVisit(data);
  });
