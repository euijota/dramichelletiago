// Rotinas e Boas Práticas, Fase 3: checklist de adequação à RDC Anvisa 1.002/2025 (51 itens).
// O id é estável (respostas gravadas por id); o número na tela é a posição depois de agrupar por bloco.

import type { PracticeProfile } from "./practice-records";

export type ChecklistItem = { id: number; bloco: string; item: string; ref: string; ev: string };
export type ChecklistStatus = "ok" | "bad" | "na";
export type Answers = Record<number, ChecklistStatus>;

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 1,
    bloco: "Licenciamento e organização",
    item: "Licença sanitária vigente emitida pela VISA competente",
    ref: "art. 8",
    ev: "Cópia da licença arquivada na pasta 01",
  },
  {
    id: 2,
    bloco: "Licenciamento e organização",
    item: "PBA aprovado pela VISA (novo, ampliação, reforma, mudança de endereço/atividade)",
    ref: "art. 13",
    ev: "PBA aprovado arquivado",
  },
  {
    id: 3,
    bloco: "Licenciamento e organização",
    item: "Classificação do serviço declarada (complexidade A ou B)",
    ref: "art. 11",
    ev: "Declaração de atividades arquivada",
  },
  {
    id: 4,
    bloco: "Licenciamento e organização",
    item: "Responsável técnico (RT) cirurgião-dentista designado pelo responsável legal; toda troca de RT ou de substituto comunicada à VISA",
    ref: "arts. 5 e 7",
    ev: "Termo de designação assinado + CRO + comprovante de comunicação à VISA",
  },
  {
    id: 5,
    bloco: "Licenciamento e organização",
    item: "Todos os profissionais com ciência assinada da SDBPF",
    ref: "art. 6, par. único",
    ev: "Lista de ciência arquivada",
  },
  {
    id: 6,
    bloco: "Estrutura física",
    item: "Consultório individual Classe I sem sedação: sala >= 9 m² e dimensão >= 2,20 m",
    ref: "art. 14, II",
    ev: "Medição/planta",
  },
  {
    id: 7,
    bloco: "Estrutura física",
    item: "Lavatório exclusivo para mãos com acionamento sem contato das mãos + sabão líquido + papel toalha em suporte fechado + lixeira com pedal e tampa",
    ref: "art. 14",
    ev: "Verificação in loco + foto",
  },
  {
    id: 8,
    bloco: "Estrutura física",
    item: "Dispensador de preparação alcoólica para higiene das mãos, identificado",
    ref: "art. 14",
    ev: "Verificação in loco",
  },
  {
    id: 9,
    bloco: "Estrutura física",
    item: "Compressor adequado para serviços de saúde, com filtro regulador de ar, em local arejado; com proteção acústica se ficar dentro do consultório",
    ref: "art. 14",
    ev: "Verificação in loco + manual",
  },
  {
    id: 10,
    bloco: "Estrutura física",
    item: "Ventilação/climatização conforme ABNT NBR 7256",
    ref: "art. 14",
    ev: "Laudo/projeto ou verificação",
  },
  {
    id: 11,
    bloco: "SDBPF e documentos",
    item: "SDBPF aprovada e assinada pelo responsável legal, acessível à equipe e à VISA, com revisão mínima a cada 2 anos",
    ref: "arts. 110 e 111",
    ev: "SDBPF assinada + controle de revisões",
  },
  {
    id: 12,
    bloco: "SDBPF e documentos",
    item: "Conteúdo mínimo da SDBPF (itens I a XVII do art. 113)",
    ref: "art. 113",
    ev: "Índice da SDBPF preenchido",
  },
  {
    id: 13,
    bloco: "SDBPF e documentos",
    item: "Capacitação admissional e periódica da equipe sobre rotinas/POPs/protocolos, com registros",
    ref: "art. 114",
    ev: "Listas de presença + certificados",
  },
  {
    id: 14,
    bloco: "SDBPF e documentos",
    item: "Contratos de serviços terceirizados com licenças e qualificações",
    ref: "art. 113, IV",
    ev: "Contratos + licenças",
  },
  {
    id: 15,
    bloco: "Segurança do paciente",
    item: "PSP implantado com estratégias de gestão de risco",
    ref: "art. 118",
    ev: "PSP assinado",
  },
  {
    id: 16,
    bloco: "Segurança do paciente",
    item: "NSP constituído (obrigatório com 2+ consultórios individuais)",
    ref: "art. 117",
    ev: "Ata de constituição do NSP",
  },
  {
    id: 17,
    bloco: "Segurança do paciente",
    item: "Notificação mensal de eventos adversos até o 15º dia útil; óbito/surto em 24 h",
    ref: "arts. 119 e 120",
    ev: "Comprovantes de notificação / registro de vigilância",
  },
  {
    id: 18,
    bloco: "Segurança do paciente",
    item: "Protocolo de atendimento/encaminhamento do paciente em urgências e emergências",
    ref: "art. 116",
    ev: "Protocolo assinado",
  },
  {
    id: 19,
    bloco: "Segurança do paciente",
    item: "Protocolo de encaminhamento do profissional em acidente com perfurocortante/exposição biológica",
    ref: "art. 115",
    ev: "Protocolo assinado",
  },
  {
    id: 20,
    bloco: "Processamento de DMs",
    item: "POP de processamento com rastreabilidade (recepção à distribuição)",
    ref: "art. 113, X",
    ev: "POP assinado",
  },
  {
    id: 21,
    bloco: "Processamento de DMs",
    item: "Sem estufa e sem caixa de luz UV na esterilização",
    ref: "art. 84",
    ev: "Verificação in loco",
  },
  {
    id: 22,
    bloco: "Processamento de DMs",
    item: "Etiqueta do pacote com data, responsável pelo preparo, lote da carga e identificação dos DMs (se embalagem não transparente)",
    ref: "art. 81",
    ev: "Amostra de pacotes",
  },
  {
    id: 23,
    bloco: "Processamento de DMs",
    item: "Prazo de validade da esterilidade definido; sem validação científica, 6 meses; reprocessar se embalagem violada/molhada/suja/danificada",
    ref: "art. 82",
    ev: "POP + etiquetas",
  },
  {
    id: 24,
    bloco: "Processamento de DMs",
    item: "Monitoramento: autoclave com bomba de vácuo faz Bowie & Dick todo dia no 1º ciclo; 1 vez por semana, pacote teste com indicador biológico + integrador tipo 5 ou 6 no 1º ciclo do dia, em embalagem dupla de grau cirúrgico, no ponto de menor circulação de calor; nos demais ciclos, pacote teste com integrador tipo 5 ou 6",
    ref: "arts. 88 a 90",
    ev: "Registros de monitoramento",
  },
  {
    id: 25,
    bloco: "Processamento de DMs",
    item: "Registro de cada carga (data, lote unívoco, equipamento, resultado do pacote teste, relação dos pacotes, operador, tempo, temperatura e pressão) arquivado por 5 anos",
    ref: "arts. 91 e 92",
    ev: "Planilha/livro de ciclos",
  },
  {
    id: 26,
    bloco: "Processamento de DMs",
    item: "DMs esterilizados em local exclusivo, seco, sem sol direta, longe de sifão; proibido usar pacote violado/sujo/amassado/molhado",
    ref: "art. 102",
    ev: "Verificação in loco",
  },
  {
    id: 27,
    bloco: "Processamento de DMs",
    item: "Terceirização do processamento só com empresa regularizada na VISA e contrato formal; POP de preparo prévio feito com a empresa e bancada com cuba para limpeza prévia",
    ref: "arts. 32 e 105 a 107",
    ev: "Contrato + licença da empresa + POP de preparo prévio",
  },
  {
    id: 28,
    bloco: "Resíduos",
    item: "PGRSS elaborado conforme RDC 222/2018",
    ref: "art. 122",
    ev: "PGRSS assinado",
  },
  {
    id: 29,
    bloco: "Resíduos",
    item: "Segregação, acondicionamento e coleta interna conforme PGRSS",
    ref: "art. 122",
    ev: "Verificação in loco",
  },
  {
    id: 30,
    bloco: "Resíduos",
    item: "Empresa de coleta/destinação com licenças sanitária e ambiental + contrato",
    ref: "art. 122, §1º",
    ev: "Contratos + licenças",
  },
  {
    id: 31,
    bloco: "Resíduos",
    item: "Radiologia: revelador/fixador/película com destinação adequada",
    ref: "arts. 123 a 125",
    ev: "Comprovantes",
  },
  {
    id: 32,
    bloco: "Água, manutenção e tecnologias",
    item: "Plano de Monitoramento e Controle da Água com registros",
    ref: "art. 113, V",
    ev: "Plano + registros",
  },
  {
    id: 33,
    bloco: "Água, manutenção e tecnologias",
    item: "Controle de vetores e pragas urbanas",
    ref: "art. 113, VI",
    ev: "Contrato + laudos",
  },
  {
    id: 34,
    bloco: "Água, manutenção e tecnologias",
    item: "Plano anual de manutenção preventiva e corretiva da edificação/instalações, com registros",
    ref: "art. 113, VII",
    ev: "Plano + OSs",
  },
  {
    id: 35,
    bloco: "Água, manutenção e tecnologias",
    item: "PGTS com inventário de equipamentos e registros de manutenção/calibração",
    ref: "arts. 130 a 134",
    ev: "PGTS + inventário",
  },
  {
    id: 36,
    bloco: "RH e capacitação",
    item: "Cargos/funções, fichas funcionais, comprovação de formação e saúde ocupacional",
    ref: "art. 113, II",
    ev: "Fichas + documentos",
  },
  {
    id: 37,
    bloco: "RH e capacitação",
    item: "Plano anual de educação permanente com registros das capacitações",
    ref: "art. 113, III",
    ev: "Plano + listas de presença",
  },
  {
    id: 38,
    bloco: "Processamento de DMs",
    item: "Lote dos instrumentais registrado no prontuário do paciente a cada atendimento",
    ref: "art. 81, III e art. 113, X",
    ev: "Linha de instrumentais na evolução do prontuário (boa prática de rastreabilidade: a RDC não cita o prontuário com essas palavras)",
  },
  {
    id: 39,
    bloco: "Licenciamento e organização",
    item: "RT substituto designado (obrigatório quando há mais de um cirurgião-dentista)",
    ref: "art. 5, §1º",
    ev: "Termo de designação do substituto + CRO",
  },
  {
    id: 40,
    bloco: "Processamento de DMs",
    item: "Estrutura de processamento: bancada exclusiva com barreira de no mínimo 50 cm entre área suja e área limpa, ou sala(s) de no mínimo 4,80 m²; lavatório de mãos nunca usado no processamento",
    ref: "art. 25",
    ev: "Verificação in loco + medição",
  },
  {
    id: 41,
    bloco: "Processamento de DMs",
    item: "Se a bancada de processamento fica no consultório: nada é processado durante o atendimento",
    ref: "art. 44",
    ev: "POP + rotina da equipe",
  },
  {
    id: 42,
    bloco: "Processamento de DMs",
    item: "Limpeza manual com inspeção em lupa de no mínimo 8x; cuba ultrassônica para DM de conformação complexa",
    ref: "arts. 62 e 71",
    ev: "Lupa e cuba ultrassônica + POP",
  },
  {
    id: 43,
    bloco: "Processamento de DMs",
    item: "Sem imersão em desinfetante para esterilizar, sem saneante à base de aldeídos, sem imersão de tubete anestésico, sem detergente doméstico ou pasta abrasiva",
    ref: "arts. 54 a 56 e 66, §2º",
    ev: "Verificação in loco + saneantes regularizados na Anvisa",
  },
  {
    id: 44,
    bloco: "Processamento de DMs",
    item: "Embalagens próprias para esterilização (sem papel kraft, papel toalha, alumínio ou caixa metálica sem furos); indicador tipo 1 em todo pacote; papel grau cirúrgico selado, nunca fechado com fita zebrada",
    ref: "arts. 73, 75 e 78",
    ev: "Amostra de pacotes",
  },
  {
    id: 45,
    bloco: "Água, manutenção e tecnologias",
    item: "Água potável no equipo; mangueiras íntegras; reservatórios e mangueiras drenados e vazios ao fim do expediente",
    ref: "arts. 40 a 42",
    ev: "Rotina de fechamento + verificação in loco",
  },
  {
    id: 46,
    bloco: "Água, manutenção e tecnologias",
    item: "Incubadora de indicadores biológicos com manutenção preventiva no mínimo anual",
    ref: "art. 136",
    ev: "Ordem de serviço / certificado",
  },
  {
    id: 47,
    bloco: "RH e capacitação",
    item: "EPIs disponíveis a toda a equipe, conforme a NR-32",
    ref: "art. 108, par. único",
    ev: "Ficha de entrega de EPI",
  },
  {
    id: 48,
    bloco: "Radiologia",
    item: "Equipamento de raio-X cadastrado na vigilância sanitária local",
    ref: "art. 139",
    ev: "Comprovante de cadastro",
  },
  {
    id: 49,
    bloco: "Radiologia",
    item: "Levantamento radiométrico vigente: refazer a cada 4 anos ou quando mudar a sala ou o equipamento",
    ref: "art. 141",
    ev: "Laudo de levantamento radiométrico",
  },
  {
    id: 50,
    bloco: "Radiologia",
    item: "Vestimenta plumbífera (no mínimo 0,25 mm de chumbo, protegendo tronco, tireoide e gônadas) para cada equipamento intraoral",
    ref: "art. 144",
    ev: "Verificação in loco",
  },
  {
    id: 51,
    bloco: "Radiologia",
    item: "Programa de Proteção Radiológica implantado, com supervisor de proteção radiológica e substituto designados formalmente",
    ref: "arts. 146 e 147",
    ev: "Programa + termos de designação",
  },
];

export const BLOCOS = [...new Set(CHECKLIST_ITEMS.map((it) => it.bloco))];

/** Ordem de exibição: agrupado por bloco; `num` é a posição na tela. */
export const ORDERED = BLOCOS.flatMap((b) => CHECKLIST_ITEMS.filter((it) => it.bloco === b)).map(
  (it, i) => ({ ...it, num: i + 1 }),
);
export type OrderedItem = (typeof ORDERED)[number];

/** Item que não vale para este consultório, pelo perfil. */
export function autoNaReason(id: number, p: PracticeProfile): string | null {
  if (id === 39 && String(p.dentistas || "1") === "1")
    return "RT substituto só é exigido com mais de um cirurgião-dentista (perfil: 1 dentista).";
  if (((id >= 48 && id <= 51) || id === 31) && p.raiox === "nao")
    return "O consultório não tem raio-X (perfil).";
  if (id === 16 && String(p.consultorios || "1") === "1")
    return "NSP só é obrigatório com 2 ou mais consultórios (perfil: 1 consultório).";
  if (id === 27 && (p.processamento || "interno") === "interno")
    return "O processamento é interno, não terceirizado (perfil).";
  return null;
}

// Liminar de 13/12/2026 (1ª Vara Federal Cível do DF, ação do CFO contra a Anvisa): suspende o
// Capítulo III (arts. 13 a 42, estrutura física e equipamentos) para serviços que já funcionavam
// em 16/12/2025. Decisão provisória: os itens continuam avaliáveis, só saem da porcentagem.
export const LIMINAR =
  "liminar de 13/12/2026 da 1ª Vara Federal Cível do DF (ação do CFO contra a Anvisa)";
export const SUSPENDED_IDS = [2, 6, 7, 8, 9, 10, 40, 45];

export function effectiveStatus(id: number, answers: Answers, p: PracticeProfile) {
  if (autoNaReason(id, p)) return "na" as const;
  return answers[id] ?? null;
}

export function isSuspended(id: number, answers: Answers, p: PracticeProfile) {
  return (
    p.anterior === "sim" && SUSPENDED_IDS.includes(id) && effectiveStatus(id, answers, p) !== "na"
  );
}

export type ChecklistStats = {
  ok: number;
  bad: number;
  na: number;
  pend: number;
  susp: number;
  aplicaveis: number;
  pct: number;
};

export function checklistStats(answers: Answers, p: PracticeProfile): ChecklistStats {
  const s = { ok: 0, bad: 0, na: 0, pend: 0, susp: 0 };
  for (const it of CHECKLIST_ITEMS) {
    const st = effectiveStatus(it.id, answers, p);
    if (st === "na") s.na++;
    else if (isSuspended(it.id, answers, p)) s.susp++;
    else if (st === "ok") s.ok++;
    else if (st === "bad") s.bad++;
    else s.pend++;
  }
  const aplicaveis = CHECKLIST_ITEMS.length - s.na - s.susp;
  return { ...s, aplicaveis, pct: aplicaveis > 0 ? Math.round((s.ok / aplicaveis) * 100) : 0 };
}

export const STATUS_TEXT: Record<ChecklistStatus | "pend", string> = {
  ok: "Conforme",
  bad: "Não conforme",
  na: "Não se aplica",
  pend: "Pendente",
};
