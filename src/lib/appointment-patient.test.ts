import { describe, expect, it } from "vitest";
import { findPatientForAppointment, guardianNotesForAppointment } from "./appointment-patient";
import { parsePatientNotes } from "./patient-guardians";

const mother = {
  id: "mae",
  name: "Maria da Silva",
  phone: "(96) 98111-2222",
  birth_date: "1990-06-15",
};
const child = {
  patient_name: "João da Silva",
  patient_phone: "96981112222",
  patient_birth_date: "2018-03-10",
  guardian_name: "Maria da Silva",
};

describe("findPatientForAppointment", () => {
  it("não abre o prontuário da mãe para o filho agendado com o celular dela", () => {
    expect(findPatientForAppointment(child, [mother])).toBeNull();
  });

  it("acha o filho já cadastrado com o telefone da mãe", () => {
    const son = { id: "filho", name: "JOAO DA SILVA", phone: null, birth_date: "2018-03-10" };
    expect(findPatientForAppointment(child, [mother, son])?.id).toBe("filho");
  });

  it("recusa nome igual com nascimento diferente", () => {
    const namesake = { ...mother, id: "homonimo", name: "João da Silva" };
    expect(findPatientForAppointment(child, [namesake])).toBeNull();
  });

  it("reconhece o próprio paciente pelo telefone e primeiro nome", () => {
    const appointment = { patient_name: "Maria Silva", patient_phone: "(96) 98111-2222" };
    expect(findPatientForAppointment(appointment, [mother])?.id).toBe("mae");
  });
});

describe("guardianNotesForAppointment", () => {
  it("leva o responsável para o cadastro no formato que ele já usa", () => {
    const parsed = parsePatientNotes(guardianNotesForAppointment(child));
    expect(parsed.hasGuardian).toBe(true);
    expect(parsed.guardianName).toBe("Maria da Silva");
    expect(parsed.guardianPhone).toBe("96981112222");
    expect(guardianNotesForAppointment({ ...child, guardian_name: null })).toBeNull();
  });
});
