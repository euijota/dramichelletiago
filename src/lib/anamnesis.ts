import { shouldShowClinicalAlert } from "@/lib/lgpd";

export interface AnamnesisAnswers {
  reasonForVisit: string;
  lastDentalTreatment: string;
  medicalTreatment: "Sim" | "Não";
  medicalTreatmentDetails?: string;
  takingMedication: "Sim" | "Não";
  continuousMeds?: string;
  drugAllergy: "Sim" | "Não";
  drugAllergyDetails?: string;
  localAnesthesiaReaction: "Sim" | "Não";
  foodAllergy: "Sim" | "Não";
  foodAllergyDetails?: string;
  bleedingGums: "Sim" | "Não" | "Às vezes";
  /** Só na ficha preenchida pela equipe: o formulário do site não faz esta pergunta. */
  foodRetention?: "Sim" | "Não";
  sensitivity: "Sim" | "Não";
  bruxism: "Sim" | "Não";
  habits: "Sim" | "Não";
  habitsDetails?: string;
  smoking: "Sim" | "Não";
  smokingDetails?: string;
  excessiveBleeding: "Sim" | "Não";
  facialOrTmjPain: "Sim" | "Não";
  faintingOrEpilepsy: "Sim" | "Não";
  normalBloodPressure: "Sim" | "Não";
  pregnant: "Sim" | "Não" | "Não se aplica";
  pregnantMonth?: string;
  previousOrthodontics: "Sim" | "Não";
  smileComplaint: "Sim" | "Não";
  smileComplaintDetails?: string;
  systemicConditions: string[];
  notes?: string;
}

export const SYSTEMIC_CONDITIONS_OPTIONS = [
  "Hipertenso",
  "Diabetes",
  "Problemas Cardíacos",
  "Problemas Respiratórios / Asma",
  "Problemas Renais",
  "Gastrite / Refluxo",
] as const;

/** Resposta da pergunta 20 para quem não tem nenhuma das condições listadas. */
export const NO_SYSTEMIC_CONDITION = "Nenhuma dessas condições";

type ChoiceKey = {
  [K in keyof AnamnesisAnswers]-?: "Sim" extends AnamnesisAnswers[K] ? K : never;
}[keyof AnamnesisAnswers];

export type AnamnesisQuestion = {
  key: keyof AnamnesisAnswers;
  label: string;
  section: 1 | 2 | 3 | 4 | 5;
  /** Ocupa as duas colunas no computador. */
  wide?: boolean;
} & (
  | { type: "text"; placeholder: string }
  | { type: "conditions" }
  | {
      type: "choice";
      key: ChoiceKey;
      /** [valor gravado, texto do botão]. Sem isso: Não e Sim. */
      options?: ReadonlyArray<readonly [string, string]>;
      /** Resposta que aparece em vermelho, como alerta. */
      alert?: string;
      /** Campo que abre, e passa a ser obrigatório, quando a resposta é "Sim". */
      detail?: { key: keyof AnamnesisAnswers; placeholder: string };
    }
);

export const YES_NO_OPTIONS = [
  ["Não", "Não"],
  ["Sim", "Sim"],
] as const;

/**
 * Perguntas da ficha do site, na ordem. Todas são obrigatórias e nenhuma vem respondida.
 * A tela e o servidor usam esta mesma lista (ver missingAnamnesisAnswers).
 */
export const ANAMNESIS_QUESTIONS: readonly AnamnesisQuestion[] = [
  {
    key: "reasonForVisit",
    section: 1,
    type: "text",
    label: "Qual o motivo principal da sua consulta?",
    placeholder: "Ex: Avaliação, dor, limpeza, dente quebrado, estética...",
  },
  {
    key: "lastDentalTreatment",
    section: 1,
    type: "text",
    label: "Quando foi sua última consulta com dentista?",
    placeholder: "Ex: Há 1 ano, mais de 2 anos, nunca fui...",
  },
  {
    key: "smileComplaint",
    section: 1,
    type: "choice",
    wide: true,
    label: "Há algo que lhe incomoda no seu sorriso?",
    detail: {
      key: "smileComplaintDetails",
      placeholder: "O que você gostaria de melhorar? (Ex: Cor amarelada, espaço, formato)",
    },
  },
  {
    key: "previousOrthodontics",
    section: 1,
    type: "choice",
    label: "Já realizou tratamento ortodôntico (usou aparelho)?",
  },
  {
    key: "drugAllergy",
    section: 2,
    type: "choice",
    alert: "Sim",
    label: "Tem alergia a algum medicamento?",
    detail: {
      key: "drugAllergyDetails",
      placeholder: "Qual medicamento? (Ex: Dipirona, Penicilina)",
    },
  },
  {
    key: "localAnesthesiaReaction",
    section: 2,
    type: "choice",
    alert: "Sim",
    label: "Teve alguma reação à anestesia local de dentista?",
  },
  {
    key: "foodAllergy",
    section: 2,
    type: "choice",
    label: "Tem reação alérgica a algum alimento?",
    detail: { key: "foodAllergyDetails", placeholder: "Qual alimento?" },
  },
  {
    key: "excessiveBleeding",
    section: 2,
    type: "choice",
    label: "Quando você se corta, sangra muito ou demora a parar?",
  },
  {
    key: "faintingOrEpilepsy",
    section: 2,
    type: "choice",
    wide: true,
    label: "Já teve desmaios, crises nervosas, epilepsia ou convulsão?",
  },
  {
    key: "medicalTreatment",
    section: 3,
    type: "choice",
    label: "Está fazendo algum tratamento médico atualmente?",
    detail: { key: "medicalTreatmentDetails", placeholder: "Qual tratamento médico?" },
  },
  {
    key: "takingMedication",
    section: 3,
    type: "choice",
    label: "Toma algum medicamento de uso contínuo ou frequente?",
    detail: { key: "continuousMeds", placeholder: "Quais remédios?" },
  },
  {
    key: "normalBloodPressure",
    section: 3,
    type: "choice",
    alert: "Não",
    label: "Sua pressão arterial costuma ser normal?",
    options: [
      ["Sim", "Sim (Normal)"],
      ["Não", "Não (Pressão Alta / Baixa)"],
    ],
  },
  {
    key: "pregnant",
    section: 3,
    type: "choice",
    label: "Para mulheres: Está grávida no momento?",
    options: [...YES_NO_OPTIONS, ["Não se aplica", "Não se aplica"]],
    detail: { key: "pregnantMonth", placeholder: "Qual mês ou trimestre?" },
  },
  {
    key: "bleedingGums",
    section: 4,
    type: "choice",
    label: "Sua gengiva sangra com facilidade (ao escovar ou passar fio)?",
    options: [
      ["Não", "Não"],
      ["Às vezes", "Às vezes"],
      ["Sim", "Sim"],
    ],
  },
  {
    key: "sensitivity",
    section: 4,
    type: "choice",
    label: "Sente sensibilidade nos dentes (frio, quente, doce)?",
  },
  {
    key: "bruxism",
    section: 4,
    type: "choice",
    label: "Costuma ranger ou apertar os dentes (ao dormir ou no estresse)?",
  },
  {
    key: "facialOrTmjPain",
    section: 4,
    type: "choice",
    label: "Sente dores de cabeça, face, ouvido ou estalos no maxilar?",
  },
  {
    key: "habits",
    section: 4,
    type: "choice",
    label: "Tem hábito de roer unhas ou morder objetos/canetas?",
    detail: { key: "habitsDetails", placeholder: "Qual hábito?" },
  },
  {
    key: "smoking",
    section: 4,
    type: "choice",
    label: "É fumante (cigarros, palheiro, vape)?",
    detail: { key: "smokingDetails", placeholder: "Frequência / quantidade por dia" },
  },
  {
    key: "systemicConditions",
    section: 5,
    type: "conditions",
    wide: true,
    label: "Marque se você possui alguma das condições abaixo:",
  },
];

/** Ficha preenchida pela equipe no painel: as mesmas perguntas, mais a retenção de alimentos. */
export const STAFF_ANAMNESIS_QUESTIONS: readonly AnamnesisQuestion[] = ANAMNESIS_QUESTIONS.flatMap(
  (question): AnamnesisQuestion[] =>
    question.key === "bleedingGums"
      ? [
          question,
          {
            key: "foodRetention",
            section: 4,
            type: "choice",
            label: "Há retenção de alimentos entre os dentes?",
          },
        ]
      : [question],
);

/** Chaves das perguntas sem resposta, ou com "Sim" sem o detalhe pedido. Vazio = completa. */
export function missingAnamnesisAnswers(
  answers: Partial<AnamnesisAnswers>,
  questions: readonly AnamnesisQuestion[] = ANAMNESIS_QUESTIONS,
): Array<keyof AnamnesisAnswers> {
  const filled = (key: keyof AnamnesisAnswers) => {
    const value = answers[key];
    return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim());
  };
  return questions
    .filter((question) => {
      if (!filled(question.key)) return true;
      if (question.type !== "choice" || !question.detail) return false;
      return answers[question.key] === "Sim" && !filled(question.detail.key);
    })
    .map((question) => question.key);
}

/**
 * Mascara nomes de pacientes para consultas públicas, prevenindo vazamento de PII.
 * Ex: "Livia Marie Bonfim" -> "L**a M***e B****m"
 */
export function maskName(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  return parts
    .map((p) => {
      if (p.length <= 2) return p;
      return `${p[0]}${"*".repeat(Math.max(1, p.length - 2))}${p[p.length - 1]}`;
    })
    .join(" ");
}

/**
 * Mascara números de telefone para proteção da privacidade em consultas públicas.
 * Não revela os 4 últimos dígitos para evitar que sirva de resposta aos desafios de autenticação.
 * Ex: "(96) 98140-7223" -> "(96) 98***-****"
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const clean = phone.replace(/\D/g, "");
  if (clean.length < 8) return "****";
  const ddd = clean.length >= 10 ? `(${clean.slice(0, 2)}) ` : "";
  const remaining = clean.length >= 10 ? clean.slice(2) : clean;
  const start = remaining.slice(0, 2);
  return `${ddd}${start}***-****`;
}

/**
 * Mascara e-mails para proteção de PII.
 * Ex: "contato@exemplo.com.br" -> "c***o@e***.com.br"
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return "";
  const [local, domain] = email.trim().split("@");
  const maskedLocal =
    local.length <= 2
      ? `${local[0]}***`
      : `${local[0]}${"*".repeat(Math.min(4, local.length - 2))}${local[local.length - 1]}`;
  const domainParts = domain.split(".");
  const maskedDomainMain =
    domainParts[0].length <= 2
      ? domainParts[0]
      : `${domainParts[0][0]}***${domainParts[0][domainParts[0].length - 1]}`;
  const restDomain = domainParts.slice(1).join(".");
  return `${maskedLocal}@${maskedDomainMain}${restDomain ? `.${restDomain}` : ""}`;
}

/**
 * Extrai alertas médicos clínicos críticos com base no questionário padrão Clinicorp.
 * Alertas gerados são gravados na coluna `medical_warning` do paciente para visualização rápida no prontuário.
 */
export function extractClinicalWarnings(answers: Partial<AnamnesisAnswers>): string[] {
  const warnings: string[] = [];

  if (answers.drugAllergy === "Sim") {
    warnings.push(
      `Alergia Medicamentosa: ${answers.drugAllergyDetails?.trim() || "Sim (Averiguar)"}`,
    );
  }

  if (answers.localAnesthesiaReaction === "Sim") {
    warnings.push("Reação a Anestesia Local");
  }

  if (answers.pregnant === "Sim") {
    warnings.push(
      `Gestante${answers.pregnantMonth?.trim() ? ` (${answers.pregnantMonth.trim()})` : ""}`,
    );
  }

  if (answers.excessiveBleeding === "Sim") {
    warnings.push("Sangramento excessivo / Hemorragia");
  }

  if (answers.faintingOrEpilepsy === "Sim") {
    warnings.push("Histórico de desmaio / convulsão");
  }

  if (answers.normalBloodPressure === "Não") {
    warnings.push("Pressão arterial alterada / Hipertensão");
  }

  if (Array.isArray(answers.systemicConditions) && answers.systemicConditions.length > 0) {
    warnings.push(...answers.systemicConditions.filter((c) => c !== NO_SYSTEMIC_CONDITION));
  }

  return warnings;
}

/**
 * Acrescenta alertas aos que o paciente já tem, sem repetir e sem apagar nenhum: um alerta
 * pode ter sido anotado à mão. Remover é decisão da Dra. Michelle, na edição do cadastro.
 */
export function mergeClinicalWarnings(current: string | null, added: string[]): string {
  const merged = (current ?? "")
    .split("|")
    .map((warning) => warning.trim())
    .filter(shouldShowClinicalAlert); // "Nenhuma" e "Nega" não são alertas
  const seen = new Set(merged.map((warning) => warning.toLocaleLowerCase("pt-BR")));
  for (const warning of added) {
    const key = warning.trim().toLocaleLowerCase("pt-BR");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(warning.trim());
  }
  return merged.join(" | ");
}

/** Nunca presumir "Não": pergunta sem resposta aparece assim no prontuário. */
const NOT_ANSWERED = "Não respondida";

/**
 * Formata o conteúdo do formulário de anamnese para inserção no `clinical_records`.
 * Segue estritamente a padronização oficial Clinicorp / Consultorio.me já adotada no consultório da Dra. Michelle Tiago.
 */
export function formatAnamnesisContent(answers: Partial<AnamnesisAnswers>): string {
  const lines: Array<string | null> = [
    answers.reasonForVisit ? `• Qual o motivo da consulta? ${answers.reasonForVisit.trim()}` : null,
    answers.lastDentalTreatment
      ? `• Quando foi o seu último tratamento odontológico? ${answers.lastDentalTreatment.trim()}`
      : null,
    `• Está fazendo algum tratamento médico? ${answers.medicalTreatment || NOT_ANSWERED}${
      answers.medicalTreatment === "Sim" && answers.medicalTreatmentDetails?.trim()
        ? ` (${answers.medicalTreatmentDetails.trim()})`
        : ""
    }`,
    `• Está tomando algum medicamento? ${answers.takingMedication || NOT_ANSWERED}${
      answers.takingMedication === "Sim" && answers.continuousMeds?.trim()
        ? ` (${answers.continuousMeds.trim()})`
        : ""
    }`,
    `• Tem alergia a algum medicamento? ${answers.drugAllergy || NOT_ANSWERED}${
      answers.drugAllergy === "Sim" && answers.drugAllergyDetails?.trim()
        ? ` (${answers.drugAllergyDetails.trim()})`
        : ""
    }`,
    `• Teve alguma reação a anestesia local? ${answers.localAnesthesiaReaction || NOT_ANSWERED}`,
    `• Já teve ou tem reação alérgica a algum alimento? ${answers.foodAllergy || NOT_ANSWERED}${
      answers.foodAllergy === "Sim" && answers.foodAllergyDetails?.trim()
        ? ` (${answers.foodAllergyDetails.trim()})`
        : ""
    }`,
    `• Sua gengiva sangra com frequência? ${answers.bleedingGums || NOT_ANSWERED}`,
    answers.foodRetention
      ? `• Há retenção de alimentos entre os dentes? ${answers.foodRetention}`
      : null,
    `• Sente sensibilidade nos dentes? ${answers.sensitivity || NOT_ANSWERED}`,
    `• Range os dentes ou tem apertamento? ${answers.bruxism || NOT_ANSWERED}`,
    `• Tem algum hábito? ${answers.habits || NOT_ANSWERED}${
      answers.habits === "Sim" && answers.habitsDetails?.trim()
        ? ` (${answers.habitsDetails.trim()})`
        : ""
    }`,
    `• Fuma? ${answers.smoking || NOT_ANSWERED}${
      answers.smoking === "Sim" && answers.smokingDetails?.trim()
        ? ` (${answers.smokingDetails.trim()})`
        : ""
    }`,
    `• Quando você se corta, sangra muito? ${answers.excessiveBleeding || NOT_ANSWERED}`,
    `• Sente dores de cabeça, dores na face, ouvido ou articulação? ${answers.facialOrTmjPain || NOT_ANSWERED}`,
    `• Teve algum desmaio, tem ataques nervosos, epilepsia ou convulsão? ${answers.faintingOrEpilepsy || NOT_ANSWERED}`,
    `• Sua pressão arterial é normal? ${answers.normalBloodPressure || NOT_ANSWERED}`,
    `• Está grávida? ${answers.pregnant || NOT_ANSWERED}${
      answers.pregnant === "Sim" && answers.pregnantMonth?.trim()
        ? ` (${answers.pregnantMonth.trim()})`
        : ""
    }`,
    `• Já fez tratamento ortodôntico? ${answers.previousOrthodontics || NOT_ANSWERED}`,
    `• Há algo que lhe incomoda no seu sorriso? ${answers.smileComplaint || NOT_ANSWERED}${
      answers.smileComplaint === "Sim" && answers.smileComplaintDetails?.trim()
        ? ` (${answers.smileComplaintDetails.trim()})`
        : ""
    }`,
    `• Condições sistêmicas: ${
      answers.systemicConditions && answers.systemicConditions.length > 0
        ? answers.systemicConditions.join(", ")
        : "Nenhuma informada"
    }`,
    answers.notes?.trim() ? `• Observações complementares: ${answers.notes.trim()}` : null,
  ];

  return lines.filter(Boolean).join("\n");
}
