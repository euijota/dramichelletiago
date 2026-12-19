export const EVIDENCE_AREAS = ["Odontopediatria", "Clínica Geral", "Laserterapia"] as const;
type EvidenceArea = (typeof EVIDENCE_AREAS)[number];

type Topic = {
  id: string;
  area: EvidenceArea;
  label: string;
  pubmed: string;
  bbo: string;
};

// Somente temas públicos pré-definidos. Nunca derivar termos dos dados do prontuário.
const topics: Topic[] = [
  {
    id: "carie-infantil",
    area: "Odontopediatria",
    label: "Cárie em dentes de leite e diamino fluoreto de prata",
    pubmed:
      '("silver diamine fluoride" OR "silver diammine fluoride") AND caries AND ("primary teeth" OR child)',
    bbo: '("diamino fluoreto de prata" OR "diaminofluoreto de prata" OR "silver diamine fluoride") AND (cárie OR caries)',
  },
  {
    id: "bruxismo-sono",
    area: "Clínica Geral",
    label: "Bruxismo do sono em adultos e placa oclusal",
    pubmed: '"sleep bruxism" AND ("occlusal splint" OR "occlusal splints") AND adult',
    bbo: '("bruxismo do sono" OR bruxismo) AND ("placa oclusal" OR "placa estabilizadora" OR "occlusal splint")',
  },
  {
    id: "laser-terceiro-molar",
    area: "Laserterapia",
    label: "Fotobiomodulação e dor após extração de terceiro molar",
    pubmed: '("photobiomodulation" OR "low-level laser therapy") AND "third molar" AND pain',
    bbo: '(fotobiomodulação OR "terapia a laser" OR photobiomodulation) AND ("terceiro molar" OR "third molar")',
  },
];

type Reference = {
  area: EvidenceArea | "Todas";
  name: string;
  type: string;
  href: string;
};

const references: Reference[] = [
  {
    area: "Odontopediatria",
    name: "AAPD",
    type: "Diretrizes de odontopediatria",
    href: "https://www.aapd.org/research/oral-health-policies--recommendations/",
  },
  {
    area: "Clínica Geral",
    name: "Ministério da Saúde",
    type: "Diretrizes e publicações do Brasil Sorridente",
    href: "https://www.gov.br/saude/pt-br/composicao/saps/brasil-sorridente/publicacoes/publicacoes",
  },
  {
    area: "Clínica Geral",
    name: "ADA",
    type: "Diretrizes de clínica odontológica",
    href: "https://www.ada.org/resources/research/science/evidence-based-dental-research",
  },
  {
    area: "Laserterapia",
    name: "WALT",
    type: "Referências complementares de fotobiomodulação",
    href: "https://waltpbm.org/documentation-links/recommendations/",
  },
  {
    area: "Todas",
    name: "Cochrane Oral Health",
    type: "Resumos de revisões sistemáticas",
    href: "https://oralhealth.cochrane.org/our-evidence/plain-language-summaries",
  },
];

export function evidenceTopics(area: EvidenceArea) {
  return topics.filter((topic) => topic.area === area);
}

export function evidenceReferences(area: EvidenceArea) {
  return references.filter((reference) => reference.area === area || reference.area === "Todas");
}

export function evidenceLinks(topicId: string) {
  const topic = topics.find((item) => item.id === topicId);
  if (!topic) return null;
  const pubmed = new URL("https://pubmed.ncbi.nlm.nih.gov/");
  pubmed.searchParams.set("term", topic.pubmed);
  const bbo = new URL("https://pesquisa.bvsalud.org/portal/");
  bbo.searchParams.set("lang", "pt");
  bbo.searchParams.set("filter[db][]", "BBO");
  bbo.searchParams.set("q", topic.bbo);
  return {
    pubmed: { query: topic.pubmed, href: pubmed.href },
    bbo: { query: topic.bbo, href: bbo.href },
  };
}
