// Fatos relevantes que as empresas entregaram à CVM (conjunto IPE).

const limpar = (s) => s.replace(/\s+/g, " ").replace(/^fato relevante\s*[-–:]\s*/i, "").trim();

/** Títulos vêm às vezes todos em maiúsculas: passa para a forma de frase. */
export function titulo(assunto) {
  const s = limpar(assunto);
  if (!s) return null;
  const t = s === s.toUpperCase() && s.length > 12 ? s[0] + s.slice(1).toLowerCase() : s;
  return t.length > 140 ? `${t.slice(0, 137).trimEnd()}…` : t;
}

/** Junta as linhas [colunas, cabeçalho] em Map CNPJ -> até 3 fatos, do mais novo ao mais antigo. */
export function lerFatos(linhas, desde) {
  const porEmpresa = new Map();
  for (const [c, h] of linhas) {
    if (c[h.Categoria] !== "Fato Relevante" || c[h.Data_Entrega] < desde) continue;
    const t = titulo(c[h.Assunto]);
    const link = (c[h.Link_Download] ?? "").trim().replace(/^http:/, "https:");
    if (!t || !link.startsWith("https://www.rad.cvm.gov.br/")) continue;
    const cnpj = c[h.CNPJ_Companhia];
    if (!porEmpresa.has(cnpj)) porEmpresa.set(cnpj, new Map());
    // Reapresentação do mesmo documento: fica a versão mais nova.
    const chave = `${c[h.Data_Referencia]}|${t}`;
    const fatos = porEmpresa.get(cnpj);
    if ((fatos.get(chave)?.versao ?? 0) < +c[h.Versao]) fatos.set(chave, { data: c[h.Data_Entrega], titulo: t, link, versao: +c[h.Versao] });
  }
  return new Map([...porEmpresa].map(([cnpj, fatos]) => [cnpj, [...fatos.values()].sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 3)
    .map(({ data, titulo: nome, link }) => ({ data, titulo: nome, link }))]));
}
