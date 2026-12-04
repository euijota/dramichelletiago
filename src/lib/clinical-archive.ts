import { supabase } from "@/integrations/supabase/client";

/** Prontuário não é apagado (Lei 13.787/2018): "excluir" no painel arquiva via RPC. */
export async function archiveClinical(kind: "patient" | "record" | "procedure", id: string) {
  const { error } = await supabase.rpc("clinical_archive", { p_kind: kind, p_id: id });
  if (error) throw new Error(error.message);
}

export async function listArchivedPatients() {
  const { data, error } = await supabase.rpc("clinical_archived_patients");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function restorePatient(id: string) {
  const { error } = await supabase.rpc("clinical_restore_patient", { p_id: id });
  if (error) throw new Error(error.message);
}
