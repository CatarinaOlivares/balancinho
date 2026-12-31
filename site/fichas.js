// Notícias e opiniões de fontes/<ticker>.json, revisadas à mão. Funções puras.

export const SELOS = { oficial: "Oficial", imprensa: "Imprensa", casa: "Relatório da casa" };
const DIAS_ANTIGA = 90;

/** Ficha sem data de revisão só aparece no computador de quem edita. */
export const visivel = (ficha, local) => !!ficha && (!!ficha.revisadoEm || local);

/** Separa e ordena do mais novo ao mais antigo. Fato com `destaque: false` vem depois dos 3 principais. */
export function separar(ficha) {
  const ordenados = maisNovos(ficha.itens);
  const fatos = ordenados.filter((x) => x.tipo === "fato");
  const principais = fatos.filter((x) => x.destaque !== false).slice(0, 3);
  return { principais, outros: fatos.filter((x) => !principais.includes(x)), opinioes: ordenados.filter((x) => x.tipo === "opiniao") };
}

/** Itens à vista e itens que ficam atrás do "+", para a lista não alongar a página. A ordem recebida decide quem fica à vista;
 * depois, cada parte vai do mais novo ao mais antigo, porque a data aparece em coluna. */
export const A_VISTA = 4;
const maisNovos = (itens) => [...itens].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
export const dividir = (itens) => ({ aVista: maisNovos(itens.slice(0, A_VISTA)), resto: maisNovos(itens.slice(A_VISTA)) });

/** Aviso de opinião antiga; null se ainda for recente. `balanco` é o último entregue à CVM: { entregue, trimestre }.
 * Se a opinião já analisa esse trimestre, não é anterior a ele: o banco pode divulgar o resultado dias antes de entregá-lo à CVM. */
export function avisoIdade({ data, trimestre }, hoje, balanco) {
  const dias = Math.floor((Date.parse(hoje) - Date.parse(data)) / 864e5);
  if (balanco?.entregue && data < balanco.entregue && !(trimestre && trimestre === balanco.trimestre)) return "Anterior ao último balanço: pode estar desatualizada.";
  return dias > DIAS_ANTIGA ? `Opinião de ${dias} dias atrás: pode estar desatualizada.` : null;
}

/** Aviso de notícia que já pode ter mudado; null se ainda valer. `valeAte` é o último dia em que o texto continua certo, como a data de um leilão. */
export function avisoNoticia({ data, valeAte }, hoje) {
  if (valeAte && hoje > valeAte) return "O prazo citado já passou: pode estar desatualizada.";
  const dias = Math.floor((Date.parse(hoje) - Date.parse(data)) / 864e5);
  return dias > DIAS_ANTIGA ? `Notícia de ${dias} dias atrás: pode estar desatualizada.` : null;
}

/** Lista de problemas da ficha; vazia quando está tudo certo. */
export function problemas(ficha, hoje) {
  const erros = [];
  const dataOk = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? "") && !Number.isNaN(Date.parse(d)) && d <= hoje;
  if (!dataOk(ficha.consultadoEm)) erros.push("consultadoEm inválida");
  if (ficha.revisadoEm !== null && !dataOk(ficha.revisadoEm)) erros.push("revisadoEm inválida");
  const notas = ficha.notas ?? [];
  for (const x of notas) {
    const erro = (m) => erros.push(`nota (${x.texto}): ${m}`);
    if (!["receita", "lucro-liquido"].includes(x.medida)) erro("medida desconhecida");
    if (!dataOk(x.periodo) || (x.anual && !x.periodo.endsWith("-12-31"))) erro("período inválido");
    if (!x.texto?.trim() || x.texto.length > 40) erro("texto vazio ou com mais de 40 caracteres");
    if (!x.fonte?.trim() || !/^https:\/\//.test(x.link ?? "")) erro("falta a fonte ou o link");
    if (notas.some((y) => y !== x && y.medida === x.medida && y.periodo === x.periodo && !!y.anual === !!x.anual)) erro("repetida");
  }
  const d = ficha.dividendos;
  if (d) {
    if (!d.conclusao?.trim() || d.conclusao.length > 100) erros.push("dividendos: conclusão vazia ou longa");
    for (const c of ["motivos", "atencao"]) {
      if (!(d[c]?.length > 0 && d[c].length <= 4)) erros.push(`dividendos: ${c} deve ter de 1 a 4 pontos`);
      for (const x of d[c] ?? []) {
        if (!x.titulo?.trim() || !x.texto?.trim() || x.texto.length > 180) erros.push(`dividendos (${x.titulo}): texto vazio ou com mais de 180 caracteres`);
        // Sem link, só a explicação que não depende de fonte, como a do próprio indicador.
        if (x.link == null ? x.fonte != null : !x.fonte?.trim() || !/^https:\/\//.test(x.link)) erros.push(`dividendos (${x.titulo}): fonte e link não combinam`);
      }
    }
  }
  ficha.itens.forEach((x, k) => {
    const erro = (m) => erros.push(`item ${k + 1} (${x.titulo ?? "sem título"}): ${m}`);
    if (!["fato", "opiniao"].includes(x.tipo)) erro("tipo desconhecido");
    if (!SELOS[x.origem]) erro("origem desconhecida");
    if (!dataOk(x.data) || !dataOk(x.consultadoEm)) erro("data inválida ou futura");
    for (const c of ["autor", "titulo", "resumo"]) if (!x[c]?.trim()) erro(`${c} vazio`);
    if (x.resumo?.length > 280) erro(`resumo com ${x.resumo.length} caracteres`);
    if (x.argumento?.length > 280) erro("argumento longo demais");
    if (!/^https:\/\//.test(x.link ?? "")) erro("link sem https");
    if (x.tipo === "opiniao" && !x.argumento) erro("opinião sem argumento");
    if (x.tipo === "fato" && (x.argumento != null || x.precoAlvo != null)) erro("fato não tem argumento nem preço-alvo");
    if (x.precoAlvo != null && !(x.precoAlvo > 0)) erro("preço-alvo inválido");
    // `valeAte` pode estar no futuro, então aqui a data de comparação é ela mesma.
    if (x.valeAte != null && !(x.tipo === "fato" && x.valeAte >= x.data && /^\d{4}-\d\d-\d\d$/.test(x.valeAte) && !Number.isNaN(Date.parse(x.valeAte)))) erro("valeAte inválido");
    if (x.trimestre != null && !dataOk(x.trimestre)) erro("trimestre inválido");
  });
  return erros;
}
