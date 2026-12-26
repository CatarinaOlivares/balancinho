// Glossário: [id, nome, grupo, explicação, exemplo ou cuidado, contas da demonstração que o termo explica]
const LISTA = [
  ["receita", "Receita", "Resultado", "Tudo que a empresa ganhou vendendo produtos e serviços no período, já sem impostos sobre vendas e devoluções. Nos bancos, são principalmente os juros recebidos.", "Receita alta não garante lucro: falta descontar todos os custos.", /^Receitas? (de Venda|d[ae] Intermedia|das Atividades Seg)/i],
  ["custo", "Custo dos bens vendidos", "Resultado", "O que foi gasto diretamente para produzir ou comprar o que foi vendido: matéria-prima, mercadorias e mão de obra da fábrica.", "Aparece negativo porque é descontado da receita.", /^Custo dos Bens/i],
  ["resultado-bruto", "Resultado bruto", "Resultado", "Receita menos o custo do que foi vendido. Ainda faltam descontar as despesas do escritório, juros e impostos.", "", /^Resultado Bruto/i],
  ["despesas-operacionais", "Despesas operacionais", "Resultado", "Gastos para manter a empresa funcionando que não estão ligados à produção: vendas, marketing, administração.", "", /^(Despesas\/Receitas Operacionais|Despesas com Vendas|Despesas Gerais|Despesas Administrativas)/i],
  ["equivalencia", "Equivalência patrimonial", "Resultado", "A parte da empresa no lucro ou prejuízo de outras empresas em que ela tem participação, mas não controla.", "Se ela tem 30% de uma empresa que lucrou R$ 100 mi, registra R$ 30 mi. Esse valor não é dinheiro em caixa.", /Equivalência Patrimonial/i],
  ["ebit", "EBIT (resultado operacional)", "Resultado", "O lucro da operação antes de juros e impostos. Mostra se o negócio em si dá dinheiro, sem o efeito das dívidas.", "Nas demonstrações, aparece como “Resultado antes do resultado financeiro e dos tributos”.", /^Resultado Antes do Resultado Financeiro/i],
  ["ebitda", "EBITDA", "Resultado", "O EBIT somado à depreciação e à amortização, que são gastos contábeis sem saída de dinheiro no período.", "É usado como aproximação da capacidade de gerar caixa, mas ignora investimentos, juros e impostos."],
  ["depreciacao", "Depreciação e amortização", "Resultado", "A perda de valor de máquinas, prédios, softwares e outros bens com o uso e o tempo, dividida ao longo dos anos.", "Uma máquina de R$ 10 mi que dura 10 anos gera R$ 1 mi de depreciação por ano."],
  ["resultado-financeiro", "Resultado financeiro", "Resultado", "O que a empresa ganhou com aplicações menos o que pagou de juros e variação cambial.", "Costuma ser negativo em empresas endividadas.", /^(Resultado Financeiro|Receitas Financeiras|Despesas Financeiras)/i],
  ["imposto-lucro", "Imposto de renda corrente e diferido", "Resultado", "Corrente é o imposto do período. Diferido é o ajuste de impostos que serão pagos ou compensados no futuro.", "", /^(Imposto de Renda e Contribuição Social sobre|Corrente$|Diferido$)/i],
  ["lucro-liquido", "Lucro líquido", "Resultado", "O que sobrou depois de todos os custos, despesas, juros e impostos. Aqui usamos a parte que pertence aos acionistas da empresa.", "Vendas de bens e outros eventos únicos podem aumentar ou reduzir o lucro de um só trimestre.", /^(Lucro.*do Período|Atribuído a(os)? Sócios da Empresa)/i],
  ["nao-controladores", "Sócios não controladores", "Resultado", "A parte do lucro ou do patrimônio que pertence a outros sócios das empresas controladas.", "Se a empresa tem 80% de uma controlada, os outros 20% são dos não controladores.", /Não Controladores/i],
  ["continuadas", "Operações continuadas e descontinuadas", "Resultado", "Continuadas são os negócios que seguem ativos. Descontinuadas são os que foram vendidos ou encerrados.", "", /Operações (Continuadas|Descontinuadas)/i],

  ["ativo", "Ativo", "Balanço", "Tudo que a empresa tem ou tem a receber: dinheiro, estoques, prédios, máquinas, vendas a prazo.", "O total do ativo é sempre igual ao total do passivo mais o patrimônio líquido.", /^Ativo Total/i],
  ["circulante", "Circulante e não circulante", "Balanço", "Circulante é o que vira dinheiro, ou precisa ser pago, em até 12 meses. Não circulante é o que passa desse prazo.", "", /Circulante/i],
  ["caixa", "Caixa e equivalentes", "Balanço", "Dinheiro disponível na hora, em conta ou em aplicações com resgate imediato.", "No indicador de caixa deste site também entram as aplicações financeiras de curto prazo.", /^(Caixa|Aplicações Financeiras|Disponibilidades)/i],
  ["contas-receber", "Contas a receber", "Balanço", "Vendas já feitas que os clientes ainda vão pagar.", "Se crescem bem mais rápido que a receita, os clientes podem estar demorando mais para pagar.", /^Contas a Receber/i],
  ["estoques", "Estoques", "Balanço", "Produtos prontos, em fabricação e matérias-primas ainda não vendidos.", "", /^Estoques/i],
  ["realizavel", "Ativo realizável a longo prazo", "Balanço", "Valores que a empresa espera receber só depois de 12 meses, como impostos a recuperar e depósitos judiciais.", "", /^Ativo Realizável/i],
  ["investimentos", "Investimentos", "Balanço", "Participações em outras empresas e imóveis mantidos para renda.", "", /^Investimentos/i],
  ["imobilizado", "Imobilizado", "Balanço", "Bens físicos usados no negócio: fábricas, máquinas, veículos, lojas.", "", /^Imobilizado/i],
  ["intangivel", "Intangível", "Balanço", "Bens sem forma física: marcas, patentes, softwares, concessões e o ágio pago na compra de empresas.", "", /^Intangível/i],
  ["passivo", "Passivo", "Balanço", "Tudo que a empresa deve: a fornecedores, bancos, funcionários e governo.", "No Brasil, o “Passivo Total” das demonstrações já inclui o patrimônio líquido.", /^Passivo Total/i],
  ["fornecedores", "Fornecedores", "Balanço", "Compras já recebidas que a empresa ainda vai pagar.", "", /^Fornecedores/i],
  ["provisoes", "Provisões", "Balanço", "Dinheiro reservado na contabilidade para perdas ou pagamentos prováveis, como processos judiciais.", "", /^Provisões/i],
  ["tributos-diferidos", "Tributos diferidos", "Balanço", "Impostos que a empresa vai pagar, ou deixar de pagar, no futuro por diferenças entre a contabilidade e as regras fiscais.", "", /^Tributos Diferidos/i],
  ["patrimonio-liquido", "Patrimônio líquido", "Balanço", "O que sobra para os sócios depois de descontar do ativo tudo que a empresa deve.", "Se está negativo, as obrigações são maiores que os bens.", /^Patrimônio Líquido/i],
  ["reservas", "Reservas", "Balanço", "Lucros de anos anteriores que não foram distribuídos e outros valores que ficaram na empresa.", "", /^Reservas/i],
  ["outros-abrangentes", "Outros resultados abrangentes", "Balanço", "Ganhos e perdas que ainda não passaram pelo lucro, como a variação cambial de filiais no exterior.", "", /Outros Resultados Abrangentes$/i],
  ["consolidado", "Balanço consolidado", "Balanço", "Junta os números da empresa com os de todas as empresas que ela controla. O individual mostra só a empresa principal.", "O site usa o consolidado sempre que ele existe."],

  ["divida-bruta", "Dívida bruta", "Dívida e caixa", "Soma de empréstimos, financiamentos e debêntures, de curto e longo prazo.", "", /^Empréstimos e Financiamentos/i],
  ["divida-liquida", "Dívida líquida", "Dívida e caixa", "Dívida bruta menos o caixa. É o que faltaria pagar se a empresa usasse todo o dinheiro disponível.", "Negativa significa que há mais caixa do que dívida."],
  ["debentures", "Debêntures", "Dívida e caixa", "Títulos de dívida que a empresa vende a investidores para captar dinheiro, em vez de pedir a um banco.", ""],
  ["caixa-operacional", "Caixa da operação", "Dívida e caixa", "O dinheiro que de fato entrou e saiu com a atividade principal da empresa no período.", "Uma empresa pode ter lucro e pouco caixa se vende muito a prazo, por exemplo."],

  ["margem", "Margens", "Indicadores", "Quanto de cada R$ 100 de receita vira resultado. A margem líquida usa o lucro líquido; a margem EBITDA usa o EBITDA.", "Compare empresas do mesmo setor: supermercados têm margens naturalmente menores que empresas de software."],
  ["roe", "ROE", "Indicadores", "Retorno sobre o patrimônio: lucro de 12 meses dividido pelo patrimônio dos sócios.", "ROE de 20% quer dizer R$ 20 de lucro por ano para cada R$ 100 dos sócios. Um patrimônio muito pequeno distorce o número."],
  ["divida-ebitda", "Dívida líquida / EBITDA", "Indicadores", "Quantos anos de EBITDA seriam necessários para pagar a dívida líquida.", "O nível considerado normal varia por setor: empresas de energia e saneamento costumam operar com mais dívida."],
  ["liquidez", "Liquidez corrente", "Indicadores", "Ativo circulante dividido pelo passivo circulante.", "Acima de 1, os recursos de curto prazo cobrem as contas de curto prazo."],
  ["pp", "Pontos percentuais (p.p.)", "Indicadores", "A diferença simples entre duas porcentagens.", "Se a margem vai de 10% para 12%, ela subiu 2 p.p., embora tenha crescido 20%."],
  ["doze-meses", "12 meses", "Indicadores", "A soma dos últimos quatro trimestres. Evita comparar períodos fortes e fracos do ano.", ""],

  ["cotacao", "Cotação", "Preço da ação", "O último preço de fechamento da ação na B3.", "O site mostra o preço do último pregão disponível, não o preço em tempo real."],
  ["valor-mercado", "Valor de mercado", "Preço da ação", "Preço da ação multiplicado pelo número de ações, sem as que estão em tesouraria. É quanto a bolsa avalia que a empresa vale.", ""],
  ["pl", "P/L (preço sobre lucro)", "Preço da ação", "Valor de mercado dividido pelo lucro de 12 meses. Indica quantos anos de lucro atual equivalem ao preço.", "P/L baixo não significa que a ação está barata: o lucro pode ter sido excepcional ou o mercado pode esperar queda. Não existe quando há prejuízo."],
  ["pvp", "P/VP (preço sobre valor patrimonial)", "Preço da ação", "Valor de mercado dividido pelo patrimônio líquido dos sócios.", "Abaixo de 1, a bolsa avalia a empresa por menos do que o patrimônio registrado no balanço."],
  ["on-pn", "ON, PN e unit", "Preço da ação", "ON (final 3) dá direito a voto. PN (final 4, 5 ou 6) dá preferência nos dividendos. Unit (final 11) é um pacote com ações dos dois tipos.", ""],
  ["bdr", "BDR", "Preço da ação", "Recibo negociado na B3 que representa ações de uma empresa com sede no exterior.", "Para BDRs o site mostra só o preço, porque a proporção entre recibo e ação não vem nos dados da CVM."],
  ["tesouraria", "Ações em tesouraria", "Preço da ação", "Ações que a própria empresa recomprou e guardou. Não recebem dividendos nem contam no valor de mercado.", "", /Ações em Tesouraria/i],
];

export const TERMOS = LISTA.map(([id, nome, grupo, texto, extra, contas]) => ({ id, nome, grupo, texto, extra, contas }));
export const termo = (id) => TERMOS.find((t) => t.id === id);
export const termoDaConta = (descricao) => TERMOS.find((t) => t.contas?.test(descricao));
