import { describe, it, expect, beforeAll } from "vitest";
import {
  extractClinicalWarnings,
  formatAnamnesisContent,
  maskName,
  maskPhone,
  maskEmail,
  ANAMNESIS_QUESTIONS,
  mergeClinicalWarnings,
  missingAnamnesisAnswers,
  NO_SYSTEMIC_CONDITION,
  STAFF_ANAMNESIS_QUESTIONS,
  type AnamnesisAnswers,
} from "./anamnesis";
import {
  anamnesisSubmissionSchema,
  generateAnamnesisToken,
  validateAnamnesisToken,
} from "./anamnesis-server";

/** Ficha completa de uma pessoa sem alertas de saúde. */
const COMPLETE_ANSWERS: AnamnesisAnswers = {
  reasonForVisit: "Avaliação",
  lastDentalTreatment: "Há 1 ano",
  medicalTreatment: "Não",
  takingMedication: "Não",
  drugAllergy: "Não",
  localAnesthesiaReaction: "Não",
  foodAllergy: "Não",
  bleedingGums: "Não",
  sensitivity: "Não",
  bruxism: "Não",
  habits: "Não",
  smoking: "Não",
  excessiveBleeding: "Não",
  facialOrTmjPain: "Não",
  faintingOrEpilepsy: "Não",
  normalBloodPressure: "Sim",
  pregnant: "Não se aplica",
  previousOrthodontics: "Não",
  smileComplaint: "Não",
  systemicConditions: [NO_SYSTEMIC_CONDITION],
};

beforeAll(() => {
  process.env.ANAMNESIS_TOKEN_SECRET = "test-secret-anamnesis-0123456789abcdef";
});

describe("anamnesis pure utilities", () => {
  it("extracts no warnings when patient has healthy answers", () => {
    const answers: AnamnesisAnswers = {
      ...COMPLETE_ANSWERS,
      reasonForVisit: "Limpeza de rotina",
    };
    const warnings = extractClinicalWarnings(answers);
    expect(warnings).toEqual([]);
  });

  it("extracts drug allergy warning with medication name", () => {
    const answers: AnamnesisAnswers = {
      ...COMPLETE_ANSWERS,
      drugAllergy: "Sim",
      drugAllergyDetails: "Dipirona e Anti-inflamatórios",
    };
    const warnings = extractClinicalWarnings(answers);
    expect(warnings).toContain("Alergia Medicamentosa: Dipirona e Anti-inflamatórios");
  });

  it("extracts pregnancy with gestational month", () => {
    const answers: AnamnesisAnswers = {
      ...COMPLETE_ANSWERS,
      pregnant: "Sim",
      pregnantMonth: "4º mês",
    };
    const warnings = extractClinicalWarnings(answers);
    expect(warnings).toContain("Gestante (4º mês)");
  });

  it("extracts local anesthesia reaction and systemic conditions", () => {
    const answers: AnamnesisAnswers = {
      ...COMPLETE_ANSWERS,
      localAnesthesiaReaction: "Sim",
      normalBloodPressure: "Não",
      systemicConditions: ["Hipertenso", "Diabetes"],
    };
    const warnings = extractClinicalWarnings(answers);
    expect(warnings).toContain("Reação a Anestesia Local");
    expect(warnings).toContain("Pressão arterial alterada / Hipertensão");
    expect(warnings).toContain("Hipertenso");
    expect(warnings).toContain("Diabetes");
  });

  it("formats clinical records content matching Clinicorp standard", () => {
    const answers: AnamnesisAnswers = {
      ...COMPLETE_ANSWERS,
      reasonForVisit: "Sensibilidade nos dentes inferiores",
      lastDentalTreatment: "Há 1 ano",
      drugAllergy: "Sim",
      drugAllergyDetails: "Amoxicilina",
      sensitivity: "Sim",
      systemicConditions: ["Gastrite / Refluxo"],
      notes: "Paciente prefere anestesia sem vasoconstritor se possível",
    };

    const content = formatAnamnesisContent(answers);
    expect(content).toContain("• Qual o motivo da consulta? Sensibilidade nos dentes inferiores");
    expect(content).toContain("• Quando foi o seu último tratamento odontológico? Há 1 ano");
    expect(content).toContain("• Tem alergia a algum medicamento? Sim (Amoxicilina)");
    expect(content).toContain("• Sente sensibilidade nos dentes? Sim");
    expect(content).toContain("• Condições sistêmicas: Gastrite / Refluxo");
    expect(content).toContain(
      "• Observações complementares: Paciente prefere anestesia sem vasoconstritor se possível",
    );
  });
});

describe("PII Masking & Privacy Protection", () => {
  it("masks patient full names protecting privacy", () => {
    expect(maskName("Livia Marie Bonfim")).toBe("L***a M***e B****m");
    expect(maskName("Ana")).toBe("A*a");
    expect(maskName("")).toBe("");
  });

  it("masks phone numbers protecting the last 4 digits (anti-challenge-leak)", () => {
    expect(maskPhone("(96) 98140-7223")).toBe("(96) 98***-****");
    expect(maskPhone("96981407223")).toBe("(96) 98***-****");
    expect(maskPhone("981407223")).toBe("98***-****");
    expect(maskPhone("")).toBe("");
  });

  it("masks email addresses", () => {
    expect(maskEmail("paciente@gmail.com")).toBe("p****e@g***l.com");
    expect(maskEmail("")).toBe("");
  });
});

describe("Anamnesis Cryptographic Token Security", () => {
  it("generates and validates an authentic anamnesis token", () => {
    const appointmentId = "550e8400-e29b-41d4-a716-446655440000";
    const protocol = "AG-TEST";

    const token = generateAnamnesisToken({ appointmentId, protocol });
    expect(token).toBeTruthy();

    const verified = validateAnamnesisToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.appointmentId).toBe(appointmentId);
    expect(verified?.protocol).toBe(protocol);
  });

  it("rejects forged anamnesis tokens", () => {
    const fakePayload = "v1.patient-123.appt-456.AG-TEST.9999999999999.nonce.fakesig";
    const forgedToken = Buffer.from(fakePayload).toString("base64url");
    const verified = validateAnamnesisToken(forgedToken);
    expect(verified).toBeNull();
  });

  it("rejects expired anamnesis tokens", () => {
    const token = generateAnamnesisToken({
      appointmentId: "550e8400-e29b-41d4-a716-446655440000",
      expiryDays: -1, // already expired
    });
    const verified = validateAnamnesisToken(token);
    expect(verified).toBeNull();
  });

  it("detects tampered appointmentId in valid anamnesis token", () => {
    const token = generateAnamnesisToken({ appointmentId: "550e8400-e29b-41d4-a716-446655440000" });
    const decoded = Buffer.from(token, "base64url").toString("utf-8");
    const tampered = decoded.replace(
      "550e8400-e29b-41d4-a716-446655440000",
      "550e8400-e29b-41d4-a716-446655440001",
    );
    const tamperedToken = Buffer.from(tampered).toString("base64url");

    const verified = validateAnamnesisToken(tamperedToken);
    expect(verified).toBeNull();
  });
});

describe("perguntas obrigatórias da ficha", () => {
  const submit = (answers: unknown) => anamnesisSubmissionSchema.safeParse({ answers }).success;

  it("ficha em branco tem as 20 perguntas pendentes", () => {
    expect(ANAMNESIS_QUESTIONS).toHaveLength(20);
    expect(missingAnamnesisAnswers({})).toEqual(ANAMNESIS_QUESTIONS.map((q) => q.key));
    expect(missingAnamnesisAnswers(COMPLETE_ANSWERS)).toEqual([]);
  });

  it("o servidor aceita a ficha completa e recusa a falta de qualquer pergunta", () => {
    expect(submit(COMPLETE_ANSWERS)).toBe(true);
    expect(submit({})).toBe(false);
    for (const { key } of ANAMNESIS_QUESTIONS) {
      const { [key]: _removed, ...rest } = COMPLETE_ANSWERS;
      expect(submit(rest), `sem ${key}`).toBe(false);
      expect(missingAnamnesisAnswers(rest), `sem ${key}`).toEqual([key]);
    }
  });

  it('"Sim" exige o detalhe, e espaço em branco não conta', () => {
    for (const question of ANAMNESIS_QUESTIONS) {
      if (question.type !== "choice" || !question.detail) continue;
      const yes = { ...COMPLETE_ANSWERS, [question.key]: "Sim" };
      expect(submit(yes), question.key).toBe(false);
      expect(submit({ ...yes, [question.detail.key]: "   " }), question.key).toBe(false);
      expect(submit({ ...yes, [question.detail.key]: "detalhe" }), question.key).toBe(true);
    }
    expect(submit({ ...COMPLETE_ANSWERS, reasonForVisit: "  " })).toBe(false);
  });

  it('nunca grava "Não" para o que não foi respondido', () => {
    const content = formatAnamnesisContent({});
    expect(content).toContain("• Tem alergia a algum medicamento? Não respondida");
    expect(content).not.toMatch(/\? (Não|Sim)$/m);
    expect(formatAnamnesisContent(COMPLETE_ANSWERS)).not.toContain("retenção de alimentos");
  });

  it('"Nenhuma dessas condições" vai para o prontuário sem virar alerta', () => {
    expect(extractClinicalWarnings(COMPLETE_ANSWERS)).toEqual([]);
    expect(formatAnamnesisContent(COMPLETE_ANSWERS)).toContain(
      `• Condições sistêmicas: ${NO_SYSTEMIC_CONDITION}`,
    );
  });

  it("a ficha do painel cobra também a retenção de alimentos", () => {
    expect(STAFF_ANAMNESIS_QUESTIONS).toHaveLength(21);
    expect(missingAnamnesisAnswers({}, STAFF_ANAMNESIS_QUESTIONS)).toHaveLength(21);
    expect(missingAnamnesisAnswers(COMPLETE_ANSWERS, STAFF_ANAMNESIS_QUESTIONS)).toEqual([
      "foodRetention",
    ]);
    const staff: AnamnesisAnswers = { ...COMPLETE_ANSWERS, foodRetention: "Sim" };
    expect(missingAnamnesisAnswers(staff, STAFF_ANAMNESIS_QUESTIONS)).toEqual([]);
    expect(formatAnamnesisContent(staff)).toContain("retenção de alimentos entre os dentes? Sim");
  });
});

describe("mergeClinicalWarnings", () => {
  it("mantém o alerta anotado à mão e acrescenta os novos", () => {
    expect(mergeClinicalWarnings("Alergia a dipirona", ["Diabetes", "Hipertenso"])).toBe(
      "Alergia a dipirona | Diabetes | Hipertenso",
    );
  });

  it("não repete alerta que já existe, com outra caixa ou espaços", () => {
    expect(mergeClinicalWarnings(" diabetes |  Gestante ", ["Diabetes", "Diabetes"])).toBe(
      "diabetes | Gestante",
    );
  });

  it("funciona sem alerta anterior e nunca apaga quando não há novos", () => {
    expect(mergeClinicalWarnings(null, ["Diabetes"])).toBe("Diabetes");
    expect(mergeClinicalWarnings("Nenhuma", ["Diabetes"])).toBe("Diabetes");
    expect(mergeClinicalWarnings("Alergia a dipirona", [])).toBe("Alergia a dipirona");
  });
});
