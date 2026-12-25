import { CLINIC } from "@/lib/clinic";

/** Textos e links das páginas públicas. Os dados da clínica ficam em clinic.ts. */

export const ADDRESS_TEXT = "Travessa Joaquim Pinheiro Borges, 964, Alvorada, Macapá/AP";
export const HOURS_LINES = ["Seg, ter e qui, das 15h às 18h", "Qua, sex e sáb, das 9h às 12h"];

/** WhatsApp é só para dúvida: o agendamento é sempre em /agendar. */
export const WHATSAPP_QUESTION_URL = `https://wa.me/${CLINIC.whatsapp}?text=${encodeURIComponent("Olá, vim pelo site e tenho uma dúvida.")}`;
export const INSTAGRAM_HANDLE = "@dra.michellebarbosatiago";
export const INSTAGRAM_URL = "https://www.instagram.com/dra.michellebarbosatiago";
/** Perfil "Dra. Michelle Barbosa Tiago" no Google Maps (nota, avaliações e rota). */
export const GOOGLE_PROFILE_URL = "https://www.google.com/maps?cid=14596747757615837169";
/** Conferir no perfil antes de mudar: nota e data são mostradas ao paciente. */
export const GOOGLE_RATING = {
  score: "5,0",
  count: 9,
  checkedAt: "13 de dezembro de 2026",
} as const;

export const TREATMENTS = [
  {
    name: "Avaliação Odontológica",
    tag: "Primeira consulta",
    text: "Conversamos sobre suas prioridades, examinamos sua saúde bucal e orientamos os próximos passos.",
  },
  {
    name: "Clareamento Dental",
    tag: "Estética do sorriso",
    text: "Clareamento com atenção à cor natural do sorriso, para iluminar sem exagerar. A técnica é definida na avaliação, conforme a sensibilidade dos seus dentes.",
  },
  {
    name: "Facetas em Resina",
    tag: "Estética do sorriso",
    text: "Facetas em resina para ajustar a forma e a cor dos dentes, com atenção à forma natural do sorriso.",
  },
  {
    name: "Alinhadores invisíveis",
    tag: "Alinhadores estéticos",
    text: "Alinhadores transparentes da Esthetic Aligner para alinhar os dentes com discrição. Na avaliação, você entende as opções e tira suas dúvidas antes de decidir pelo tratamento.",
  },
  {
    name: "Harmonização Orofacial",
    tag: "HOF · Fios PDO",
    text: "Procedimentos estéticos faciais e fios de sustentação PDO, planejados caso a caso para equilibrar os traços.",
  },
  {
    name: "Laserterapia",
    tag: "Recuperação assistida",
    text: "Laser terapêutico para ajudar no alívio da dor e na cicatrização, quando indicado para o seu caso.",
  },
] as const;

/** Serviços do banco já apresentados em TREATMENTS, com outro nome. */
const ALREADY_PRESENTED = /avalia|clareamento|resina|aligner|alinhador|hof|harmoniza|laser/i;
export function isExtraService(name: string): boolean {
  return !ALREADY_PRESENTED.test(name);
}

export const FAQS = [
  {
    question: "Como é a primeira consulta?",
    answer:
      "Começamos com uma conversa e um exame clínico. A Dra. Michelle explica o que observou e sugere os próximos passos, com tempo para tirar suas dúvidas antes de decidir.",
  },
  {
    question: "O consultório aceita convênios?",
    answer:
      "Sim. Atendemos BB Dental, Bradesco Dental, Amil Dental, Odonto Santander, Odontoprev, HapVida e SulAmérica. A cobertura varia conforme o plano, então vale confirmar com a clínica antes de marcar.",
  },
  {
    question: "O atendimento é por ordem de chegada?",
    answer:
      "Não. As consultas são com hora marcada. Na recepção, é só informar seu nome e confirmar o horário.",
  },
  {
    question: "Como posso agendar?",
    answer:
      "Pelo botão Agendar, direto no agendamento do site. A confirmação chega pelo WhatsApp. O WhatsApp fica para tirar dúvidas antes da consulta.",
  },
] as const;
