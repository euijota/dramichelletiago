import { describe, expect, it } from "vitest";
import {
  DOC_TEMPLATES,
  customDocKey,
  docStatus,
  draftSkeleton,
  formatDateBR,
  nextVersion,
  attachmentType,
  storagePath,
  type PracticeDocument,
} from "./practice-documents";

const v = (over: Partial<PracticeDocument>): PracticeDocument => ({
  id: "x",
  doc_key: "pgrss",
  title: "PGRSS",
  version: 1,
  content: "",
  file_path: null,
  file_name: null,
  approved_by: null,
  approved_on: null,
  review_due: null,
  created_at: "",
  updated_at: "",
  ...over,
});
const approved = (version: number, on: string, due: string) =>
  v({ version, approved_by: "Dra. Fulana", approved_on: on, review_due: due });

describe("situação do documento", () => {
  it("sem versão é pendente; só com rascunho, em rascunho", () => {
    expect(docStatus([], "2026-12-17")).toBe("pendente");
    expect(docStatus([v({})], "2026-12-17")).toBe("rascunho");
  });

  it("vale a última versão aprovada, não o rascunho", () => {
    const vs = [
      approved(1, "2024-01-10", "2026-01-10"),
      approved(2, "2026-06-01", "2028-06-01"),
      v({ version: 3 }),
    ];
    expect(docStatus(vs, "2026-12-17")).toBe("em_dia");
  });

  it("avisa 60 dias antes e marca vencido depois da data", () => {
    const vs = [approved(1, "2025-02-15", "2027-02-15")];
    expect(docStatus(vs, "2026-12-16")).toBe("em_dia"); // 61 dias
    expect(docStatus(vs, "2026-12-17")).toBe("revisar"); // 60 dias
    expect(docStatus(vs, "2027-02-15")).toBe("revisar");
    expect(docStatus(vs, "2027-02-16")).toBe("vencido");
  });
});

describe("versões e nomes", () => {
  it("próxima versão segue a maior, com rascunho incluído", () => {
    expect(nextVersion([])).toBe(1);
    expect(nextVersion([approved(1, "2025-01-01", "2027-01-01"), v({ version: 2 })])).toBe(3);
  });

  it("documento extra ganha chave válida no banco", () => {
    expect(customDocKey("Alvará de Funcionamento 2026")).toBe("outro-alvara-de-funcionamento-2026");
    expect(customDocKey("!!!")).toBe("outro-documento");
    for (const k of [...DOC_TEMPLATES.map((t) => t.key), customDocKey("Licença sanitária")])
      expect(k).toMatch(/^[a-z0-9_-]{1,60}$/);
  });

  it("data com ano", () => {
    expect(formatDateBR("2028-12-10")).toBe("10/12/2028");
  });

  it("arquivo vai para o bucket sem o nome original", () => {
    expect(storagePath("pgrss", "PGRSS assinado (final).PDF", "abc")).toBe("pgrss/abc.pdf");
    expect(storagePath("pgrss", "sem-extensao", "abc")).toBe("pgrss/abc");
  });

  it("tipo do anexo vem da extensão quando o navegador não informa", () => {
    expect(attachmentType("foto.HEIC", "")).toBe("image/heic");
    expect(attachmentType("doc.pdf", "application/pdf")).toBe("application/pdf");
    expect(attachmentType("planilha.xlsx", "")).toBe("application/octet-stream");
  });

  it("rascunho começa com as seções do roteiro", () => {
    const t = DOC_TEMPLATES.find((d) => d.key === "urgencia")!;
    expect(draftSkeleton(t)).toContain("## Kit de emergência");
    expect(new Set(DOC_TEMPLATES.map((d) => d.key)).size).toBe(DOC_TEMPLATES.length);
  });
});
