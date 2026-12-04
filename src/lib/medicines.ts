/**
 * Lista de medicamentos da receita, com posologia padrão aprovada pela Dra. Michelle
 * (2026-12-04). Escolher um nome no campo da receita preenche a posologia; os dois
 * continuam editáveis antes de gerar o PDF.
 */
export const MEDICINE_CATALOG: { group: string; name: string; instructions: string }[] = [
  // Antibióticos
  {
    group: "Antibiótico",
    name: "Amoxicilina 500mg (1 cx)",
    instructions: "Tomar 01 cápsula de 08/08h, durante 7 dias.",
  },
  {
    group: "Antibiótico",
    name: "Amoxicilina 875mg + Clavulanato 125mg (1 cx)",
    instructions: "Tomar 01 comprimido de 12/12h, durante 7 dias.",
  },
  {
    group: "Antibiótico",
    name: "Azitromicina 500mg (1 cx)",
    instructions: "Tomar 01 comprimido ao dia, durante 3 dias.",
  },
  {
    group: "Antibiótico",
    name: "Clindamicina 300mg (1 cx)",
    instructions: "Tomar 01 cápsula de 08/08h, durante 7 dias.",
  },
  {
    group: "Antibiótico",
    name: "Metronidazol 400mg (1 cx)",
    instructions: "Tomar 01 comprimido de 08/08h, durante 7 dias.",
  },
  {
    group: "Antibiótico",
    name: "Amoxicilina 500mg — profilaxia (4 cápsulas)",
    instructions: "Tomar 04 cápsulas (2 g) 1 hora antes do procedimento.",
  },
  // Analgésicos
  {
    group: "Analgésico",
    name: "Dipirona 500mg (1 cx)",
    instructions: "Tomar 01 comprimido de 06/06h em caso de dor.",
  },
  {
    group: "Analgésico",
    name: "Dipirona 1g (1 cx)",
    instructions: "Tomar 01 comprimido de 06/06h em caso de dor.",
  },
  {
    group: "Analgésico",
    name: "Paracetamol 500mg (1 cx)",
    instructions:
      "Tomar 01 comprimido de 06/06h durante o 1º dia; se persistir a dor, manter por mais 2 dias.",
  },
  {
    group: "Analgésico",
    name: "Paracetamol 750mg (1 cx)",
    instructions: "Tomar 01 comprimido de 06/06h em caso de dor.",
  },
  // Anti-inflamatórios e corticoide
  {
    group: "Anti-inflamatório",
    name: "Ibuprofeno 600mg (1 cx)",
    instructions: "Tomar 01 comprimido de 08/08h por 3 a 5 dias.",
  },
  {
    group: "Anti-inflamatório",
    name: "Nimesulida 100mg (1 cx)",
    instructions: "Tomar 01 comprimido de 12/12h, durante 5 dias.",
  },
  {
    group: "Anti-inflamatório",
    name: "Diclofenaco Potássico 50mg (1 cx)",
    instructions: "Tomar 01 comprimido de 08/08h, durante 3 dias.",
  },
  {
    group: "Anti-inflamatório",
    name: "Cetorolaco 10mg sublingual (1 cx)",
    instructions: "Colocar 01 comprimido sob a língua de 08/08h, por até 5 dias.",
  },
  {
    group: "Corticoide",
    name: "Dexametasona 4mg",
    instructions: "Tomar 01 comprimido 1 hora antes do procedimento (dose única).",
  },
  // Ansiolítico
  {
    group: "Ansiolítico",
    name: "Ansitec 05mg (1 cx / 30 comp)",
    instructions: "Tomar 01 comprimido 30 minutos antes de dormir ou antes do procedimento.",
  },
  // Infantil
  {
    group: "Infantil",
    name: "Paracetamol 200mg/mL (Gotas - 1 frasco)",
    instructions: "Administrar 1 gota por kg de peso corporal de 06/06h em caso de dor ou febre.",
  },
  {
    group: "Infantil",
    name: "Ibuprofeno 100mg/mL (Gotas - 1 frasco)",
    instructions: "Administrar 1 gota por kg de peso corporal de 08/08h durante 3 dias.",
  },
  // Uso externo
  {
    group: "Uso externo",
    name: "Digluconato de Clorexidina 0,12% (1 frasco)",
    instructions: "Bochechar 15 mL por 1 minuto, 2x ao dia, durante 7 dias. Não engolir.",
  },
  {
    group: "Uso externo",
    name: "Triancinolona Acetonida — Omcilon-A Orabase (1 bisnaga)",
    instructions: "Aplicar fina camada sobre a lesão 3x ao dia, após as refeições, durante 5 dias.",
  },
  {
    group: "Uso externo",
    name: "Aciclovir Creme 5% (1 bisnaga)",
    instructions: "Aplicar sobre a lesão 5x ao dia, durante 5 dias.",
  },
];

/** Posologia padrão do medicamento escolhido na lista (nome exato), ou undefined. */
export function catalogInstructions(name: string): string | undefined {
  return MEDICINE_CATALOG.find((m) => m.name === name.trim())?.instructions;
}
