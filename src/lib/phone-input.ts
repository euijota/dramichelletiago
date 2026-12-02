/** Máscara de celular brasileiro; descarta o DDI 55 que o autopreenchimento inclui. */
export function formatPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  // Só com mais de 11 dígitos: "55" também é DDD (RS).
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  digits = digits.slice(0, 11);

  if (digits.length > 6) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length > 2) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return digits && `(${digits}`;
}
