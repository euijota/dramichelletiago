import { createServerFn } from "@tanstack/react-start";
import { CLINIC } from "@/lib/clinic";
import { holidayFor } from "@/lib/holidays";
import { renderTemplate, firstNameOf } from "@/lib/message-templates";
import { getMessageTemplate } from "@/lib/message-templates-server";
import { formatServiceNameForMessage } from "@/lib/reminders";
import { bookingSchema, type BookingPayload } from "@/lib/booking";
import {
  buildGoogleCalendarRequest,
  parseGoogleCalendarResponse,
} from "@/lib/google-calendar-request";
import { areExternalNotificationsBlocked } from "@/lib/outbound-guard";

// Sem aviso no topo do módulo: ele também roda no bundle do navegador. O handler já avisa
// "Google Calendar is not configured, skipping sync" no servidor.

// Rate limiting: simple in-memory store by IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX = 5; // 5 requests per minute per IP

function checkRateLimit(ip: string): { allowed: boolean; retryAfterMs?: number } {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, retryAfterMs: entry.resetAt - now };
  }

  entry.count++;
  return { allowed: true };
}

/** Salva o agendamento e envia notificação para a Dra. Michelle. */
export const saveAppointmentAndNotify = createServerFn({ method: "POST" })
  .validator((data: unknown) => {
    const parsed = bookingSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(parsed.error.issues.map((e) => e.message).join(", "));
    }
    return parsed.data;
  })
  .handler(async (ctx) => {
    const data = ctx.data;
    const { enforceClinicalLinkLimit } = await import("@/lib/clinical-link-limit.server");
    await enforceClinicalLinkLimit("action");

    // Rate limiting by IP
    const request = await import("@tanstack/react-start/server").then((m) => m.getRequest());
    const ip =
      request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request?.headers?.get("x-real-ip") ||
      "unknown";

    const rl = checkRateLimit(ip);
    if (!rl.allowed) {
      throw new Error(
        `Muitas tentativas. Tente novamente em ${Math.ceil((rl.retryAfterMs || 60000) / 1000)}s.`,
      );
    }

    const record = {
      appointment_date: data.appointmentDate,
      appointment_time: data.appointmentTime,
      patient_name: data.patientName,
      patient_birth_date: data.patientBirthDate,
      guardian_name: data.guardianName,
      patient_phone: data.patientPhone,
      patient_email: data.patientEmail || null,
      service_name: data.serviceName,
      notes: data.notes,
      status: "pending" as const,
      privacy_notice_version: data.privacyNoticeVersion,
      privacy_notice_ack_at: new Date().toISOString(),
    };

    // 1. Save via supabaseAdmin (service role)
    let dbSaved = false;
    let appointmentId = "";
    let calendarUid = "";
    const patientId: string | null = null;
    const cancellationToken = "";
    const confirmationToken = "";
    let anamnesisToken = "";
    let durationMinutes = 60;

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

      if (holidayFor(data.appointmentDate)) {
        throw new Error(
          "Não há horário disponível nesta data (feriado ou recesso). Por favor, escolha outro dia.",
        );
      }

      const { data: activeRecess } = await supabaseAdmin
        .from("clinic_recesses")
        .select("id")
        .lte("start_date", data.appointmentDate)
        .gte("end_date", data.appointmentDate)
        .limit(1);

      if (activeRecess && activeRecess.length > 0) {
        throw new Error(
          "Não há horário disponível nesta data (feriado ou recesso). Por favor, escolha outro dia.",
        );
      }

      // Look up service duration
      const { data: service } = await supabaseAdmin
        .from("services")
        .select("duration_minutes")
        .eq("name", data.serviceName)
        .eq("is_active", true)
        .maybeSingle();

      if (service?.duration_minutes) {
        durationMinutes = service.duration_minutes;
        (record as any).duration_minutes = durationMinutes;
      }

      const { data: inserted, error } = await supabaseAdmin
        .from("appointments")
        .insert(record)
        .select("id, calendar_uid")
        .single();

      if (!error && inserted) {
        dbSaved = true;
        appointmentId = inserted.id;
        calendarUid = inserted.calendar_uid || "";

        // O link público identifica a consulta. A recepção vincula o prontuário.
        const { generateAnamnesisToken } = await import("@/lib/anamnesis-server");
        anamnesisToken = generateAnamnesisToken({
          appointmentId,
          protocol: data.protocol,
        });

        console.log("[saveAppointmentAndNotify] Appointment saved, ID:", appointmentId);
      } else if (error.code === "23505") {
        // Unique violation (unique_active_appointment_slot)
        throw new Error("Este horário acabou de ser reservado. Por favor, escolha outro.");
      } else {
        console.warn("[saveAppointmentAndNotify] Admin insert error:", error?.message);
        throw new Error(`Erro ao salvar: ${error?.message}`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes("horário")) throw e;
      console.error("[saveAppointmentAndNotify] Admin client error:", e);
      throw new Error("Serviço indisponível. Tente novamente ou agende via WhatsApp.");
    }

    // Links do próprio paciente (vão só para a mensagem dele, nunca para terceiros).
    const cancellationLink = cancellationToken
      ? `https://dramichelletiago.com.br/cancelar/${cancellationToken}`
      : "";
    const confirmationLink = confirmationToken
      ? `https://dramichelletiago.com.br/confirmar/${confirmationToken}`
      : "";

    await dispatchAppointmentExternalNotifications({
      data,
      dbSaved,
      appointmentId,
      durationMinutes,
      confirmationLink,
      cancellationLink,
    });

    return {
      success: true,
      dbSaved,
      protocol: data.protocol,
      patientId,
      appointmentId,
      calendarUid,
      confirmationToken,
      cancellationToken,
      anamnesisToken,
    };
  });

export interface AppointmentExternalNotificationInput {
  data: BookingPayload;
  dbSaved: boolean;
  appointmentId: string;
  durationMinutes: number;
  confirmationLink: string;
  cancellationLink: string;
}

/** Dispara avisos externos do agendamento; no Preview retorna sem acionar terceiros. */
export async function dispatchAppointmentExternalNotifications(
  input: AppointmentExternalNotificationInput,
): Promise<{ blocked: boolean }> {
  if (areExternalNotificationsBlocked()) {
    console.info(
      "[saveAppointmentAndNotify] Envios externos bloqueados no ambiente Preview para",
      input.data.protocol,
    );
    return { blocked: true };
  }

  const { data, dbSaved, appointmentId, durationMinutes, confirmationLink, cancellationLink } =
    input;
  const appsScriptSecret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  const appsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;

  // 3. Aviso de novo agendamento (Formspree + Resend/Webhook opcionais).
  // LGPD: só protocolo, data/hora e o link do painel. Nome, contato, serviço,
  // observações e links de confirmar/cancelar ficam apenas no sistema.
  const [yyyy, mm, dd] = data.appointmentDate.split("-");
  const dateFormattedBr = `${dd}/${mm}/${yyyy}`;
  const timeShort = data.appointmentTime.slice(0, 5);
  const emailSubject = `🦷 Novo agendamento online — ${dateFormattedBr} às ${timeShort}`;
  const messageText =
    `📌 NOVO AGENDAMENTO ONLINE RECEBIDO\n\n` +
    `Protocolo: ${data.protocol}\n` +
    `Data: ${dateFormattedBr} às ${timeShort}\n\n` +
    `Veja os dados do paciente no painel: https://dramichelletiago.com.br/painel`;

  if (process.env.RESEND_API_KEY) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Agenda Dra. Michelle <onboarding@resend.dev>",
          to: [CLINIC.email],
          subject: emailSubject,
          text: messageText,
        }),
      });
    } catch (e) {
      console.warn("[saveAppointmentAndNotify] Resend email warning:", e);
    }
  }

  if (process.env.WHATSAPP_WEBHOOK_URL) {
    try {
      await fetch(process.env.WHATSAPP_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: CLINIC.whatsapp,
          text: messageText,
          protocol: data.protocol,
        }),
      });
    } catch (e) {
      console.warn("[saveAppointmentAndNotify] WhatsApp webhook warning:", e);
    }
  }

  try {
    await fetch("https://formspree.io/f/xbjnqpyz", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        subject: emailSubject,
        message: messageText,
        protocol: data.protocol,
      }),
    });
    console.log("[saveAppointmentAndNotify] Email notification dispatched for", data.protocol);
  } catch (e) {
    console.warn("[saveAppointmentAndNotify] Email warning:", e);
  }

  // 4. Google Calendar via Apps Script (optional background sync if configured)
  if (appsScriptSecret && appsScriptUrl && appsScriptUrl.startsWith("http")) {
    try {
      const [hh, mm] = data.appointmentTime.split(":").map(Number);
      const pad = (n: number) => String(n).padStart(2, "0");
      const startStr = `${data.appointmentDate}T${pad(hh)}:${pad(mm)}:00`;
      const endMinutes = hh * 60 + mm + durationMinutes;
      const endHh = Math.floor(endMinutes / 60) % 24;
      const endMm = endMinutes % 60;
      const endStr = `${data.appointmentDate}T${pad(endHh)}:${pad(endMm)}:00`;

      // LGPD: igual ao feed da agenda — primeiro nome e serviço. Telefone e
      // observações (podem ter dado de saúde) ficam só no painel.
      const { shortName } = await import("@/lib/calendar-feed");
      const desc = `Protocolo: ${data.protocol}\nDetalhes no painel: https://dramichelletiago.com.br/painel`;

      const calendarRequest = buildGoogleCalendarRequest(appsScriptUrl, appsScriptSecret, {
        title: `🦷 ${shortName(data.patientName)} — ${data.serviceName}`,
        description: desc,
        start: startStr,
        end: endStr,
        protocol: data.protocol,
      });

      const res = await fetch(calendarRequest.url, calendarRequest.init);
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`Google Calendar request failed: ${res.status}`);
      }
      const calendarResult = parseGoogleCalendarResponse(text);
      console.log("[saveAppointmentAndNotify] Google Calendar synced", {
        duplicate: calendarResult.duplicate === true,
      });
    } catch (e) {
      console.warn("[saveAppointmentAndNotify] Google Calendar warning:", e);
    }
  } else {
    console.warn("[saveAppointmentAndNotify] Google Calendar is not configured, skipping sync");
  }

  // 5. Envia WhatsApp para o PACIENTE com link de confirmação/cancelamento
  if (dbSaved && appointmentId) {
    try {
      // Busca template configurado (ou usa default)
      const template = await getMessageTemplate("booking_confirmation");

      // Format date & clean fields for template
      const [year, month, day] = data.appointmentDate.split("-");
      const dateFormatted = `${day}/${month}/${year}`;
      const timeFormatted = data.appointmentTime.slice(0, 5);
      const cleanServiceName = formatServiceNameForMessage(data.serviceName);
      const firstName = firstNameOf(data.patientName, data.patientName);

      const templateVars = {
        patient_name: data.patientName,
        patient_first_name: firstName,
        patient_phone: data.patientPhone,
        patient_email: data.patientEmail ?? "",
        appointment_date: data.appointmentDate,
        appointment_time: timeFormatted,
        appointment_date_formatted: dateFormatted,
        service_name: cleanServiceName,
        protocol: data.protocol,
        confirmation_link: confirmationLink,
        confirm_url: confirmationLink,
        cancellation_link: cancellationLink,
        anamnesis_link: `https://dramichelletiago.com.br/anamnese?protocolo=${encodeURIComponent(data.protocol)}`,
        clinic_name: CLINIC.name,
        clinic_short_name: CLINIC.shortName,
        clinic_phone: CLINIC.phone,
        clinic_address: CLINIC.address,
        clinic_whatsapp: CLINIC.whatsapp,
        clinic_whatsapp_link: `https://wa.me/${CLINIC.whatsapp}`,
        dentist_name: CLINIC.shortName,
      };

      const confirmSection = confirmationLink
        ? `\n\nEsse horário foi reservado exclusivamente para você. Posso confirmar sua presença?\n👉 ${confirmationLink}`
        : "";
      const cancelSection = cancellationLink
        ? `\n\nSe surgir algum imprevisto, avise ou remarque com antecedência:\n${cancellationLink}`
        : "";

      const message = template
        ? renderTemplate(template.body, templateVars)
        : `Olá, ${firstName}! 😊\n\nSua consulta com a *${CLINIC.shortName}* está reservada para *${dateFormatted} às ${timeFormatted}*:\n\n🩺 *Atendimento:* ${cleanServiceName}\n📍 *Local:* ${CLINIC.address}\n📌 *Protocolo:* ${data.protocol}${confirmSection}${cancelSection}\n\nEstamos preparando tudo para te receber! 🦷\n\n— ${CLINIC.shortName}`;

      const patientPhone = data.patientPhone.replace(/\D/g, "");
      const fullPhone = patientPhone.length > 11 ? patientPhone : `55${patientPhone}`;
      const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;

      // Fire and forget - don't await
      fetch(waUrl).catch(() => {});
      console.log("[saveAppointmentAndNotify] Patient WhatsApp sent for", data.protocol);
    } catch (e) {
      console.warn("[saveAppointmentAndNotify] Patient WhatsApp warning:", e);
    }
  }

  return { blocked: false };
}
