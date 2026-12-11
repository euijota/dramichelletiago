import { supabase } from "@/integrations/supabase/client";
import { addDays, toISODate, trimSeconds } from "@/lib/clinic";
import { nextAvailableSlot } from "@/lib/confirmation-protocol";

/** Próximo horário livre do expediente (consulta o banco: agenda dos próximos 30 dias e recessos). */
export async function loadNextAvailableSlot(): Promise<{ date: string; time: string } | null> {
  const today = toISODate(new Date());
  const until = toISODate(addDays(new Date(), 31));
  const [appts, recesses] = await Promise.all([
    supabase
      .from("appointments")
      .select("appointment_date, appointment_time")
      .in("status", ["pending", "confirmed"])
      .gt("appointment_date", today)
      .lte("appointment_date", until)
      .range(0, 4999),
    supabase.from("clinic_recesses").select("start_date, end_date"),
  ]);
  if (appts.error) throw new Error(appts.error.message);
  const occupied = new Set(
    (appts.data ?? []).map((a) => `${a.appointment_date} ${trimSeconds(a.appointment_time)}`),
  );
  return nextAvailableSlot(today, occupied, recesses.data ?? []);
}
