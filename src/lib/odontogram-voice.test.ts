import { describe, expect, it } from "vitest";
import { DEFAULT_PROCEDURE_CATALOG, type ClinicalProcedureCatalogItem } from "@/lib/procedures";
import {
  parseOdontogramVoiceInput,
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
});
