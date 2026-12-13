import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import crypto from "node:crypto";
import {
  extractClinicalWarnings,
  formatAnamnesisContent,
  missingAnamnesisAnswers,
  NO_SYSTEMIC_CONDITION,
  SYSTEMIC_CONDITIONS_OPTIONS,
  maskName,
  maskPhone,
  maskEmail,
  type AnamnesisAnswers,
} from "@/lib/anamnesis";
import type { Json } from "@/integrations/supabase/types";

function getAnamnesisSecret(): string {
  const secret = process.env.ANAMNESIS_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ANAMNESIS_TOKEN_SECRET não configurado no servidor.");
  }
  return secret;
}

interface ProtocolAttemptTracker {
  failedAttempts: number;
  lockedUntil: number;
}
const protocolAttempts = new Map<string, ProtocolAttemptTracker>();

function checkProtocolRateLimit(protocol: string): { allowed: boolean; remainingSeconds?: number } {
  const now = Date.now();
  const entry = protocolAttempts.get(protocol);
  if (!entry) return { allowed: true };
  if (entry.lockedUntil > now) {
    return { allowed: false, remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    protocolAttempts.delete(protocol);
    return { allowed: true };
  }
  return { allowed: true };
}

function recordProtocolFailedAttempt(protocol: string) {
  const now = Date.now();
  const entry = protocolAttempts.get(protocol) || { failedAttempts: 0, lockedUntil: 0 };
  entry.failedAttempts += 1;
  if (entry.failedAttempts >= 5) {
    entry.lockedUntil = now + 15 * 60 * 1000; // Bloqueio de 15 minutos
  }
  protocolAttempts.set(protocol, entry);
}

function resetProtocolAttempts(protocol: string) {
  protocolAttempts.delete(protocol);
}

/**
 * Gera um token criptografado HMAC-SHA256 para comprovar posse e autorização
 * sobre o preenchimento de anamnese de um paciente/agendamento específico.
 * Formato: v2.<appointmentId>.<protocol>.<expiresAt>.<nonce>.<sig>
 */
export function generateAnamnesisToken({
  appointmentId,
  protocol,
  expiryDays = 30,
}: {
  appointmentId: string;
  protocol?: string | null;
  expiryDays?: number;
}): string {
  const secret = getAnamnesisSecret();
  const expiresAt = Date.now() + expiryDays * 24 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(12).toString("base64url");
  const appt = z.uuid().parse(appointmentId);
  const proto = protocol || "none";

  const dataToSign = `anamnese:v2:${appt}:${proto}:${expiresAt}:${nonce}`;
  const sig = crypto.createHmac("sha256", secret).update(dataToSign).digest("base64url");

  const payload = `v2.${appt}.${proto}.${expiresAt}.${nonce}.${sig}`;
  return Buffer.from(payload).toString("base64url");
}

/**
 * Valida a assinatura HMAC e expiração do token de anamnese em tempo constante.
 * Retorna os dados comprovados ou null se o token for forjado/expirado.
 */
export function validateAnamnesisToken(token: string): {
  appointmentId: string;
  protocol: string | null;
} | null {
  try {
    if (typeof token !== "string" || !token || token.length > 512) return null;
    let decoded = "";
    try {
      decoded = Buffer.from(token, "base64url").toString("utf-8");
    } catch {
      return null;
    }

    if (!decoded.startsWith("v2.")) return null;

    const parts = decoded.split(".");
    if (parts.length !== 6) return null;

    const [, appt, proto, expStr, nonce, sig] = parts;
    if (!z.uuid().safeParse(appt).success || !proto || !expStr || !nonce || !sig) return null;

    const expiresAt = Number(expStr);
    if (isNaN(expiresAt) || Date.now() > expiresAt) return null;

    const secret = getAnamnesisSecret();
    const dataToSign = `anamnese:v2:${appt}:${proto}:${expStr}:${nonce}`;
    const expected = crypto.createHmac("sha256", secret).update(dataToSign).digest("base64url");

    const expectedBuf = Buffer.from(expected);
    const actualBuf = Buffer.from(sig);
    if (expectedBuf.length !== actualBuf.length) return null;
    if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;

    return {
      appointmentId: appt,
      protocol: proto === "none" ? null : proto,
    };
  } catch {
    return null;
  }
}

export const anamnesisSubmissionSchema = z.object({
  token: z.string().optional().nullable(),
  patientId: z.string().optional().nullable(),
  appointmentId: z.string().optional().nullable(),
  protocol: z.string().optional().nullable(),
  patientName: z.string().optional().nullable(),
  patientPhone: z.string().optional().nullable(),
  patientEmail: z.string().optional().nullable(),
  // Sem valores padrão: resposta que não veio é recusada, nunca presumida.
  answers: z
    .object({
      reasonForVisit: z.string().max(500),
      lastDentalTreatment: z.string().max(500),
      medicalTreatment: z.enum(["Sim", "Não"]),
      takingMedication: z.enum(["Sim", "Não"]),
      drugAllergy: z.enum(["Sim", "Não"]),
      localAnesthesiaReaction: z.enum(["Sim", "Não"]),
      foodAllergy: z.enum(["Sim", "Não"]),
      sensitivity: z.enum(["Sim", "Não"]),
      bruxism: z.enum(["Sim", "Não"]),
      habits: z.enum(["Sim", "Não"]),
      smoking: z.enum(["Sim", "Não"]),
      excessiveBleeding: z.enum(["Sim", "Não"]),
      facialOrTmjPain: z.enum(["Sim", "Não"]),
      faintingOrEpilepsy: z.enum(["Sim", "Não"]),
      normalBloodPressure: z.enum(["Sim", "Não"]),
      previousOrthodontics: z.enum(["Sim", "Não"]),
      smileComplaint: z.enum(["Sim", "Não"]),
      bleedingGums: z.enum(["Sim", "Não", "Às vezes"]),
      pregnant: z.enum(["Sim", "Não", "Não se aplica"]),
      medicalTreatmentDetails: z.string().max(500).optional().default(""),
      continuousMeds: z.string().max(500).optional().default(""),
      drugAllergyDetails: z.string().max(500).optional().default(""),
      foodAllergyDetails: z.string().max(500).optional().default(""),
      habitsDetails: z.string().max(500).optional().default(""),
      smokingDetails: z.string().max(500).optional().default(""),
      pregnantMonth: z.string().max(500).optional().default(""),
      smileComplaintDetails: z.string().max(500).optional().default(""),
      systemicConditions: z
        .array(z.enum([...SYSTEMIC_CONDITIONS_OPTIONS, NO_SYSTEMIC_CONDITION]))
        .min(1),
      notes: z.string().max(5000).optional().default(""),
    })
    .refine((answers) => missingAnamnesisAnswers(answers).length === 0, {
      message: "Responda todas as perguntas da ficha.",
    }),
});

export type AnamnesisSubmissionInput = z.infer<typeof anamnesisSubmissionSchema>;

/**
 * Server function segura para submissão do formulário de anamnese pré-atendimento.
 *
 * REGRAS CRÍTICAS DE AUTORIZAÇÃO:
 * 1. Para alterar prontuário ou alertas clínicos de um paciente existente,
 *    É OBRIGATÓRIO fornecer um `token` criptograficamente válido (HMAC-SHA256).
 * 2. Submissões sem token NUNCA alteram pacientes existentes nem buscam por semelhança de telefone/nome.
 *    Em vez disso, criam um registro avulso isolado com flag 'não verificado'.
 */
export const submitPatientAnamnesis = createServerFn({ method: "POST" })
  .validator((data: unknown) => anamnesisSubmissionSchema.parse(data))
  .handler(async ({ data }) => {
    const { enforceClinicalLinkLimit } = await import("@/lib/clinical-link-limit.server");
    await enforceClinicalLinkLimit("action");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const verified = data.token ? validateAnamnesisToken(data.token) : null;
    if (data.token && !verified) {
      throw new Error("Link de anamnese inválido ou expirado. Acesse pelo protocolo.");
    }

    // Fila de entrada: nada vai para o cadastro nem para o prontuário até a equipe
    // conferir a identidade e vincular (ou descartar) no painel.
    const answers: AnamnesisAnswers = data.answers;
    const warnings = extractClinicalWarnings(answers);
    const clip = (v: string | null | undefined, max: number) => v?.trim().slice(0, max) || null;
    const { error } = await supabaseAdmin.from("anamnesis_intakes").insert({
      patient_name: clip(data.patientName, 120),
      patient_phone: clip(data.patientPhone, 30),
      patient_email: clip(data.patientEmail, 160),
      protocol: verified?.protocol ?? null,
      appointment_id: verified?.appointmentId ?? null,
      source: verified ? "agendamento_autenticado" : "formulario_publico_avulso",
      content: formatAnamnesisContent(answers).slice(0, 20000),
      answers: answers as unknown as Json,
      warnings_count: warnings.length,
    });
    if (error) throw new Error("Não foi possível salvar a anamnese. Tente novamente.");

    return {
      success: true,
      isVerified: false,
      warningsCount: warnings.length,
      protocol: verified?.protocol ?? null,
    };
  });

/**
 * Consulta segura por Token Criptográfico (URL com ?token=...)
 */
export const getAnamnesisInfoByToken = createServerFn({ method: "GET" })
  .validator((token: string) => z.string().min(10).parse(token))
  .handler(async ({ data: token }) => {
    const { enforceClinicalLinkLimit } = await import("@/lib/clinical-link-limit.server");
    await enforceClinicalLinkLimit("read");
    const verified = validateAnamnesisToken(token);
    if (!verified) {
      return { found: false, error: "Token inválido ou expirado." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: appt, error } = await supabaseAdmin
      .from("appointments")
      .select(
        "id, patient_name, patient_phone, patient_email, service_name, appointment_date, appointment_time",
      )
      .eq("id", verified.appointmentId)
      .maybeSingle();
    if (error || !appt) return { found: false, error: "Agendamento indisponível." };
    return {
      found: true,
      isVerified: true,
      token,
      protocol: verified.protocol,
      appointment: {
        id: appt.id,
        patientId: null,
        patientName: appt.patient_name,
        patientPhone: appt.patient_phone,
        patientEmail: appt.patient_email,
        serviceName: appt.service_name,
        date: appt.appointment_date,
        time: appt.appointment_time,
      },
      alreadySubmitted: false,
    };
  });

const protocolLookupSchema = z.object({
  protocol: z
    .string()
    .regex(/^AG-[A-Z0-9]{4,10}$/i, "Protocolo inválido (formato esperado: AG-XXXX)"),
  phoneDigits4: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
});

/**
 * Consulta de anamnese por protocolo com proteção anti-vazamento de PII.
 * Sem confirmação dos 4 dígitos finais do telefone, retorna apenas dados mascarados.
 */
export const getAnamnesisInfoByProtocol = createServerFn({ method: "POST" })
  .validator((input) => protocolLookupSchema.parse(input))
  .handler(async ({ data }) => {
    const { enforceClinicalLinkLimit } = await import("@/lib/clinical-link-limit.server");
    await enforceClinicalLinkLimit("action");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cleanProto = data.protocol.trim().toUpperCase();

    const rateCheck = checkProtocolRateLimit(cleanProto);
    if (!rateCheck.allowed) {
      throw new Error(
        `Muitas tentativas incorretas para este protocolo. Por segurança, tente novamente em ${rateCheck.remainingSeconds || 60}s.`,
      );
    }

    // Busca exata pelo identificador [AG-XXXX] nas observações
    const targetTag = `[${cleanProto}]`;
    const { data: appt, error } = await supabaseAdmin
      .from("appointments")
      .select(
        "id, patient_name, patient_phone, patient_email, service_name, appointment_date, appointment_time, notes",
      )
      .ilike("notes", `${targetTag}%`)
      .maybeSingle();

    if (error || !appt) {
      return { found: false, protocol: cleanProto };
    }

    const cleanPhone = (appt.patient_phone || "").replace(/\D/g, "");
    const actualLast4 = cleanPhone.length >= 4 ? cleanPhone.slice(-4) : "";
    const ddd = cleanPhone.length >= 10 ? cleanPhone.slice(0, 2) : "";

    // Se o paciente enviou os 4 dígitos finais para desbloquear a sessão:
    if (data.phoneDigits4) {
      if (actualLast4 && data.phoneDigits4 === actualLast4) {
        resetProtocolAttempts(cleanProto);
        // Gera token autenticado para este agendamento
        const authToken = generateAnamnesisToken({
          appointmentId: appt.id,
          protocol: cleanProto,
        });

        return {
          found: true,
          isVerified: true,
          token: authToken,
          protocol: cleanProto,
          appointment: {
            id: appt.id,
            patientId: null,
            patientName: appt.patient_name,
            patientPhone: appt.patient_phone,
            patientEmail: appt.patient_email,
            serviceName: appt.service_name,
            date: appt.appointment_date,
            time: appt.appointment_time,
          },
          alreadySubmitted: false,
        };
      } else {
        // Tentativa de PIN incorreta
        recordProtocolFailedAttempt(cleanProto);
        return {
          found: true,
          isVerified: false,
          protocol: cleanProto,
          requiresPhoneVerification: true,
          phoneHint: ddd ? `DDD (${ddd})` : undefined,
          error: "Os dígitos informados não conferem com o telefone do agendamento.",
          appointment: {
            id: appt.id,
            patientId: null,
            patientName: maskName(appt.patient_name),
            patientPhone: maskPhone(appt.patient_phone),
            patientEmail: maskEmail(appt.patient_email),
            serviceName: appt.service_name,
            date: appt.appointment_date,
            time: appt.appointment_time,
          },
          alreadySubmitted: false,
        };
      }
    }

    // Se NÃO passou verificação de telefone: retorna estritamente DADOS MASCARADOS para proteger PII
    return {
      found: true,
      isVerified: false,
      protocol: cleanProto,
      requiresPhoneVerification: true,
      phoneHint: ddd ? `DDD (${ddd})` : undefined,
      appointment: {
        id: appt.id,
        patientId: null, // Oculto sem verificação
        patientName: maskName(appt.patient_name),
        patientPhone: maskPhone(appt.patient_phone),
        patientEmail: maskEmail(appt.patient_email),
        serviceName: appt.service_name,
        date: appt.appointment_date,
        time: appt.appointment_time,
      },
      alreadySubmitted: false,
    };
  });
