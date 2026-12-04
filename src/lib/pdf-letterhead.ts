import type { jsPDF } from "jspdf";
import { CLINIC } from "@/lib/clinic";
import headerUrl from "@/assets/letterhead-header.png";
import footerUrl from "@/assets/letterhead-footer.png";
import jostRegularUrl from "@/assets/fonts/Jost-Regular.ttf";
import jostBoldUrl from "@/assets/fonts/Jost-Bold.ttf";

/** Vinho do timbrado oficial da Dra. (modelo do Canva). */
export const LETTERHEAD_COLOR: [number, number, number] = [149, 69, 77];
/** Faixa livre da página A4 (mm): o conteúdo fica entre o topo e o rodapé do timbrado. */
export const LETTERHEAD_TOP = 44;
export const LETTERHEAD_BOTTOM = 240;

// Posições (mm) recortadas do modelo do Canva; o rodapé mantém a mesma margem inferior.
const HEADER = { x: 31.4, y: 8.6, w: 141.2, h: 29 };
const FOOTER = { x: 14.7, y: 248.3, w: 179.9, h: 28.1 };

const cache = new Map<string, Promise<string | null>>();

function loadAsset(url: string): Promise<string | null> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => {
        cache.delete(url); // tenta de novo no próximo documento
        return null;
      });
    cache.set(url, p);
  }
  return p;
}

/**
 * Registra a Jost (alternativa livre à Futura do timbrado, licença OFL) no documento e a
 * deixa como fonte atual. Devolve o nome a usar em setFont/autoTable; sem rede, "helvetica".
 */
export async function setupPdfFont(doc: jsPDF): Promise<string> {
  const [regular, bold] = await Promise.all([loadAsset(jostRegularUrl), loadAsset(jostBoldUrl)]);
  if (!regular || !bold) return "helvetica";
  doc.addFileToVFS("Jost-Regular.ttf", regular.slice(regular.indexOf(",") + 1));
  doc.addFileToVFS("Jost-Bold.ttf", bold.slice(bold.indexOf(",") + 1));
  doc.addFont("Jost-Regular.ttf", "Jost", "normal");
  doc.addFont("Jost-Bold.ttf", "Jost", "bold");
  doc.setFont("Jost", "normal");
  return "Jost";
}

/**
 * Aplica o papel timbrado (cabeçalho e rodapé do modelo do Canva) em todas as páginas.
 * Chame depois de montar o conteúdo, que deve ficar entre LETTERHEAD_TOP e LETTERHEAD_BOTTOM.
 * Sem as imagens (ex.: rede fora), cai para o nome em texto.
 */
export async function drawLetterhead(doc: jsPDF): Promise<void> {
  const [header, footer] = await Promise.all([loadAsset(headerUrl), loadAsset(footerUrl)]);
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    // "FAST" comprime o PNG; o alias faz a imagem ser embutida uma vez só no arquivo.
    if (header) {
      doc.addImage(header, "PNG", HEADER.x, HEADER.y, HEADER.w, HEADER.h, "lh-header", "FAST");
    } else {
      doc.setFont(doc.getFont().fontName, "bold");
      doc.setFontSize(16);
      doc.setTextColor(...LETTERHEAD_COLOR);
      doc.text(CLINIC.name, 105, 24, { align: "center" });
    }
    if (footer) {
      doc.addImage(footer, "PNG", FOOTER.x, FOOTER.y, FOOTER.w, FOOTER.h, "lh-footer", "FAST");
    } else {
      doc.setFont(doc.getFont().fontName, "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...LETTERHEAD_COLOR);
      doc.text(
        `${CLINIC.addressLine} · ${CLINIC.cityState} · ${CLINIC.role} · ${CLINIC.cro} · ${CLINIC.phone}`,
        105,
        268,
        { align: "center" },
      );
    }
  }
  doc.setTextColor(33, 37, 41);
}
