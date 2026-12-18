// Rotinas e Boas Práticas: Série de Documentos de Boas Práticas de Funcionamento (SDBPF),
// RDC Anvisa 1.002/2025, arts. 110 a 113. O roteiro lista o que a RDC pede em cada documento,
// com o artigo. O texto quem escreve é o RT, adaptado à rotina real do consultório (art. 111 II).

export type DocSection = { title: string; hint: string };
export type DocTemplate = {
  key: string;
  inciso: string;
  title: string;
  ref: string;
  /** Só se aplica em certas condições (ex.: quem tem raio-X). */
  when?: string;
  sections: DocSection[];
};

export type PracticeDocument = {
  id: string;
  doc_key: string;
  title: string;
  version: number;
  content: string;
  file_path: string | null;
  file_name: string | null;
  approved_by: string | null;
  approved_on: string | null;
  review_due: string | null;
  created_at: string;
  updated_at: string;
};

const s = (title: string, hint: string): DocSection => ({ title, hint });

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    key: "pba",
    inciso: "I",
    title: "Projeto Básico de Arquitetura (PBA)",
    ref: "Art. 113 I",
    sections: [
      s("Aprovação", "Número do processo e data da aprovação pela vigilância sanitária."),
      s("Ambientes", "Lista dos ambientes do consultório conforme o projeto aprovado."),
      s("Alterações", "Reformas ou mudanças de layout depois da aprovação e se foram comunicadas."),
    ],
  },
  {
    key: "rh",
    inciso: "II",
    title: "Gestão de Recursos Humanos",
    ref: "Art. 113 II",
    sections: [
      s("Cargos e funções", "Descrição de cada cargo (CD, ASB, TSB, recepção) e suas atribuições."),
      s("Fichas funcionais", "Onde ficam as fichas atualizadas de cada profissional."),
      s("Formação", "Comprovação de formação e registro no conselho de cada profissional."),
      s(
        "Saúde ocupacional",
        "Controle de saúde (ASO, vacinação). Dado de saúde de funcionário: anexe só o necessário (LGPD).",
      ),
      s("Capacitações obrigatórias", "Quais são, periodicidade e onde ficam os registros."),
    ],
  },
  {
    key: "educacao",
    inciso: "III",
    title: "Plano Anual de Educação Permanente",
    ref: "Art. 113 III e art. 114",
    sections: [
      s(
        "Temas do ano",
        "Capacitação admissional e periódica sobre rotinas, protocolos e POPs da SDBPF.",
      ),
      s("Calendário", "Mês previsto de cada capacitação e público-alvo."),
      s(
        "Registro",
        "Como cada capacitação é registrada (data, conteúdo, carga horária, assinaturas).",
      ),
    ],
  },
  {
    key: "terceirizados",
    inciso: "IV",
    title: "Contratos de Serviços Terceirizados",
    ref: "Art. 113 IV",
    sections: [
      s(
        "Serviços contratados",
        "Coleta de resíduos, controle de pragas, manutenção de equipamentos, limpeza de caixa d'água, laboratório de prótese etc.",
      ),
      s(
        "Licenças e qualificações",
        "Licença sanitária/ambiental e validade de cada empresa contratada.",
      ),
      s("Vigência", "Início e fim de cada contrato e quem acompanha a renovação."),
    ],
  },
  {
    key: "agua",
    inciso: "V",
    title: "Plano de Monitoramento e Controle da Água",
    ref: "Art. 113 V, arts. 40 a 42, 63, 87",
    sections: [
      s("Fonte da água", "Origem da água e reservatórios (caixa d'água, filtros, purificador)."),
      s("Limpeza dos reservatórios", "Periodicidade, empresa responsável e registro."),
      s(
        "Equipo odontológico",
        "Água potável no equipo; drenagem dos reservatórios e mangueiras ao fim do expediente (art. 42).",
      ),
      s(
        "Água da autoclave e da limpeza",
        "Especificação da água usada na autoclave (art. 87) e no enxágue (art. 63).",
      ),
      s("Registros", "Onde ficam os registros e as análises de potabilidade."),
    ],
  },
  {
    key: "pragas",
    inciso: "VI",
    title: "Controle de Vetores e Pragas Urbanas",
    ref: "Art. 113 VI",
    sections: [
      s("Empresa", "Empresa licenciada responsável e contrato."),
      s("Periodicidade", "Frequência das aplicações."),
      s("Comprovantes", "Certificados de cada aplicação e produtos usados."),
    ],
  },
  {
    key: "manutencao",
    inciso: "VII",
    title: "Plano Anual de Manutenção da Edificação e Instalações",
    ref: "Art. 113 VII",
    sections: [
      s(
        "Preventiva",
        "Itens da edificação e instalações (elétrica, hidráulica, ar-condicionado) e frequência.",
      ),
      s("Corretiva", "Como uma falha é comunicada, corrigida e registrada."),
      s("Registros", "Onde ficam as ordens de serviço e os comprovantes."),
    ],
  },
  {
    key: "pgts",
    inciso: "VIII",
    title: "Plano de Gerenciamento de Tecnologias em Saúde (PGTS)",
    ref: "Art. 113 VIII, arts. 130 a 136",
    sections: [
      s(
        "Inventário",
        "Equipamentos do consultório (autoclave, compressor, raio-X, fotopolimerizador, incubadora etc.).",
      ),
      s(
        "Manutenção e calibração",
        "Frequência conforme o fabricante (art. 134 §2º); incubadora de IB, no mínimo, anual (art. 136).",
      ),
      s(
        "Registros",
        "Identificação do serviço e do equipamento, detalhamento e assinatura de quem executou (art. 134 §1º).",
      ),
      s(
        "Atualização",
        "O plano é atualizado sempre que uma tecnologia nova é adquirida (art. 131).",
      ),
    ],
  },
  {
    key: "pgrss",
    inciso: "IX",
    title: "Plano de Gerenciamento de Resíduos de Serviços de Saúde (PGRSS)",
    ref: "Art. 113 IX, arts. 122 a 129 (RDC 222/2018)",
    sections: [
      s("Classificação", "Grupos de resíduos gerados (A, B, D, E) e onde são gerados."),
      s("Segregação e acondicionamento", "Recipientes, identificação e perfurocortantes."),
      s("Armazenamento e coleta", "Abrigo temporário e empresa coletora licenciada."),
      s(
        "Resíduos químicos",
        "Revelador, fixador e película de raio-X, mercúrio e amálgama, se houver (arts. 123 a 126).",
      ),
      s("Explantes", "Limpeza e esterilização antes do descarte (art. 127)."),
      s(
        "Responsável",
        "Quem elabora, implanta e monitora o plano; se terceirizado, o contrato (art. 122 §2º).",
      ),
    ],
  },
  {
    key: "processamento",
    inciso: "X",
    title: "Protocolo e POP de Processamento de Dispositivos Médicos",
    ref: "Art. 113 X, arts. 57 a 108",
    sections: [
      s("Classificação dos DM", "Críticos, semicríticos e não críticos usados no consultório."),
      s(
        "Pré-limpeza e limpeza",
        "Passo a passo, produtos, escovas, cuidado com canulados (arts. 59 a 68).",
      ),
      s("Inspeção, secagem e preparo", "Como inspecionar, secar e embalar."),
      s(
        "Esterilização",
        "Ciclos, parâmetros (tempo, temperatura, pressão), carga e monitoramento: IB semanal, B&D com bomba de vácuo (arts. 85 a 91).",
      ),
      s(
        "Identificação dos pacotes",
        "Data, responsável pelo preparo, lote e conteúdo se a embalagem não for transparente (art. 81).",
      ),
      s(
        "Prazo de validade",
        "Prazo da esterilidade adotado: 6 meses sem validação própria (art. 82 §1º).",
      ),
      s(
        "Armazenamento e rastreabilidade",
        "Guarda dos pacotes e registros de cada carga por 5 anos (art. 92).",
      ),
    ],
  },
  {
    key: "limpeza",
    inciso: "XI",
    title: "Protocolo de Limpeza e Desinfecção de Superfícies e Ambientes",
    ref: "Art. 113 XI",
    sections: [
      s(
        "Áreas e frequência",
        "Consultório, área de processamento, recepção, banheiros: o que se limpa e quando.",
      ),
      s("Produtos", "Saneantes regularizados na Anvisa, diluição e tempo de contato."),
      s(
        "Superfícies entre pacientes",
        "Cadeira, equipo, refletor, bancadas: desinfecção entre atendimentos.",
      ),
      s("Responsáveis", "Quem executa e como é registrado."),
    ],
  },
  {
    key: "psp",
    inciso: "XII",
    title: "Plano de Segurança do Paciente (PSP)",
    ref: "Art. 113 XII, arts. 117 a 120",
    sections: [
      s(
        "Gestão de riscos",
        "Identificação, análise, monitoramento e comunicação dos riscos (art. 118 I e II).",
      ),
      s(
        "Protocolos",
        "Identificação do paciente, higiene das mãos, segurança cirúrgica, medicamentos (art. 118 IV a VII).",
      ),
      s(
        "Equipamentos, quedas e ambiente",
        "Segurança no uso de equipamentos, prevenção de quedas, ambiente seguro (art. 118 IX, XI, XIV).",
      ),
      s(
        "Eventos adversos",
        "Vigilância pelo RT e notificação mensal até o 15º dia útil; óbito ou surto em 24 h (arts. 119 e 120).",
      ),
      s(
        "Participação e comunicação",
        "Participação do paciente e comunicação com outros serviços (art. 118 XIII e XV).",
      ),
    ],
  },
  {
    key: "maos",
    inciso: "XIII",
    title: "Protocolo de Higiene das Mãos, Precauções e Isolamento",
    ref: "Art. 113 XIII",
    sections: [
      s("Higiene das mãos", "Momentos, técnica, produtos e lavatório exclusivo."),
      s("Precauções padrão", "EPI por procedimento e descarte."),
      s("Precauções específicas", "Condutas para pacientes com doença transmissível."),
    ],
  },
  {
    key: "perfurocortante",
    inciso: "XIV",
    title: "Protocolo de Acidente com Perfurocortante e Material Biológico",
    ref: "Art. 113 XIV e art. 115",
    sections: [
      s("Primeiros cuidados", "O que fazer logo após o acidente."),
      s(
        "Encaminhamento",
        "Para onde o profissional vai (serviço de referência, telefone, horário).",
      ),
      s("Comunicação e registro", "CAT, notificação e registro interno."),
    ],
  },
  {
    key: "urgencia",
    inciso: "XV",
    title: "Protocolo de Urgências e Emergências",
    ref: "Art. 113 XV e art. 116",
    sections: [
      s(
        "Situações atendidas no local",
        "Quais intercorrências o consultório resolve com os próprios recursos.",
      ),
      s("Situações que exigem encaminhamento", "Quando estabilizar e encaminhar (art. 116)."),
      s("Kit de emergência", "Medicamentos e equipamentos disponíveis e conferência de validade."),
      s(
        "Encaminhamento",
        "Serviço de referência, SAMU e assistência até a transferência segura (art. 116, parágrafo único).",
      ),
    ],
  },
  {
    key: "pp-iras",
    inciso: "XVI",
    title: "Plano de Prevenção e Controle de Infecções (PP-IRAS)",
    ref: "Art. 113 XVI",
    sections: [
      s("Riscos de infecção", "Procedimentos e situações de risco no consultório."),
      s(
        "Medidas de prevenção",
        "Ligação com os protocolos de processamento, limpeza e higiene das mãos.",
      ),
      s(
        "Monitoramento",
        "Como infecções relacionadas à assistência são identificadas e registradas.",
      ),
    ],
  },
  {
    key: "radioprotecao",
    inciso: "Art. 146",
    title: "Programa de Proteção Radiológica",
    ref: "Arts. 143, 144, 146 a 148",
    when: "Só para quem usa equipamento de raio-X",
    sections: [
      s(
        "Supervisor de proteção radiológica",
        "Profissional designado formalmente e substituto (art. 147).",
      ),
      s("Projetos", "Projeto de blindagem e PBA aprovados (art. 148)."),
      s(
        "Proteção do paciente",
        "Vestimenta plumbífera de tronco, tireoide e gônadas, 0,25 mm Pb (art. 144).",
      ),
      s(
        "Testes e controle",
        "Testes e controles exigidos pela RDC 611/2022 (art. 143) e pelo fabricante.",
      ),
    ],
  },
];

export const TEMPLATE_BY_KEY = new Map(DOC_TEMPLATES.map((t) => [t.key, t]));

/** Texto inicial do rascunho: os títulos das seções, para o RT preencher. */
export function draftSkeleton(t: DocTemplate) {
  return t.sections.map((sec) => `## ${sec.title}\n\n`).join("");
}

/** Chave para documento extra (art. 113 XVII), a partir do título. */
export function customDocKey(title: string) {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `outro-${slug || "documento"}`;
}

export type DocStatus = "pendente" | "rascunho" | "em_dia" | "revisar" | "vencido";

export const STATUS_LABEL: Record<DocStatus, string> = {
  pendente: "Pendente",
  rascunho: "Em rascunho",
  em_dia: "Em dia",
  revisar: "Revisar em breve",
  vencido: "Revisão vencida",
};

/** Dias de antecedência do aviso de revisão. */
export const REVIEW_WARNING_DAYS = 60;

/** Situação de um documento a partir das suas versões. `today` em AAAA-MM-DD. */
export function docStatus(versions: PracticeDocument[], today: string): DocStatus {
  const current = currentVersion(versions);
  if (!current) return versions.length ? "rascunho" : "pendente";
  const due = current.review_due!;
  if (due < today) return "vencido";
  return daysBetween(today, due) <= REVIEW_WARNING_DAYS ? "revisar" : "em_dia";
}

/** Última versão aprovada. */
export function currentVersion(versions: PracticeDocument[]) {
  return versions
    .filter((v) => v.approved_on)
    .reduce<PracticeDocument | null>((a, v) => (!a || v.version > a.version ? v : a), null);
}

export function draftOf(versions: PracticeDocument[]) {
  return versions.find((v) => !v.approved_on) ?? null;
}

export function nextVersion(versions: PracticeDocument[]) {
  return versions.reduce((m, v) => Math.max(m, v.version), 0) + 1;
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Nome seguro para o arquivo no bucket. */
export function storagePath(docKey: string, fileName: string, id: string) {
  const dot = fileName.lastIndexOf(".");
  const ext =
    dot > 0
      ? fileName
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
      : "";
  return `${docKey}/${id}${ext ? `.${ext}` : ""}`;
}

const TYPES_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

/**
 * Tipo do anexo para o bucket: o do navegador ou, se vier vazio (HEIC em alguns
 * aparelhos), o da extensão. Desconhecido vira octet-stream, que o bucket recusa.
 */
export function attachmentType(fileName: string, browserType: string) {
  const ext = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();
  return browserType || TYPES_BY_EXT[ext] || "application/octet-stream";
}

/** AAAA-MM-DD → DD/MM/AAAA (o ano importa: prazos de 2 anos). */
export const formatDateBR = (iso: string) => iso.split("-").reverse().join("/");
