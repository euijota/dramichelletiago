import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(import.meta.dirname, "..", file), "utf8");
const css = read("site.css");
const token = (key: string) =>
  new RegExp(`--${key}:\\s*(#[0-9a-f]{6});`, "i").exec(css)?.[1].toUpperCase();
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) =>
  (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

describe("manual de identidade visual", () => {
  it("define os tons oficiais exatos e contraste do CTA", () => {
    expect(token("wine-700")).toBe("#772031");
    expect(token("wine-900")).toBe("#4F1F27");
    expect(token("porcelain")).toBe("#F6F1EA");
    expect(token("rose-400")).toBe("#C08A7A");
    expect(token("gold")).toBe("#CBB88A");
    expect(token("ink")).toBe("#2B2426");
    expect(token("clay")).toBe("#A65A48");
    expect(contrast(token("clay")!, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.btn-wine\s*\{[^}]*background: var\(--clay\)/);
    expect(contrast(token("ink-soft")!, token("porcelain")!)).toBeGreaterThanOrEqual(4.5);
  });
  it("usa alternativa OFL à Futura local, sem novo provedor", () => {
    expect(css).toMatch(/--sans: "Jost Brand"/);
    expect(css).toContain("Jost-Variable.ttf");
    expect(read("routes/__root.tsx")).toContain("Jost-Variable.ttf?url");
  });
  it("referencia a marca oficial e ícones do kit sem recriá-los", () => {
    expect(read("components/SiteHeader.tsx")).toContain("brand/logo-vinho.svg");
    expect(read("components/SiteFooter.tsx")).toContain("brand/logo-vinho.svg");
    expect(read("components/Logo.tsx")).toContain("brand/dente-vinho.svg");
    const contact = read("components/site.tsx");
    for (const icon of ["instagram", "whatsapp", "endereco"]) {
      expect(contact).toContain(`brand/${icon}-vinho.svg`);
    }
    expect(read("routes/index.tsx")).toContain("brand/logo-ouro-rose.svg");
  });
  it("não declara especialidade sem comprovação", () => {
    expect(read("routes/__root.tsx")).not.toMatch(/especialista/i);
  });
});

describe("topo da home", () => {
  it("oferece contato no cabeçalho público, sem inserir atalho nos formulários", () => {
    const header = read("components/SiteHeader.tsx");
    expect(header).toContain("WHATSAPP_QUESTION_URL");
    expect(header).toContain('aria-label="Tirar dúvida no WhatsApp"');
    expect(header).toContain("brand/whatsapp-vinho.svg");
    expect(header).toContain("showContact");
    expect(read("routes/agendar.tsx")).toContain("<SiteHeader showContact={false} />");
    expect(read("routes/anamnese.tsx")).toContain("<SiteHeader showContact={false} />");
  });
  it("mantém os dois CTAs da home compactos, com o destino de dúvidas explícito", () => {
    expect(read("routes/index.tsx")).toContain('className="hero-ctas hero-actions"');
    expect(read("routes/index.tsx")).toContain("<WhatsAppLink compact />");
    expect(read("components/site.tsx")).toContain(
      'compact ? "Tirar dúvida" : "Tirar dúvida no WhatsApp"',
    );
    expect(css).toMatch(
      /\.hero-actions\s*\{[^}]*grid-template-columns: minmax\(0, 1\.1fr\) minmax\(0, 1fr\)/,
    );
  });
});

describe("refinamento do conteúdo público", () => {
  const home = read("routes/index.tsx");
  it("remove a repetição do selo e conserva apenas a marca no cabeçalho", () => {
    expect(home).toContain("Explicação de cada etapa");
    expect(home).not.toContain("Avaliação cuidadosa, sem pressa");
    expect(home).toContain("showBadge={false}");
  });
  it("marca cada seção para a navegação e adapta a orientação ao dispositivo", () => {
    expect(home).toContain('data-home-section="/tratamentos"');
    expect(home).toContain('data-home-section="/sobre"');
    expect(home).toContain('data-home-section="/contato"');
    expect(home).toContain("Escolha um tratamento para saber mais");
    expect(home).toContain("Toque em um item para saber mais");
  });
  it("mantém os CTAs no card e o rodapé compacto apenas na home", () => {
    expect(home).toContain('className="hero-ctas contact-actions"');
    expect(home).toContain("<SiteFooter compact />");
    expect(read("routes/agendar.tsx")).toContain("<SiteFooter />");
  });
});
