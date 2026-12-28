// Frases em português claro a partir dos números. Funções puras: descrevem, nunca opinam sobre a ação.
import { abreviado, mesAno, pct, periodo, reais, vezes } from "./formato.js";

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

/** Até 6 números: [nome, formato, série, como ler, subir é bom (1) ou ruim (-1) ou neutro (0), verbete]. */
export function numeros(d) {
  const v = d.valores, r = d.razoes, i = d.datas.length - 1;
  const receita = ["Receita", abreviado, v.receita, "Tudo que entrou com vendas, antes de descontar os gastos.", 1, "receita"];
  const lucro = ["Lucro líquido", abreviado, v.lucro, "O que sobrou para os sócios depois de todos os gastos e impostos.", 1, "lucro-liquido"];
  const roe = ["ROE (12 meses)", pct, r.roe, `Para cada R$ 100 dos sócios, ${r.roe[i] < 0 ? "perdeu" : "gerou"} ${reais(Math.abs((r.roe[i] ?? 0) * 100))} em um ano.`, 1, "roe"];
  const pl = ["Patrimônio dos sócios", abreviado, v.plControl, "O que sobraria para os sócios depois de pagar todas as obrigações.", 1, "patrimonio-liquido"];
  const lista = {
    banco: [lucro, roe,
      ["Perdas com crédito", abreviado, v.perdasCredito, "Dinheiro separado para cobrir clientes que podem não pagar. Quanto maior, menos sobra de lucro.", -1, "perdas-credito"],
      pl,
      ["Resultado da intermediação", abreviado, v.resultadoBruto, "O que o banco ganha emprestando e investindo, menos o que paga para captar. Cada banco soma itens diferentes: compare só com o próprio passado.", 1, "intermediacao"]],
    seguradora: [receita, lucro, roe, pl],
    geral: [receita, lucro,
      ["Margem líquida", pct, r.margemLiquida, `De cada R$ 100 vendidos, ${r.margemLiquida?.[i] < 0 ? "faltaram" : "sobraram"} ${reais(Math.abs((r.margemLiquida?.[i] ?? 0) * 100))}.`, 1, "margem"],
      roe,
      ["Dívida líquida / EBITDA", vezes, r.dividaEbitda, r.dividaEbitda?.[i] < 0 ? "Negativo: há mais caixa do que dívida." : "Anos de geração da operação para pagar a dívida, já descontado o caixa.", -1, "divida-ebitda"],
      ["Caixa da operação", abreviado, v.fco, "Dinheiro que de fato entrou, ou saiu, com a atividade principal.", 1, "caixa-operacional"]],
  }[d.tipo];
  return lista.filter(([, , s]) => s?.[i] != null);
}

/** Primeira frase da seção de números. */
export function respostaNumeros(d) {
  const i = d.datas.length - 1;
  const l = d.valores.lucro12[i], r = d.razoes.roe[i];
  if (l == null) return null;
  if (r == null) return `Em 12 meses, teve ${ganhou(l)}.`;
  return `Em 12 meses, teve ${ganhou(l)}: ${reais(Math.abs(r * 100))} ${r < 0 ? "perdidos" : "ganhos"} para cada R$ 100 dos sócios.`;
}

/** Primeira frase da seção de trimestres: em quantos dos últimos 4 o lucro subiu. */
export function respostaTrimestres(d) {
  const s = d.valores.lucro.slice(-5);
  if (s.length < 5 || s.some((x) => x == null)) return null;
  const perdas = s.filter((x) => x < 0).length;
  if (perdas) return perdas === 5 ? "Houve prejuízo em todos eles." : `Houve prejuízo em ${perdas} dos 5 trimestres.`;
  const altas = s.slice(1).filter((x, k) => x > s[k]).length;
  return altas === 0 ? "O lucro caiu a cada trimestre." : altas === 4 ? "O lucro subiu a cada trimestre."
    : `O lucro subiu em ${altas} dos últimos 4 trimestres, sempre comparando com o trimestre anterior.`;
}

/** Conclusão que vira título do gráfico, sempre contra um ano antes. */
export function concluir(sujeito, s, datas, porcento = false) {
  const i = datas.length - 1, j = posicaoAntes(datas, 12);
  const [a, b] = [s?.[i], s?.[j]];
  const f = porcento ? pct : abreviado;
  if (a == null) return `${sujeito}: sem dado no ${periodo(datas[i])}`;
  if (b == null) return `${sujeito}: ${f(a)} no ${periodo(datas[i])}`;
  if (porcento) return Math.abs(a - b) < ESTAVEL_PP ? `${sujeito} ficou estável em um ano: ${pct(a)}` : `${sujeito} ${a > b ? "subiu" : "caiu"} de ${pct(b)} para ${pct(a)} em um ano`;
  if (b <= 0 || a < 0) return `${sujeito} foi de ${abreviado(b)} para ${abreviado(a)} em um ano`;
  const r = a / b - 1;
  return Math.abs(r) < ESTAVEL ? `${sujeito} ficou estável em um ano` : `${sujeito} ${r > 0 ? "subiu" : "caiu"} ${pct(Math.abs(r))} em um ano`;
}

const dia = (x) => x.split("-").reverse().join("/");

/** Primeira frase da seção de preço. */
export function respostaPreco(c) {
  return `A ação ${c.principal} fechou a ${reais(c.preco)} em ${dia(c.data)}.`;
}

/** Conclusão do gráfico de preço: contra o fim do mesmo mês do ano anterior ou o mais antigo disponível. */
export function concluirPreco(historico) {
  const ult = historico.at(-1);
  const [a, m] = ult.data.split("-");
  const antes = historico.find((p) => p.data.startsWith(`${a - 1}-${m}`) && p.preco != null);
  if (!antes) return `A ação está em ${reais(ult.preco)}`;
  const r = ult.preco / antes.preco - 1;
  const quando = `no fim de ${mesAno(antes.data)}`;
  if (Math.abs(r) < ESTAVEL) return `A ação está quase no mesmo preço que ${quando}`;
  return `A ação está ${pct(Math.abs(r))} ${r > 0 ? "acima" : "abaixo"} do preço ${quando.replace("no fim", "do fim")}`;
}
