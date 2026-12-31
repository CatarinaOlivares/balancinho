// Frases em português claro a partir dos números. Funções puras: descrevem, nunca opinam sobre a ação.
import { abreviado, multiplo, pct, pct2, periodo, reais, vezes } from "./formato.js";

const ESTAVEL = 0.02; // variação menor que 2% é tratada como estabilidade
const ESTAVEL_PP = 0.005; // em porcentagens, meio ponto percentual

/** Posição do período que terminou `meses` antes do último; -1 se não houver. */
export function posicaoAntes(datas, meses) {
  const [a, m] = datas.at(-1).split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 - meses, 1)).toISOString().slice(0, 7);
  return datas.findIndex((d) => d.startsWith(alvo));
}

const ganhou = (v) => (v < 0 ? `prejuízo de ${abreviado(-v)}` : `lucro de ${abreviado(v)}`);

/** "2,1% a mais que no trimestre anterior"; null quando a porcentagem não faz sentido. */
export function comparar(atual, antes, quando) {
  if (atual == null || antes == null || antes <= 0 || atual < 0) return null;
  const r = atual / antes - 1;
  if (Math.abs(r) < ESTAVEL) return `quase o mesmo que ${quando}`;
  return `${pct(Math.abs(r))} a ${r > 0 ? "mais" : "menos"} que ${quando}`;
}

const TRI = "no trimestre anterior", ANO = "um ano antes";
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);

/** Junta o valor atual com as duas comparações; omite a que não puder ser feita. */
function fraseComparada(abertura, s, i, t, j) {
  const partes = [comparar(s[i], s[t], TRI), comparar(s[i], s[j], ANO)].filter(Boolean);
  return `${abertura}${partes.length ? `: ${partes.join(" e ")}` : ""}.`;
}

function fraseLucro(d, i, t, j) {
  const s = d.valores.lucro;
  if (s[i] == null) return null;
  const quando = periodo(d.datas[i]);
  const positivos = [s[i], s[t], s[j]].every((x) => x == null || x > 0);
  if (positivos) return fraseComparada(`Lucrou ${abreviado(s[i])} no ${quando}`, s, i, t, j);
  const antes = [[s[t], TRI], [s[j], ANO]].filter(([x]) => x != null).map(([x, q]) => `${q}, ${ganhou(x)}`);
  return `Teve ${ganhou(s[i])} no ${quando}.${antes.length ? ` ${maiuscula(antes.join("; "))}.` : ""}`;
}

/** Até 4 frases que abrem a página. */
export function resumir(d) {
  const v = d.valores;
  const i = d.datas.length - 1, t = posicaoAntes(d.datas, 3), j = posicaoAntes(d.datas, 12);
  const frases = [fraseLucro(d, i, t, j)];
  if (d.tipo === "banco") {
    const p = v.perdasCredito;
    if (p?.[i] > 0) frases.push(fraseComparada(`Separou ${abreviado(p[i])} para cobrir clientes que podem não pagar`, p, i, t, j));
  } else if (v.receita[i] != null) frases.push(fraseComparada(`${d.tipo === "seguradora" ? "Teve receita de" : "Vendeu"} ${abreviado(v.receita[i])}`, v.receita, i, t, j));
  if (v.plControl[i] <= 0 && v.plControl[i] != null) frases.push("O patrimônio está negativo: as dívidas e obrigações superam os bens.");
  else if (d.tipo !== "geral" && v.plControl[i] != null) frases.push(fraseComparada(`O patrimônio dos sócios é de ${abreviado(v.plControl[i])}`, v.plControl, i, t, j));
  const dl = v.dividaLiquida?.[i];
  if (dl != null) {
    const r = d.razoes.dividaEbitda[i];
    frases.push(dl <= 0 ? `Tem mais dinheiro em caixa do que dívidas: sobram ${abreviado(-dl)}.`
      : `Deve ${abreviado(dl)} além do que tem em caixa${r > 0 ? `, ou ${vezes(r)} o que a operação gera em um ano (EBITDA)` : ""}.`);
  }
  if (d.tipo === "geral" && v.fco[i] != null) frases.push(v.fco[i] >= 0 ? `A operação trouxe ${abreviado(v.fco[i])} para o caixa.` : `A operação consumiu ${abreviado(-v.fco[i])} do caixa.`);
  return frases.filter(Boolean).slice(0, 4);
}

/** Média dos últimos `n` anos fechados: { valor, anos: "2021 a 2025" }. Null se faltar algum ano. */
export function mediaAnual(anual, serie, n) {
  const datas = anual?.datas.slice(-n) ?? [], s = serie?.slice(-n) ?? [];
  if (datas.length < n || s.length < n || s.some((v) => v == null)) return null;
  if (+datas.at(-1).slice(0, 4) - +datas[0].slice(0, 4) !== n - 1) return null;
  return { valor: s.reduce((a, b) => a + b, 0) / n, anos: `${periodo(datas[0], true)} a ${periodo(datas.at(-1), true)}` };
}

/** Média de 5 anos do ROE. Um ano acima de 100%, para mais ou para menos, vem de patrimônio quase zero e distorceria a média. */
export function mediaRoe(anual) {
  const roe = anual?.razoes.roe;
  return roe?.slice(-5).some((v) => Math.abs(v) > 1) ? null : mediaAnual(anual, roe, 5);
}

/** P/L sobre o lucro médio de 3 anos, para um ano fora do comum não decidir o número. Null se a média não for positiva. */
export function precoLucroMedio(e) {
  const media = mediaAnual(e.anual, e.anual?.valores.lucro, 3);
  if (e.cotacao?.valorMercado == null || !(media?.valor > 0)) return null;
  return { valor: e.cotacao.valorMercado / media.valor, anos: media.anos };
}

/** Em quantos dos últimos 10 anos houve lucro e pagamento de proventos. Balanço sem o dado não conta como "não pagou". */
export function respostaRegularidade(anual) {
  const datas = anual?.datas.slice(-10) ?? [];
  const lucro = anual?.valores.lucro.slice(-10) ?? [];
  if (datas.length < 5 || lucro.some((v) => v == null)) return null;
  const quantos = (n, total) => (n === total ? `em todos os ${total} anos` : `em ${n} dos ${total} anos`);
  const comLucro = lucro.filter((v) => v > 0).length;
  const abertura = `${comLucro ? `Teve lucro ${quantos(comLucro, datas.length)}` : `Não teve lucro em nenhum dos ${datas.length} anos`}, de ${periodo(datas[0], true)} a ${periodo(datas.at(-1), true)}`;
  const p = anual.valores.proventos.slice(-10).filter((v) => v != null);
  if (!p.length) return `${abertura}.`;
  const pagou = p.filter((v) => v > 0).length;
  if (p.length === datas.length) return `${abertura}. ${pagou ? `Pagou proventos ${pagou === p.length ? `em todos os ${pagou}` : `em ${pagou} dos ${p.length}`}` : `Não pagou proventos em nenhum dos ${p.length}`}.`;
  const detalha = p.length === 1 ? "no único ano em que o balanço detalha esse valor" : `${quantos(pagou, p.length)} em que o balanço detalha esse valor`;
  return `${abertura}. ${pagou ? `Pagou proventos ${detalha}` : `Não pagou proventos nos anos em que o balanço detalha esse valor`}.`;
}

/** Até 6 números: [nome, formato, série, como ler, subir é bom (1) ou ruim (-1) ou neutro (0), verbete]. */
export function numeros(d, anual = null) {
  const v = d.valores, r = d.razoes, i = d.datas.length - 1;
  const receita = ["Receita", abreviado, v.receita, "Tudo que entrou com vendas, antes de descontar os gastos.", 1, "receita"];
  const lucro = ["Lucro líquido", abreviado, v.lucro, "O que sobrou para os sócios depois de todos os gastos e impostos.", 1, "lucro-liquido"];
  const roe5 = mediaRoe(anual);
  const roe = ["ROE (12 meses)", pct, r.roe, `Para cada R$ 100 dos sócios, ${r.roe[i] < 0 ? "perdeu" : "gerou"} ${reais(Math.abs((r.roe[i] ?? 0) * 100))} em um ano.${roe5 ? ` Média de ${roe5.anos}: ${pct(roe5.valor)}.` : ""}`, 1, "roe"];
  const pl = ["Patrimônio dos sócios", abreviado, v.plControl, "O que sobraria para os sócios depois de pagar todas as obrigações.", 1, "patrimonio-liquido"];
  const lista = {
    banco: [roe, lucro,
      ["Perdas com crédito", abreviado, v.perdasCredito, "Dinheiro separado para cobrir clientes que podem não pagar. Quanto maior, menos sobra de lucro.", -1, "perdas-credito"],
      doBancoCentral(d, "Índice de Basileia", r.basileia, () => "Capital que o banco tem para cada R$ 100 de risco nos empréstimos e investimentos. O Banco Central exige um mínimo.", 1, "basileia"),
      doBancoCentral(d, "Inadimplência", r.inadimplencia, (x) => `De cada R$ 100 emprestados, ${reais(x * 100)} são de contratos com parcela atrasada há mais de 90 dias.`, -1, "inadimplencia"),
      pl],
    seguradora: [receita, lucro, roe, pl],
    geral: [receita, lucro,
      ["Margem líquida", pct, r.margemLiquida, `De cada R$ 100 vendidos, ${r.margemLiquida?.[i] < 0 ? "faltaram" : "sobraram"} ${reais(Math.abs((r.margemLiquida?.[i] ?? 0) * 100))}.`, 1, "margem"],
      roe,
      ["Dívida líquida / EBITDA", vezes, r.dividaEbitda, r.dividaEbitda?.[i] < 0 ? "Negativo: há mais caixa do que dívida." : "Anos de geração da operação para pagar a dívida, já descontado o caixa.", -1, "divida-ebitda"],
      ["Caixa da operação", abreviado, v.fco, "Dinheiro que de fato entrou, ou saiu, com a atividade principal.", 1, "caixa-operacional"]],
  }[d.tipo];
  return lista.filter(([, , s]) => s?.[i] != null);
}

/** O Banco Central publica depois do balanço, então o número pode ser do trimestre anterior; o nome diz qual. */
function doBancoCentral(d, nome, serie = [], como, sinal, verbete) {
  const i = d.datas.length - 1;
  if (serie[i] != null || serie[i - 1] == null) return [nome, pct, serie, serie[i] == null ? "" : como(serie[i]), sinal, verbete];
  return [`${nome} (${periodo(d.datas[i - 1])})`, pct, serie.map((_, k) => (k === i ? serie[i - 1] : null)), como(serie[i - 1]), sinal, verbete];
}

/** Conclusão do gráfico de proventos: quanto pagou no último ano completo e quanto isso é do lucro. */
export function concluirProventos(anual) {
  const i = anual.datas.length - 1;
  const [p, l] = [anual.valores.proventos[i], anual.valores.lucro[i]];
  const ano = periodo(anual.datas[i], true);
  if (p == null) return null;
  if (p === 0) return `Não pagou proventos em ${ano}`;
  return `Pagou ${abreviado(p)} em ${ano}${l > 0 ? (p / l > 2 ? `, ${vezes(p / l).replace("x", "")} vezes o lucro do ano` : `, o equivalente a ${pct(p / l)} do lucro do ano`) : ", mesmo com prejuízo no ano"}`;
}

/** Primeira frase da seção de números. */
export function respostaNumeros(d) {
  const i = d.datas.length - 1;
  const l = d.valores.lucro12[i], r = d.razoes.roe[i];
  if (l == null) return null;
  if (r == null) return `Em 12 meses, teve ${ganhou(l)}.`;
  return `Em 12 meses, teve ${ganhou(l)}: ${reais(Math.abs(r * 100))} ${r < 0 ? "perdidos" : "ganhos"} para cada R$ 100 dos sócios.`;
}

/** Comparação entre pares, em duplas que se leem juntas: título, medidas [id, nome, artigo, formato, verbete] e como ler. */
export const DUPLAS_PARES = [
  { titulo: "Retorno e preço", medidas: [["roe", "ROE (12 meses)", "o", pct, "roe"], ["precoVp", "P/VP", "o", multiplo, "pvp"]],
    como: "O P/VP costuma acompanhar o ROE: quem gera mais lucro com o patrimônio tende a valer mais em relação a ele. Risco e crescimento esperado também pesam." },
  { titulo: "Lucro e dividendos", medidas: [["precoLucro", "P/L", "o", multiplo, "pl"], ["dividendYield", "Dividend yield (12 meses)", "o", pct2, "dividend-yield"]],
    como: "O P/L sobe quando o lucro cai, mesmo que por um motivo passageiro. O dividend yield pode incluir pagamentos que não se repetem.",
    comoBanco: "O P/L depende de quanto cada banco separou para perdas com crédito: separar mais reduz o lucro e aumenta o P/L. O dividend yield pode incluir pagamentos que não se repetem." },
  { titulo: "Atrasos e capital", medidas: [["inadimplencia", "Inadimplência", "a", pct, "inadimplencia"], ["basileia", "Índice de Basileia", "o", pct, "basileia"]],
    como: "O Banco Central faz a mesma conta para todos. O nível de atraso também depende de para quem cada banco empresta. Basileia maior é mais folga para absorver perdas." },
  { titulo: "Dívida e margem", medidas: [["dividaEbitda", "Dívida líquida / EBITDA", "a", vezes, "divida-ebitda"], ["margemEbitda", "Margem EBITDA (12 meses)", "a", pct, "margem"]],
    como: "Dívida maior pede mais dinheiro para juros, e obras em andamento aumentam a dívida antes de trazer receita. A margem depende da atividade: transmitir energia costuma dar margem maior que distribuir." },
];

/** "o maior", "o 2º maior" ou "o menor" do conjunto, pelo valor que aparece na tela; null se faltar o dado. */
export function posicaoEntrePares(valores, i, artigo, f) {
  if (valores[i] == null) return null;
  const outros = valores.filter((v, k) => v != null && k !== i);
  const diferentes = outros.filter((v) => f(v) !== f(valores[i]));
  const acima = diferentes.filter((v) => v > valores[i]).length;
  if (!diferentes.length) return "igual aos demais";
  const empate = diferentes.length < outros.length ? ", com empate" : "";
  if (acima === 0) return `${artigo} maior${empate}`;
  if (acima === diferentes.length) return `${artigo} menor${empate}`;
  return `${artigo} ${acima + 1}${artigo === "a" ? "ª" : "º"} maior${empate}`;
}

/** "ROE de 5,9%, o menor" para cada medida da dupla em que a empresa tem dado. */
function posicoes(pares, i, medidas) {
  return medidas.map(([m, nome, artigo, f]) => {
    const valores = pares.medidas[m]?.valores;
    const posicao = valores && posicaoEntrePares(valores, i, artigo, f);
    const comDado = valores?.filter((v) => v != null).length;
    return posicao && `${nome.replace(" (12 meses)", "")} de ${f(valores[i])}, ${posicao}${comDado < valores.length ? ` ${artigo === "a" ? "das" : "dos"} ${comDado} com dado` : ""}`;
  }).filter(Boolean);
}

/** Resumo de uma dupla fechada: a posição da empresa em cada medida. */
export const resumoDupla = (pares, id, medidas) => posicoes(pares, pares.empresas.findIndex((e) => e.id === id), medidas).join(" · ");

/** Primeira frase da comparação: onde a empresa está em ROE e P/VP. Descreve a posição, sem dizer qual é melhor. */
export function respostaPares(pares, id) {
  const i = pares.empresas.findIndex((e) => e.id === id);
  const partes = posicoes(pares, i, DUPLAS_PARES[0].medidas);
  return partes.length ? `Entre ${pares.empresas.length} ${pares.membros}, ${pares.empresas[i].nome} tem ${partes.join(", e ")}.` : null;
}

/** Períodos à escolha nos resultados: [id, nome, base, quantos pontos]. De 5 anos em diante, um ponto por ano. */
export const JANELAS_RESULTADO = [["1a", "1 ano", "trimestral", 5], ["2a", "2 anos", "trimestral", 9], ["5a", "5 anos", "anual", 5], ["10a", "10 anos", "anual", 10]];

/** Só oferece o período que mostra mais do que o anterior. */
export function janelasResultado(e) {
  const tem = (base) => e[base]?.datas.length ?? 0;
  return JANELAS_RESULTADO.filter(([id, , base]) => ({ "1a": true, "2a": tem(base) > 5, "5a": tem(base) >= 3, "10a": tem(base) > 5 })[id]);
}

/** Primeira frase da evolução: resume os dois gráficos principais, com a mesma comparação do título deles. */
export function respostaEvolucao(d, n, anual = false) {
  const lucro = d.valores.lucro, janela = lucro.slice(-n);
  if (janela.every((v) => v != null)) {
    const perdas = janela.filter((v) => v < 0).length;
    if (perdas) return perdas === janela.length ? "Houve prejuízo em todo o período." : `Houve prejuízo em ${perdas} dos ${janela.length} ${anual ? "anos" : "trimestres"}.`;
  }
  const base = inicioComparado(lucro, d.datas, n, anual);
  const medir = (sujeito, s, porcento) => {
    // Só junta medidas com o mesmo começo. Número negativo não tem "subiu" nem "caiu" em porcentagem.
    if (base == null || inicioComparado(s, d.datas, n, anual) !== base || (!porcento && !(s[base] > 0 && s.at(-1) >= 0))) return null;
    const dif = porcento ? s.at(-1) - s[base] : s.at(-1) / s[base] - 1;
    return { sujeito, sentido: Math.abs(dif) < (porcento ? ESTAVEL_PP : ESTAVEL) ? 0 : Math.sign(dif) };
  };
  const doLucro = medir("o lucro", lucro, false);
  if (!doLucro) return null;
  const par = (d.tipo === "banco" ? [doLucro, medir("o retorno", d.razoes.roe, true)] : [medir("a receita", d.valores.receita, false), doLucro]).filter(Boolean);
  const verbo = { 1: ["subiu", "subiram"], "-1": ["caiu", "caíram"], 0: ["ficou estável", "ficaram estáveis"] };
  const frase = par.length === 2 && par[0].sentido === par[1].sentido ? `${par[0].sujeito} e ${par[1].sujeito} ${verbo[par[0].sentido][1]}`
    : par.map((x) => `${x.sujeito} ${verbo[x.sentido][0]}`).join(", e ");
  return `${frase[0].toUpperCase()}${frase.slice(1)} ${quandoComparado(d.datas, base, n, anual)}.`;
}

/** "em um ano", "em 2 anos" ou "de 2016 a 2025": o intervalo entre o período `j` e o último. */
function quandoComparado(datas, j, n, anual) {
  if (!anual && j === posicaoAntes(datas, (n - 1) * 3)) return n === 5 ? "em um ano" : `em ${(n - 1) / 4} anos`;
  return `de ${periodo(datas[j], anual)} a ${periodo(datas.at(-1), anual)}`;
}

/** Posição do período com que a conclusão compara o último; null se não houver. Sem dado no começo da janela, vale o mais antigo que houver nela. */
export function inicioComparado(s, datas, n = 5, anual = false) {
  const i = datas.length - 1;
  if (s?.[i] == null) return null;
  let j = anual ? Math.max(0, datas.length - n) : posicaoAntes(datas, (n - 1) * 3);
  if (s[j] == null) j = s.findIndex((v, k) => v != null && k > i - n);
  return j < 0 || j >= i ? null : j;
}

/** Conclusão que vira título do gráfico: compara o fim com o começo do período de `n` pontos. */
export function concluir(sujeito, s, datas, { porcento = false, n = 5, anual = false, estavel = ESTAVEL_PP } = {}) {
  const i = datas.length - 1;
  const nome = (k) => periodo(datas[k], anual);
  const f = porcento ? pct : abreviado;
  const a = s?.[i];
  if (a == null) return `${sujeito}: sem dado em ${nome(i)}`;
  const j = inicioComparado(s, datas, n, anual);
  // Sem dado no começo do período, compara com o mais antigo que houver e diz qual é.
  const inteiro = !anual && j === posicaoAntes(datas, (n - 1) * 3);
  if (j == null) return `${sujeito}: ${f(a)} em ${nome(i)}`;
  const b = s[j];
  const quando = quandoComparado(datas, j, n, anual);
  if (porcento) return Math.abs(a - b) < estavel ? `${sujeito} ficou estável ${quando}: ${pct(a)}`
    : inteiro ? `${sujeito} ${a > b ? "subiu" : "caiu"} de ${pct(b)} para ${pct(a)} ${quando}` : `${sujeito} foi de ${pct(b)} em ${nome(j)} para ${pct(a)} em ${nome(i)}`;
  if (b <= 0 || a < 0) return inteiro ? `${sujeito} foi de ${abreviado(b)} para ${abreviado(a)} ${quando}` : `${sujeito} foi de ${abreviado(b)} em ${nome(j)} para ${abreviado(a)} em ${nome(i)}`;
  const r = a / b - 1;
  if (Math.abs(r) < ESTAVEL) return `${sujeito} ficou estável ${quando}`;
  if (r >= 1) return `${sujeito} chegou a ${vezes(a / b).replace("x", "")} vezes o valor de ${nome(j)}`;
  return `${sujeito} ${r > 0 ? "subiu" : "caiu"} ${pct(Math.abs(r))} ${quando}`;
}

const dia = (x) => x.split("-").reverse().join("/");

/** Primeira frase da seção de preço. */
export function respostaPreco(c) {
  return `A ação ${c.principal} fechou a ${reais(c.preco)} em ${dia(c.data)}.`;
}

/** Primeira frase da seção de preço: o que se paga e o que se recebe. */
export function respostaValor(c) {
  if (c.precoLucro == null) return respostaPreco(c);
  return `${respostaPreco(c)} Equivale a ${vezes(c.precoLucro).replace("x", "")} anos do lucro atual.`;
}

const ANOS_MULTIPLO = 6; // com o atual, são 7 barras: o que cabe no celular com os valores escritos

/** P/L ou P/VP de cada fim de ano e, por último, o atual. Null se faltar o atual ou houver menos de 3 anos com dado. */
export function multiploNoTempo(c, medida) {
  const anos = (c?.multiplos ?? []).slice(-ANOS_MULTIPLO);
  if (c?.[medida] == null || anos.filter((x) => x[medida] != null).length < 3) return null;
  return { rotulos: [...anos.map((x) => periodo(x.balanco, true)), "Atual"], valores: [...anos.map((x) => x[medida]), c[medida]] };
}

/** "P/L atual de 9,64, acima de 5 dos 6 fins de ano desde 2020". Descreve a posição, sem dizer se é bom. */
export function concluirMultiplo(nome, { rotulos, valores }) {
  const atual = valores.at(-1);
  const antes = valores.slice(0, -1).filter((v) => v != null);
  const desde = rotulos[valores.findIndex((v) => v != null)];
  const acima = antes.filter((v) => atual > v).length, abaixo = antes.filter((v) => atual < v).length;
  const [lado, n] = acima >= abaixo ? ["acima", acima] : ["abaixo", abaixo];
  const quantos = n === antes.length ? `de todos os ${n}` : `de ${n} dos ${antes.length}`;
  return `${nome} atual de ${multiplo(atual)}, ${n ? `${lado} ${quantos}` : `igual aos ${antes.length}`} fins de ano${antes.length < valores.length - 1 ? " com dado" : ""} desde ${desde}`;
}

/** Menor e maior P/L ou P/VP dos fins de ano, para situar o atual. `frase` diz os limites, sem dizer se é bom. */
export function faixaMultiplo(c, medida) {
  const serie = multiploNoTempo(c, medida);
  if (!serie) return null;
  const antes = serie.valores.slice(0, -1), anos = antes.filter((v) => v != null);
  const [min, max] = [Math.min(...anos), Math.max(...anos)];
  return { min, max, anos, atual: serie.valores.at(-1), frase: `De ${multiplo(min)} a ${multiplo(max)} nos fins de ano${anos.length < antes.length ? " com dado" : ""} desde ${serie.rotulos[antes.findIndex((v) => v != null)]}` };
}

/** Proventos por mês da data de corte: um ponto por mês dos 24 até `ate`, com null nos vazios. `cinzas` são os que ficam fora do dividend yield. */
export function calendarioProventos(d) {
  if (!d?.meses?.length) return null;
  const [a, m] = d.ate.split("-").map(Number);
  const pontos = [];
  for (let k = 24; k >= 0; k--) {
    const mes = new Date(Date.UTC(a, m - 1 - k, 1)).toISOString().slice(0, 7);
    const dele = d.meses.filter((x) => x.mes === mes);
    pontos.push(...(dele.length ? dele : [{ mes, valor: null, conta: k < 12 }]));
  }
  // Escreve os maiores valores primeiro. Pula os miúdos e os que ficariam em cima de um já escrito: perto e quase na mesma altura.
  const escritos = [], maior = Math.max(...pontos.map((x) => x.valor ?? 0));
  const lugar = (i) => Math.min(Math.max(i, 2), pontos.length - 3); // nas pontas, o rótulo é puxado para dentro
  const encoberto = (i) => pontos.some((x, j) => j !== i && Math.abs(i - j) < 3 && x.valor > pontos[i].valor * 1.03); // cairia sobre a barra vizinha, mais alta
  const cabe = (i) => !encoberto(i) && escritos.every((j) => {
    const longe = Math.abs(lugar(i) - lugar(j));
    return longe >= 6 || (longe >= 4 && Math.abs(pontos[i].valor - pontos[j].valor) > maior * 0.12);
  });
  for (const [i] of [...pontos.entries()].filter(([, x]) => x.valor >= maior * 0.15 && x.valor).sort(([, x], [, y]) => y.valor - x.valor)) if (cabe(i)) escritos.push(i);
  const soma = (conta) => d.meses.filter((x) => x.conta === conta).reduce((s, x) => s + x.valor, 0);
  return { datas: pontos.map((x) => x.mes), valores: pontos.map((x) => x.valor), cinzas: pontos.flatMap((x, i) => (x.conta ? [] : [i])), escritos, dentro: soma(true), antes: soma(false) };
}

/** Períodos à escolha no preço: [id, nome, meses, um ponto por]. */
export const JANELAS_PRECO = [["3m", "3 meses", 3, "dia"], ["1a", "1 ano", 12, "semana"], ["2a", "2 anos", 24, "semana"], ["5a", "5 anos", 60, "mes"], ["10a", "10 anos", 120, "mes"]];

const recuar = (data, meses) => {
  const [a, m, d] = data.split("-").map(Number);
  const fimDoMes = new Date(Date.UTC(a, m - meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 - meses, Math.min(d, fimDoMes))).toISOString().slice(0, 10);
};
export const GRUPO = {
  dia: (d) => d,
  semana: (d) => Math.floor((Date.parse(d) / 864e5 + 3) / 7), // semana que começa na segunda
  mes: (d) => d.slice(0, 7),
};

/** Pontos do período, com o último fechamento de cada dia, semana ou mês. */
export function recortarPreco(historico, id) {
  const [, , meses, por] = JANELAS_PRECO.find((x) => x[0] === id);
  const inicio = recuar(historico.at(-1).data, meses);
  const grupos = new Map();
  for (const p of historico) if (p.data >= inicio) grupos.set(GRUPO[por](p.data), p);
  return [...grupos.values()];
}

/** Volume de cada ponto: o total do dia, da semana ou do mês, em milhares de reais. Null se não houver nenhum. */
export function volumeDosPontos(pontos, volumes, id) {
  const [, , , por] = JANELAS_PRECO.find((x) => x[0] === id);
  const v = pontos.map((p) => volumes?.[por]?.[GRUPO[por](p.data)] ?? null);
  return v.some((x) => x != null) ? v : null;
}

/** Só os períodos que o histórico cobre desde o começo, com folga de 45 dias. */
export function janelasPreco(historico) {
  return JANELAS_PRECO.filter(([, , meses]) => Date.parse(historico[0].data) <= Date.parse(recuar(historico.at(-1).data, meses)) + 45 * 864e5);
}

/** Conclusão do gráfico de preço: do primeiro ao último ponto do período. */
export function concluirPreco(pontos, nomeJanela) {
  const [a, b] = [pontos[0].preco, pontos.at(-1).preco];
  const r = b / a - 1;
  if (Math.abs(r) < ESTAVEL) return `Em ${nomeJanela}, o preço ficou quase igual: ${reais(b)}`;
  return `Em ${nomeJanela}, o preço ${r > 0 ? "subiu" : "caiu"} ${pct(Math.abs(r))}: de ${reais(a)} para ${reais(b)}`;
}
