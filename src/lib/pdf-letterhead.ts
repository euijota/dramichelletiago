import type { jsPDF } from "jspdf";
import { CLINIC } from "@/lib/clinic";
import logoUrl from "@/assets/letterhead-logo.png";

/** Vinho do logo da Dra. (extraído do arquivo oficial). */
export const LETTERHEAD_COLOR: [number, number, number] = [118, 31, 48];
const LOGO_RATIO = 956 / 235;

let logoDataUrl: Promise<string | null> | null = null;

function loadLogo(): Promise<string | null> {
  logoDataUrl ??= fetch(logoUrl)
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
      logoDataUrl = null; // tenta de novo no próximo documento
      return null;
    });
  return logoDataUrl;
}

/**
 * Timbrado dos PDFs do prontuário (modelo da receita da Dra.): logo no canto superior
 * esquerdo, dados profissionais à direita e filete vinho. Devolve o y (mm) onde o
 * conteúdo pode começar. Sem o logo (ex.: rede fora), cai para o nome em texto.
 */
export async function drawLetterhead(doc: jsPDF): Promise<number> {
  const logo = await loadLogo();
  if (logo) {
    const width = 58;
    // "FAST" comprime o PNG; sem isso cada PDF passa de 800 KB.
    doc.addImage(logo, "PNG", 12, 9, width, width / LOGO_RATIO, "letterhead-logo", "FAST");
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(...LETTERHEAD_COLOR);
    doc.text(CLINIC.name, 12, 19);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(108, 117, 125);
  doc.text(`${CLINIC.role} · ${CLINIC.cro}`, 198, 13, { align: "right" });
  doc.text(CLINIC.addressLine, 198, 17.5, { align: "right" });
  doc.text(`${CLINIC.cityState} · WhatsApp ${CLINIC.phone}`, 198, 22, { align: "right" });

  doc.setDrawColor(...LETTERHEAD_COLOR);
  doc.setLineWidth(0.4);
  doc.line(12, 28, 198, 28);
  doc.setLineWidth(0.2);
  doc.setTextColor(33, 37, 41);
  return 36;
}
