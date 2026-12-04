import { describe, expect, it } from "vitest";
import { EMPTY_GUARDIANS_DATA } from "./patient-guardians";
import { PATIENT_RECORD_DECLARATION, patientRecordSections } from "./patient-record-pdf";

const base = {
  ...EMPTY_GUARDIANS_DATA,
  name: "Maria Souza",
  nickname: "",
  phone: "(96) 98102-2317",
  phone2: "",
  cpf: "000.000.000-00",
  rg: "",
  birth_date: "1975-06-19",
  gender: "Feminino",
  marital_status: "",
  profession: "",
  email: "",
  insurance: "PARTICULAR",
  insurance_number: "",
  postal_code: "68906-086",
  address: "Av. Vitória Régia",
  address_number: "697",
  address_extra: "",
  neighborhood: "Jardim",
  city: "Macapá",
  state: "AP",
  medical_warning: "Alergia a dipirona",
};

describe("patientRecordSections", () => {
  it("monta a ficha com os dados do cadastro", () => {
    const sections = patientRecordSections(base);
    const rows = Object.fromEntries(sections.flatMap((s) => s.rows));
    expect(sections.map((s) => s.title)).toEqual([
      "Dados pessoais",
      "Contato",
      "Endereço",
      "Convênio",
      "Saúde",
    ]);
    expect(rows["Nascimento"]).toBe("19/06/1975");
    expect(rows["Endereço"]).toBe("Av. Vitória Régia, 697");
    expect(rows["Cidade"]).toBe("Macapá/AP");
    expect(rows["Plano"]).toBe("Particular");
    expect(rows["Alerta médico"]).toBe("Alergia a dipirona");
    expect(rows["E-mail"]).toBe("—");
  });

  it("inclui os responsáveis só quando existem", () => {
    const sections = patientRecordSections({
      ...base,
      hasGuardian: true,
      guardianName: "Ana Souza",
      guardianCpf: "111.111.111-11",
      hasSecondGuardian: true,
      secondGuardianName: "João Souza",
    });
    expect(sections.map((s) => s.title)).toContain("Responsável legal");
    expect(sections.map((s) => s.title)).toContain("2º responsável");
  });

  it("a declaração cita a LGPD", () => {
    expect(PATIENT_RECORD_DECLARATION).toContain("13.709/2018");
  });
});

describe("valores antigos da importação", () => {
  it("traduz sexo e estado civil gravados em inglês ou abreviados", () => {
    const rows = Object.fromEntries(
      patientRecordSections({ ...base, gender: "M", marital_status: "Married" }).flatMap(
        (s) => s.rows,
      ),
    );
    expect(rows["Sexo"]).toBe("Masculino");
    expect(rows["Estado civil"]).toBe("Casado(a)");
  });
});
