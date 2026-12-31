import { describe, expect, it } from "vitest";
import { DEFAULT_PROCEDURE_CATALOG, type ClinicalProcedureCatalogItem } from "@/lib/procedures";
import {
  parseOdontogramVoiceInput,
  restorativeMaterialOf,
  selectRestorativeProcedureByFaceCount,
} from "@/lib/odontogram-voice";

describe("odontogram-voice — Ditado pt-BR para Dentística", () => {
  it('interpreta "dente 16 2 faces DO" com preço Particular e Convênio da tabela', () => {
    const particular = parseOdontogramVoiceInput("dente 16 2 faces DO", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
      patientInsurance: "PARTICULAR",
    });

    expect(particular.kind).toBe("entries");
    if (particular.kind !== "entries") return;
    expect(particular.entries).toHaveLength(1);
    expect(particular.entries[0]).toMatchObject({
      toothNumber: 16,
      surfaces: ["D", "O"],
      declaredFaceCount: 2,
      catalogItemId: "proc-restauracao-resina-2f",
      procedureName: "Restauração em Resina Composta (2 Faces)",
      status: "planned",
      cost: 290,
    });
    expect(particular.entries[0].warning).toBeUndefined();

    const convenio = parseOdontogramVoiceInput("dente 16 2 faces DO", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
      patientInsurance: "UNIMED",
    });
    expect(convenio.kind).toBe("entries");
    if (convenio.kind !== "entries") return;
    expect(convenio.entries[0].cost).toBe(145);
  });

  it("reconhece variações fonéticas pt-BR comuns do SpeechRecognition", () => {
    const cases = [
      "dente 16 duas faces de o",
      "dente 16 2 faces d o",
      "dente dezesseis 2 faces distal e oclusal",
      "dente um seis DO",
      "dente 16 disto-oclusal",
    ];

    for (const phrase of cases) {
      const result = parseOdontogramVoiceInput(phrase, {
        catalog: DEFAULT_PROCEDURE_CATALOG,
      });
      expect(result.kind, `Falha para: ${phrase}`).toBe("entries");
      if (result.kind !== "entries") continue;
      expect(result.entries[0].toothNumber, phrase).toBe(16);
      expect(result.entries[0].surfaces, phrase).toEqual(["D", "O"]);
      expect(result.entries[0].catalogItemId, phrase).toBe("proc-restauracao-resina-2f");
    }
  });

  it("reconhece 1 face com normalização P->L e I->O", () => {
    const oclusal = parseOdontogramVoiceInput("dente 46 oclusal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(oclusal.kind).toBe("entries");
    if (oclusal.kind === "entries") {
      expect(oclusal.entries[0]).toMatchObject({
        toothNumber: 46,
        surfaces: ["O"],
        catalogItemId: "proc-restauracao-resina-1f",
        cost: 230,
      });
    }

    const vestibular = parseOdontogramVoiceInput("dente 11 vestibular", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(vestibular.kind).toBe("entries");
    if (vestibular.kind === "entries") {
      expect(vestibular.entries[0].surfaces).toEqual(["V"]);
    }

    const palatina = parseOdontogramVoiceInput("dente 22 palatina", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(palatina.kind).toBe("entries");
    if (palatina.kind === "entries") {
      expect(palatina.entries[0].surfaces).toEqual(["L"]);
    }

    const incisal = parseOdontogramVoiceInput("dente 31 incisal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(incisal.kind).toBe("entries");
    if (incisal.kind === "entries") {
      expect(incisal.entries[0].surfaces).toEqual(["O"]);
    }
  });

  it("reconhece restaurações de 3+ faces (MOD / modo / mesio ocluso distal)", () => {
    const mod = parseOdontogramVoiceInput("dente 36 3 faces MOD", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(mod.kind).toBe("entries");
    if (mod.kind === "entries") {
      expect(mod.entries[0]).toMatchObject({
        toothNumber: 36,
        surfaces: ["M", "O", "D"],
        catalogItemId: "proc-restauracao-resina-3f",
        cost: 360,
      });
    }

    const modo = parseOdontogramVoiceInput("dente 36 faces modo", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(modo.kind).toBe("entries");
    if (modo.kind === "entries") {
      expect(modo.entries[0].surfaces).toEqual(["M", "O", "D"]);
      expect(modo.entries[0].catalogItemId).toBe("proc-restauracao-resina-3f");
    }

    const extenso = parseOdontogramVoiceInput("dente 16 mesio ocluso distal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(extenso.kind).toBe("entries");
    if (extenso.kind === "entries") {
      expect(extenso.entries[0].surfaces).toEqual(["M", "O", "D"]);
      expect(extenso.entries[0].catalogItemId).toBe("proc-restauracao-resina-3f");
    }
  });

  it("segmenta múltiplos dentes ditados na mesma frase", () => {
    const res = parseOdontogramVoiceInput("dente 16 2 faces DO, dente 24 1 face O", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });

    expect(res.kind).toBe("entries");
    if (res.kind !== "entries") return;
    expect(res.entries).toHaveLength(2);
    expect(res.entries[0]).toMatchObject({
      toothNumber: 16,
      surfaces: ["D", "O"],
      catalogItemId: "proc-restauracao-resina-2f",
    });
    expect(res.entries[1]).toMatchObject({
      toothNumber: 24,
      surfaces: ["O"],
      catalogItemId: "proc-restauracao-resina-1f",
    });
  });

  it('evita falso positivo com a preposição "do" em "cárie do dente 16 oclusal"', () => {
    const res = parseOdontogramVoiceInput("cárie do dente 16 oclusal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });

    expect(res.kind).toBe("entries");
    if (res.kind !== "entries") return;
    expect(res.entries[0].toothNumber).toBe(16);
    expect(res.entries[0].surfaces).toEqual(["O"]);
    expect(res.entries[0].catalogItemId).toBe("proc-restauracao-resina-1f");
    expect(res.entries[0].notes).toBe("Cárie");
  });

  it("emite warning quando a quantidade de faces falada diverge das faces detectadas", () => {
    const res = parseOdontogramVoiceInput("dente 16 2 faces O", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });

    expect(res.kind).toBe("entries");
    if (res.kind !== "entries") return;
    expect(res.entries[0].surfaces).toEqual(["O"]);
    expect(res.entries[0].declaredFaceCount).toBe(2);
    expect(res.entries[0].warning).toBeTruthy();
  });

  it("seleciona a restauração em ionômero pela quantidade de faces e mantém o material", () => {
    const pick = (phrase: string) => {
      const res = parseOdontogramVoiceInput(phrase, { catalog: DEFAULT_PROCEDURE_CATALOG });
      return res.kind === "entries"
        ? res.entries.map((e) => [e.toothNumber, e.catalogItemId, e.surfaces.join("")])
        : res.kind;
    };
    expect(pick("dente 36 restauração em ionômero oclusal")).toEqual([
      [36, "proc-restauracao-ionomero-1f", "O"],
    ]);
    expect(pick("dente 75 restauração de ionômero de vidro mesial e oclusal")).toEqual([
      [75, "proc-restauracao-ionomero-2f", "MO"],
    ]);
    expect(pick("dente 46 restauração em CIV 3 faces MOD")).toEqual([
      [46, "proc-restauracao-ionomero-3f", "MOD"],
    ]);
    expect(pick("dente 36 curativo de ionômero oclusal")).toEqual([[36, "proc-curativo-civ", "O"]]);

    const { item } = selectRestorativeProcedureByFaceCount(
      DEFAULT_PROCEDURE_CATALOG,
      2,
      null,
      restorativeMaterialOf("proc-restauracao-ionomero-1f"),
    );
    expect(item?.id).toBe("proc-restauracao-ionomero-2f");
  });

  it("seleciona outros procedimentos da tabela (faceta, selante, curativo, ausente, extrações, canal por anatomia, coroa)", () => {
    const faceta = parseOdontogramVoiceInput("dente 11 faceta vestibular", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(faceta.kind === "entries" && faceta.entries[0].catalogItemId).toBe("proc-faceta-resina");

    const selante = parseOdontogramVoiceInput("dente 55 selante oclusal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(selante.kind === "entries" && selante.entries[0].toothNumber).toBe(55);
    expect(selante.kind === "entries" && selante.entries[0].catalogItemId).toBe(
      "proc-selante-preventivo",
    );

    const curativo = parseOdontogramVoiceInput("dente 36 curativo oclusal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(curativo.kind === "entries" && curativo.entries[0].catalogItemId).toBe(
      "proc-curativo-civ",
    );

    const ausente = parseOdontogramVoiceInput("dente 18 ausente", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(ausente.kind === "entries" && ausente.entries[0]).toMatchObject({
      catalogItemId: "proc-dente-ausente",
      status: "completed",
    });

    const exoSiso = parseOdontogramVoiceInput("dente 48 extração siso", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(exoSiso.kind === "entries" && exoSiso.entries[0].catalogItemId).toBe(
      "proc-exodontia-siso",
    );

    const exoDeciduo = parseOdontogramVoiceInput("dente 65 extração", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(exoDeciduo.kind === "entries" && exoDeciduo.entries[0].catalogItemId).toBe(
      "proc-exodontia-deciduo",
    );

    const canalUni = parseOdontogramVoiceInput("dente 11 canal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(canalUni.kind === "entries" && canalUni.entries[0].catalogItemId).toBe(
      "proc-endo-unirradicular",
    );

    const canalBi = parseOdontogramVoiceInput("dente 14 canal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(canalBi.kind === "entries" && canalBi.entries[0].catalogItemId).toBe(
      "proc-endo-birradicular",
    );

    const canalMulti = parseOdontogramVoiceInput("dente 26 canal", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(canalMulti.kind === "entries" && canalMulti.entries[0].catalogItemId).toBe(
      "proc-endo-multirradicular",
    );

    const coroa = parseOdontogramVoiceInput("dente 21 coroa", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(coroa.kind === "entries" && coroa.entries[0].catalogItemId).toBe("proc-coroa-total");
  });

  it("reconhece status falado e achados clínicos nas notas", () => {
    const res = parseOdontogramVoiceInput("dente 16 troca de restauração fratura DO concluído", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });

    expect(res.kind).toBe("entries");
    if (res.kind !== "entries") return;
    expect(res.entries[0].status).toBe("completed");
    expect(res.entries[0].notes).toContain("Troca de restauração");
    expect(res.entries[0].notes).toContain("Fratura");

    const inProg = parseOdontogramVoiceInput("dente 26 carie MO em andamento", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(inProg.kind === "entries" && inProg.entries[0].status).toBe("in_progress");
  });

  it("reconhece comandos de controle por voz", () => {
    expect(
      parseOdontogramVoiceInput("desfazer", { catalog: DEFAULT_PROCEDURE_CATALOG }),
    ).toMatchObject({ kind: "control", action: "undo" });
    expect(
      parseOdontogramVoiceInput("salvar tudo", { catalog: DEFAULT_PROCEDURE_CATALOG }),
    ).toMatchObject({ kind: "control", action: "save_all" });
    expect(
      parseOdontogramVoiceInput("limpar", { catalog: DEFAULT_PROCEDURE_CATALOG }),
    ).toMatchObject({ kind: "control", action: "clear" });
    expect(
      parseOdontogramVoiceInput("parar", { catalog: DEFAULT_PROCEDURE_CATALOG }),
    ).toMatchObject({ kind: "control", action: "stop" });
  });

  it("rejeita números de dentes FDI inválidos", () => {
    for (const invalid of ["dente 19 DO", "dente 20 O", "dente 99 MO"]) {
      const res = parseOdontogramVoiceInput(invalid, {
        catalog: DEFAULT_PROCEDURE_CATALOG,
      });
      expect(res.kind, invalid).toBe("unrecognized");
    }
  });

  it("respeita preços e nomes customizados do catálogo da clínica", () => {
    const customCatalog: ClinicalProcedureCatalogItem[] = DEFAULT_PROCEDURE_CATALOG.map((item) =>
      item.id === "proc-restauracao-resina-2f"
        ? {
            ...item,
            name: "Resina Estética Clínica (2 Faces)",
            defaultPriceParticular: 350,
            defaultPriceConvenio: 195,
          }
        : item,
    );

    const res = parseOdontogramVoiceInput("dente 16 2 faces DO", {
      catalog: customCatalog,
      patientInsurance: "PARTICULAR",
    });

    expect(res.kind).toBe("entries");
    if (res.kind !== "entries") return;
    expect(res.entries[0].procedureName).toBe("Resina Estética Clínica (2 Faces)");
    expect(res.entries[0].cost).toBe(350);

    const helper = selectRestorativeProcedureByFaceCount(customCatalog, 2, "CONVENIO");
    expect(helper.cost).toBe(195);
  });

  it("reconhece raspagem supragengival, subgengival e com região ou dente explícito", () => {
    for (const phrase of ["raspagem", "raspagem supragengival", "tartarectomia"]) {
      const res = parseOdontogramVoiceInput(phrase, { catalog: DEFAULT_PROCEDURE_CATALOG });
      expect(res.kind, phrase).toBe("entries");
      if (res.kind !== "entries") continue;
      expect(res.entries[0]).toMatchObject({
        catalogItemId: "proc-raspagem-supra",
        toothNumber: 0,
        surfaces: [],
        cost: 260,
      });
      expect(res.entries[0].warning).toBeUndefined();
    }

    for (const phrase of ["raspagem subgengival", "alisamento radicular"]) {
      const res = parseOdontogramVoiceInput(phrase, { catalog: DEFAULT_PROCEDURE_CATALOG });
      expect(res.kind, phrase).toBe("entries");
      if (res.kind !== "entries") continue;
      expect(res.entries[0]).toMatchObject({
        catalogItemId: "proc-raspagem-sub",
        toothNumber: 4,
        surfaces: [],
        cost: 320,
      });
      expect(res.entries[0].warning).toBeUndefined();
    }

    const arcadaInf = parseOdontogramVoiceInput("raspagem arcada inferior", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(arcadaInf.kind === "entries" && arcadaInf.entries[0]).toMatchObject({
      catalogItemId: "proc-raspagem-supra",
      toothNumber: 2,
      surfaces: [],
    });

    const dente31 = parseOdontogramVoiceInput("raspagem dente 31", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(dente31.kind === "entries" && dente31.entries[0]).toMatchObject({
      catalogItemId: "proc-raspagem-supra",
      toothNumber: 31,
      surfaces: [],
    });
  });

  it("reconhece todas as categorias da tabela sem exigir número de dente", () => {
    const expectations: Array<{ phrase: string; id: string; toothNumber: number }> = [
      { phrase: "profilaxia", id: "proc-profilaxia-atf", toothNumber: 0 },
      { phrase: "limpeza", id: "proc-profilaxia-atf", toothNumber: 0 },
      { phrase: "avaliação clínica", id: "proc-avaliacao-inicial", toothNumber: 0 },
      { phrase: "clareamento", id: "proc-clareamento-combinado", toothNumber: 0 },
      { phrase: "clareamento de consultório", id: "proc-clareamento-consultorio", toothNumber: 0 },
      { phrase: "gengivoplastia", id: "proc-gengivoplastia", toothNumber: 1 },
      { phrase: "prótese total inferior", id: "proc-protese-total", toothNumber: 2 },
      { phrase: "dentflex", id: "proc-protese-dentflex", toothNumber: 1 },
      { phrase: "ppr", id: "proc-protese-ppr", toothNumber: 2 },
      { phrase: "placa miorrelaxante", id: "proc-placa-miorrelaxante", toothNumber: 1 },
      { phrase: "esthetic aligner", id: "proc-aligner-manutencao", toothNumber: 0 },
      { phrase: "setup 3d", id: "proc-aligner-setup", toothNumber: 0 },
      { phrase: "manutenção ortodôntica", id: "proc-manutencao-orto", toothNumber: 0 },
      { phrase: "botox", id: "proc-hof-toxina", toothNumber: 3 },
      { phrase: "toxina botulínica", id: "proc-hof-toxina", toothNumber: 3 },
      { phrase: "fios pdo", id: "proc-hof-fios-pdo", toothNumber: 3 },
      { phrase: "preenchimento ácido hialurônico", id: "proc-hof-preenchimento", toothNumber: 3 },
      { phrase: "odontopediatria", id: "proc-pediatria-prevencao", toothNumber: 0 },
      { phrase: "profilaxia infantil", id: "proc-pediatria-prevencao", toothNumber: 0 },
      { phrase: "laserterapia", id: "proc-laserterapia-sessao", toothNumber: 0 },
      { phrase: "radiografia periapical dente 16", id: "proc-rx-periapical", toothNumber: 16 },
    ];

    for (const { phrase, id, toothNumber } of expectations) {
      const res = parseOdontogramVoiceInput(phrase, { catalog: DEFAULT_PROCEDURE_CATALOG });
      expect(res.kind, `Falha para: ${phrase}`).toBe("entries");
      if (res.kind !== "entries") continue;
      expect(res.entries[0].catalogItemId, phrase).toBe(id);
      expect(res.entries[0].toothNumber, phrase).toBe(toothNumber);
      expect(res.entries[0].surfaces, phrase).toEqual([]);
      expect(res.entries[0].warning, phrase).toBeUndefined();
    }
  });

  it("reconhece procedimentos customizados adicionados na tabela pela clínica", () => {
    const customCatalog: ClinicalProcedureCatalogItem[] = [
      {
        id: "proc-custom-bichectomia",
        code: "CUST-01",
        name: "Bichectomia Bilateral",
        category: "Cirurgia & Exodontia",
        defaultTargetType: "face",
        requiresSurfaces: false,
        defaultPriceParticular: 2200,
        defaultPriceConvenio: 1800,
        defaultStatus: "planned",
        evolutionTemplate: "Bichectomia realizada.",
        isCustom: true,
      },
      {
        id: "proc-custom-pino",
        code: "CUST-02",
        name: "Pino de Fibra de Vidro",
        category: "Prótese & Reabilitação",
        defaultTargetType: "tooth",
        requiresSurfaces: false,
        defaultPriceParticular: 450,
        defaultPriceConvenio: 280,
        defaultStatus: "planned",
        evolutionTemplate: "Cimentação de pino de fibra de vidro.",
        isCustom: true,
      },
      {
        id: "proc-custom-ultrassom",
        code: "CUST-03",
        name: "Raspagem com Ultrassom",
        category: "Periodontia",
        defaultTargetType: "mouth",
        requiresSurfaces: false,
        defaultPriceParticular: 310,
        defaultPriceConvenio: 170,
        defaultStatus: "planned",
        evolutionTemplate: "Raspagem ultrassônica.",
        isCustom: true,
      },
      ...DEFAULT_PROCEDURE_CATALOG,
    ];

    const bichec = parseOdontogramVoiceInput("bichectomia", { catalog: customCatalog });
    expect(bichec.kind === "entries" && bichec.entries[0]).toMatchObject({
      catalogItemId: "proc-custom-bichectomia",
      toothNumber: 3,
      cost: 2200,
    });

    const pino = parseOdontogramVoiceInput("dente 21 pino de fibra de vidro", {
      catalog: customCatalog,
    });
    expect(pino.kind === "entries" && pino.entries[0]).toMatchObject({
      catalogItemId: "proc-custom-pino",
      toothNumber: 21,
      cost: 450,
    });

    const raspUltra = parseOdontogramVoiceInput("raspagem com ultrassom", {
      catalog: customCatalog,
    });
    expect(raspUltra.kind === "entries" && raspUltra.entries[0]).toMatchObject({
      catalogItemId: "proc-custom-ultrassom",
      toothNumber: 0,
      cost: 310,
    });
  });

  it("segmenta múltiplos procedimentos mistos na mesma fala (região + dente)", () => {
    const res1 = parseOdontogramVoiceInput(
      "raspagem supragengival, dente 16 2 faces DO, clareamento",
      {
        catalog: DEFAULT_PROCEDURE_CATALOG,
      },
    );
    expect(res1.kind).toBe("entries");
    if (res1.kind === "entries") {
      expect(res1.entries.map((e) => [e.catalogItemId, e.toothNumber, e.surfaces])).toEqual([
        ["proc-raspagem-supra", 0, []],
        ["proc-restauracao-resina-2f", 16, ["D", "O"]],
        ["proc-clareamento-combinado", 0, []],
      ]);
    }

    const res2 = parseOdontogramVoiceInput("profilaxia e dente 24 cárie MO", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(res2.kind).toBe("entries");
    if (res2.kind === "entries") {
      expect(res2.entries.map((e) => [e.catalogItemId, e.toothNumber, e.surfaces])).toEqual([
        ["proc-profilaxia-atf", 0, []],
        ["proc-restauracao-resina-2f", 24, ["M", "O"]],
      ]);
    }

    const res3 = parseOdontogramVoiceInput("dente 16 DO e raspagem", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(res3.kind).toBe("entries");
    if (res3.kind === "entries") {
      expect(res3.entries.map((e) => [e.catalogItemId, e.toothNumber, e.surfaces])).toEqual([
        ["proc-restauracao-resina-2f", 16, ["D", "O"]],
        ["proc-raspagem-supra", 0, []],
      ]);
    }
  });

  it('suporta defaultStatusOverride "planned" no Plano de Tratamento respeitando "concluído"', () => {
    const planned = parseOdontogramVoiceInput("raspagem", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
      defaultStatusOverride: "planned",
    });
    expect(planned.kind === "entries" && planned.entries[0].status).toBe("planned");

    const completed = parseOdontogramVoiceInput("raspagem concluída", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
      defaultStatusOverride: "planned",
    });
    expect(completed.kind === "entries" && completed.entries[0].status).toBe("completed");
  });

  it("ignora dosagens clínicas como '50 unidades' sem confundir com dente inválido", () => {
    const botox = parseOdontogramVoiceInput("botox 50 unidades", {
      catalog: DEFAULT_PROCEDURE_CATALOG,
    });
    expect(botox.kind).toBe("entries");
    if (botox.kind !== "entries") return;
    expect(botox.entries[0]).toMatchObject({
      catalogItemId: "proc-hof-toxina",
      toothNumber: 3,
      surfaces: [],
    });
    expect(botox.ignoredSegments).toEqual([]);
  });
});
