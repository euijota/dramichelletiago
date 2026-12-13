import { supabase } from "@/integrations/supabase/client";
import { mergeClinicalWarnings } from "@/lib/anamnesis";

/**
 * Acrescenta alertas ao cadastro do paciente sem apagar os que existem. Lê o valor atual do
 * banco, porque o da tela pode estar desatualizado. Devolve o alerta completo.
 */
export async function addClinicalWarnings(patientId: string, warnings: string[]): Promise<string> {
  const current = await supabase
    .from("patients")
    .select("medical_warning")
    .eq("id", patientId)
    .single();
  if (current.error) throw new Error(current.error.message);
  const medical_warning = mergeClinicalWarnings(current.data.medical_warning, warnings);
  const { error } = await supabase.from("patients").update({ medical_warning }).eq("id", patientId);
  if (error) throw new Error(error.message);
  return medical_warning;
}
