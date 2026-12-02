import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * appointments.patient_phone é uma cópia feita ao agendar. Quando o cadastro muda,
 * leva o número novo às consultas abertas de hoje em diante; as passadas são histórico.
 */
export async function syncUpcomingAppointmentPhone(
  client: SupabaseClient<Database>,
  patientId: string,
  previousPhone: string | null,
  nextPhone: string | null,
  todayISO: string,
): Promise<void> {
  if (!nextPhone || nextPhone === previousPhone) return;
  const { error } = await client
    .from("appointments")
    .update({ patient_phone: nextPhone })
    .eq("patient_id", patientId)
    .in("status", ["pending", "confirmed"])
    .gte("appointment_date", todayISO);
  if (error) throw error;
}
