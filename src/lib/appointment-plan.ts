/** The public form used a standalone "Plano: …"; the panel used a trailing marker. */
export function formatAppointmentPlan(plan?: string | null, serviceName?: string | null): string {
  const explicit = plan?.trim();
  if (explicit) return explicit;
  const label = serviceName?.trim() ?? "";
  const legacy =
    label.match(/^Plano\s*:\s*(.+)$/i) ?? label.match(/\(\s*Plano\s*:\s*([^()]*)\)\s*$/i);
  if (legacy?.[1]?.trim()) return legacy[1].trim();
  if (/^(?:particular|consulta odontol[oó]gica\s*\(particular\))$/i.test(label)) {
    return "Particular";
  }
  if (/^consulta odontol[oó]gica\s*\(conv[eê]nio\)$/i.test(label)) {
    return "Convênio não informado";
  }
  return "Não informado";
}
