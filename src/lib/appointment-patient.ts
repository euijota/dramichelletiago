import { EMPTY_GUARDIANS_DATA, serializePatientNotes } from "@/lib/patient-guardians";

type AppointmentPerson = {
  patient_name: string;
  patient_phone: string;
  patient_birth_date?: string | null;
  guardian_name?: string | null;
};
type Candidate = { name: string; phone: string | null; birth_date: string | null };

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const phoneTail = (value: string | null) => (value ?? "").replace(/\D/g, "").slice(-8);

/**
 * Escolhe o prontuário que já existe para um agendamento, ou nenhum.
 * Telefone igual não basta: o responsável agenda o filho com o próprio celular, e o prontuário
 * do filho não pode ser o da mãe. Exige também o mesmo primeiro nome, ou o nome completo
 * igual, e nunca aceita datas de nascimento diferentes.
 */
export function findPatientForAppointment<T extends Candidate>(
  appointment: AppointmentPerson,
  candidates: T[],
): T | null {
  const name = normalize(appointment.patient_name);
  const tail = phoneTail(appointment.patient_phone);
  const possible = candidates.filter(
    (candidate) =>
      !appointment.patient_birth_date ||
      !candidate.birth_date ||
      candidate.birth_date === appointment.patient_birth_date,
  );
  return (
    possible.find((candidate) => normalize(candidate.name) === name) ??
    possible.find(
      (candidate) =>
        tail.length === 8 &&
        phoneTail(candidate.phone) === tail &&
        normalize(candidate.name).split(" ")[0] === name.split(" ")[0],
    ) ??
    null
  );
}

/** Responsável do agendamento no formato que o cadastro do paciente já usa em `notes`. */
export function guardianNotesForAppointment(appointment: AppointmentPerson): string | null {
  if (!appointment.guardian_name) return null;
  return serializePatientNotes({
    ...EMPTY_GUARDIANS_DATA,
    hasGuardian: true,
    guardianName: appointment.guardian_name,
    guardianRelationship: "Outro", // o site não pergunta o parentesco
    guardianPhone: appointment.patient_phone,
  });
}
