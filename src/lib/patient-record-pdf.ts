import { CLINIC } from "@/lib/clinic";
import {
  LETTERHEAD_BOTTOM,
  LETTERHEAD_COLOR,
  LETTERHEAD_TOP,
  drawLetterhead,
  setupPdfFont,
} from "@/lib/pdf-letterhead";
import type { PatientGuardiansData } from "@/lib/patient-guardians";

export const PATIENT_RECORD_DECLARATION =
  `Declaro que as informações acima são verdadeiras e autorizo a ${CLINIC.name} a utilizar ` +
  "meus dados pessoais e de saúde para o atendimento odontológico, o prontuário e o contato " +
  "sobre consultas, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).";

export type PatientRecordInput = Omit<PatientGuardiansData, "generalNotes"> & {
  name: string;
  nickname: string;
  phone: string;
  phone2: string;
  cpf: string;
  rg: string;
  birth_date: string;
  gender: string;
  marital_status: string;
  profession: string;
  email: string;
  insurance: string;
  insurance_number: string;
  postal_code: string;
  address: string;
  address_number: string;
  address_extra: string;
  neighborhood: string;
  city: string;
  state: string;
  medical_warning: string;
};

type Section = { title: string; rows: [string, string][] };

const v = (value: string) => value.trim() || "—";

// Valores antigos vindos da importação (Clinicorp) gravados em inglês ou abreviados.
const LEGACY_LABELS: Record<string, string> = {
  m: "Masculino",
  male: "Masculino",
  f: "Feminino",
  female: "Feminino",
  single: "Solteiro(a)",
  married: "Casado(a)",
  divorced: "Divorciado(a)",
  widowed: "Viúvo(a)",
};
const label = (value: string) => v(LEGACY_LABELS[value.trim().toLowerCase()] ?? value);

export function patientRecordSections(p: PatientRecordInput): Section[] {
  const birth = p.birth_date ? p.birth_date.split("-").reverse().join("/") : "";
  const street = [p.address, p.address_number, p.address_extra]
    .map((s) => s.trim())
    .filter(Boolean);
  const sections: Section[] = [
    {
      title: "Dados pessoais",
      rows: [
        ["Nome", v(p.name)],
        ["Apelido", v(p.nickname)],
        ["CPF", v(p.cpf)],
        ["RG", v(p.rg)],
        ["Nascimento", v(birth)],
        ["Sexo", label(p.gender)],
        ["Estado civil", label(p.marital_status)],
        ["Profissão", v(p.profession)],
      ],
    },
    {
      title: "Contato",
      rows: [
        ["Telefone", v(p.phone)],
        ["Telefone secundário", v(p.phone2)],
        ["E-mail", v(p.email)],
      ],
    },
    {
      title: "Endereço",
      rows: [
        ["CEP", v(p.postal_code)],
        ["Endereço", v(street.join(", "))],
        ["Bairro", v(p.neighborhood)],
        ["Cidade", v([p.city.trim(), p.state.trim()].filter(Boolean).join("/"))],
      ],
    },
    {
      title: "Convênio",
      rows: [
        ["Plano", p.insurance === "PARTICULAR" || !p.insurance.trim() ? "Particular" : p.insurance],
        ["Nº da carteirinha", v(p.insurance_number)],
      ],
    },
    { title: "Saúde", rows: [["Alerta médico", v(p.medical_warning)]] },
  ];
  if (p.hasGuardian) {
    sections.push({
      title: "Responsável legal",
      rows: [
        ["Nome", v(p.guardianName)],
        ["Parentesco", v(p.guardianRelationship)],
        ["CPF", v(p.guardianCpf)],
        ["RG", v(p.guardianRg)],
        ["Telefone", v(p.guardianPhone)],
        ["E-mail", v(p.guardianEmail)],
        ["Responsável financeiro", p.guardianIsFinancialResponsible ? "Sim" : "Não"],
      ],
    });
  }
  if (p.hasGuardian && p.hasSecondGuardian) {
    sections.push({
      title: "2º responsável",
      rows: [
        ["Nome", v(p.secondGuardianName)],
        ["Parentesco", v(p.secondGuardianRelationship)],
        ["CPF", v(p.secondGuardianCpf)],
        ["Telefone", v(p.secondGuardianPhone)],
      ],
    });
  }
  return sections;
}

/** PDF da ficha de cadastro para o paciente assinar (mesmo cabeçalho dos documentos). */
export async function buildPatientRecordPdf(p: PatientRecordInput): Promise<Blob> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF();
  const font = await setupPdfFont(doc); // Jost, no padrão Futura do timbrado
  const top = LETTERHEAD_TOP;
  doc.setFont(font, "bold");
  doc.setFontSize(13);
  doc.setTextColor(33, 37, 41);
  doc.text("FICHA DE CADASTRO DO PACIENTE", 105, top + 2, { align: "center" });

  let y = top + 8;
  for (const section of patientRecordSections(p)) {
    // Não deixa o título da seção sozinho no fim da página.
    if (y > LETTERHEAD_BOTTOM - 10) {
      doc.addPage();
      y = LETTERHEAD_TOP;
    }
    autoTable(doc, {
      startY: y,
      head: [[section.title, ""]],
      body: section.rows,
      theme: "grid",
      styles: { font, fontSize: 8.5, cellPadding: 1.6 },
      headStyles: { fillColor: LETTERHEAD_COLOR },
      columnStyles: { 0: { cellWidth: 55, fontStyle: "bold" } },
      margin: { left: 20, right: 20, top: LETTERHEAD_TOP, bottom: 297 - LETTERHEAD_BOTTOM },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  // Declaração + data ocupam ~28 mm e precisam caber acima do rodapé do timbrado.
  if (y > LETTERHEAD_BOTTOM - 30) {
    doc.addPage();
    y = LETTERHEAD_TOP;
  }
  doc.setFont(font, "normal");
  doc.setFontSize(10);
  doc.text(doc.splitTextToSize(PATIENT_RECORD_DECLARATION, 170), 20, y + 4);
  doc.text(
    `${CLINIC.cityState}, ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}.`,
    20,
    y + 26,
  );
  await drawLetterhead(doc);
  return doc.output("blob");
}
