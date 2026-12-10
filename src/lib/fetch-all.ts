/**
 * Lê todas as linhas de uma consulta do Supabase, página por página.
 * A API corta cada resposta (padrão: 1000 linhas) sem avisar. Aqui avançamos pelo que
 * realmente chegou e paramos na página vazia, então vale para qualquer limite.
 * A consulta precisa ter ordem estável (termine com `.order("id")`).
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await page(all.length, all.length + 999);
    if (error) throw error;
    if (!data?.length) return all;
    all.push(...data);
  }
}
