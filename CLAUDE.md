# Balancinho

Site estático que mostra os balanços das empresas da bolsa brasileira para leigos. O `README.md` explica como rodar e publicar; aqui fica o que é preciso saber para mexer no código.

## Regras de trabalho

- Commits têm só o dono do repositório como autor: sem coautores nem linhas de "gerado por".
- Pergunte antes de instalar ferramentas no computador.
- Todo push na `main` publica o site.
- Código, comentários, testes, commits e textos do site são em português.

## Comandos

- `npm run atualizar`: baixa os dados e recria `site/dados/` do zero. Os arquivos da CVM ficam em `.cache/` por 24 h (mude com `CACHE_HORAS`); as cotações são sempre baixadas de novo.
- `npm run teste`: `testes/dados.test.mjs` lê `site/dados/`, então rode `atualizar` antes. Os outros testes não dependem dos dados.
- `npm run conferir`: lê o site publicado e lista o que se atualizou sozinho e o que depende de uma pessoa (fichas, desdobramentos, pausa do GitHub). Não muda arquivos.
- `npm run servir`: http://localhost:4173 (mude com `PORT`).

`.cache/` e `site/dados/` não vão para o git.

## Onde fica cada coisa

- `scripts/atualizar.mjs`: lê os cadastros (FCA) e as demonstrações (ITR e DFP) da CVM, calcula os indicadores e grava `site/dados/indice.json` e `site/dados/empresas/<código CVM>.json`.
- `scripts/calculo.mjs`: regras de cálculo puras, testáveis sem baixar nada.
- `scripts/cotacoes.mjs`: preços da B3, valor de mercado, P/L e P/VP.
- `scripts/historico.mjs`: preços de até 10 anos (por dia, semana ou mês, conforme a idade), ajustados por desdobramentos e bonificações.
- `scripts/desdobramentos.json`: esses eventos, pelas quatro letras do código. Lista vazia quer dizer "conferida, sem eventos"; empresa ausente fica sem histórico. `codigos-antigos.json` liga o código de hoje ao anterior de quem mudou de nome (ISAE4 era TRPL4), para o histórico não começar na troca.
- `scripts/fatos.mjs`: 3 últimos fatos relevantes de cada empresa em 12 meses (CVM, conjunto IPE, baixado a cada execução).
- `scripts/capital.mjs`: Índice de Basileia e inadimplência (IF.data do Banco Central, relatórios 5 e 16). A inadimplência começa em março de 2025 e difere da que cada banco divulga. `scripts/conglomerados.json` liga o código CVM ao conglomerado prudencial. `banco-central.json` guarda os trimestres já baixados: só os 4 últimos e os que faltam são pedidos de novo, e o valor guardado entra se o serviço falhar. Para atualizar o arquivo, rode `node scripts/guardar-banco-central.mjs` depois de `atualizar`.
- `scripts/dividendos.mjs`: dividendos e JCP por ação em 12 meses (B3), pela data de corte. É a base do dividend yield. Para as empresas de `desdobramentos.json`, soma também por mês os últimos 24 meses, de outro serviço da B3; se a soma de 12 meses não bater com a do yield, o gráfico some e o log avisa. O serviço do yield demora a incluir cortes novos: diferença só dos últimos 5 dias é aceita, e o provento novo fica fora dos dois.
- `scripts/volumes.mjs`: volume por dia, semana e mês. `volumes.json` guarda o passado; para incluir uma empresa, rode `node scripts/gerar-volumes.mjs CÓDIGO` (alguns minutos).
- `scripts/multiplos.mjs`: P/L e P/VP de cada fim de ano desde 2020, só para empresas com histórico de preço conferido. Quem teve mais de uma classe de preferencial na bolsa precisa entrar em `PN_PRINCIPAL`.
- `scripts/pares.mjs`: comparação entre empresas dos grupos de `pares.json`, gravada em `pares` no JSON de cada uma. Medida que o grupo não tem some sozinha: inadimplência e Basileia só aparecem em bancos; dívida e margem EBITDA, só fora deles. `nota` explica diferenças entre as empresas do grupo.
- `scripts/proventos.mjs`: reconhece as contas de dividendos e JCP pagos no fluxo de caixa.
- `scripts/zip.mjs`: leitor de ZIP próprio.
- `scripts/tickers-corrigidos.json`: códigos de negociação, por código CVM. Valem mais que o cadastro da CVM: retire a empresa daqui quando o cadastro estiver certo.
- `site/leitura.js`: frases e conclusões em português a partir dos números; funções puras, testáveis no Node.
- `site/fontes/`: notícias e opiniões por ticker, revisadas à mão; `indice.json` liga o código CVM ao arquivo e `estudos.json` vale para todos. O prompt de atualização está em `prompts/atualizar-ficha.md`.
  - `dividendos`, opcional na ficha, vira o item "Origem dos dividendos" na seção de preço: até 4 motivos e 4 pontos de atenção, de até 180 caracteres, com fonte. Fica fechado, para não alongar a página. Número que muda todo dia não entra no texto.
  - `notas`, opcional na ficha, explica uma barra dentro do gráfico de receita ou de lucro: `medida`, `periodo` (fim do trimestre, ou do ano com `anual: true`), `texto` de até 40 caracteres, `fonte` e `link`. Só para barra que foge do padrão, com o motivo dado pela fonte. Aparecem no máximo 2 por gráfico.
- `site/nomes.js`: nome conhecido das empresas, pelo código CVM, e a busca. Empresa nova aparece com o nome da CVM até entrar em `CONHECIDOS`. A razão social continua na página, e "em recuperação judicial" é acrescentado ao nome sempre que a CVM o traz.
- `site/fichas.js`: ordenação, avisos de idade e validação das fichas.
- `site/app.js`: telas, busca e favoritas (no `localStorage`). `grafico.js`: gráficos. `formato.js`: números, datas e criação de elementos. `termos.js`: glossário.

## Decisões que devem ser mantidas

- Sem dependências: só Node 22+ e JavaScript puro no navegador, sem etapa de build.
- Valores das demonstrações são guardados em milhares de reais.
- Dado que falta vira `null`, nunca zero nem estimativa. Exemplo: sem depreciação informada, o EBITDA fica em branco em vez de sair igual ao EBIT.
- Receita entregue com despesas ou custos já descontados (contas negativas dentro de 3.01) fica `null` naquele período, menos em bancos. A demonstração completa continua como a empresa entregou.
- Consolidado tem preferência; o individual entra se não houver consolidado ou se ele estiver defasado. Os dois nunca se misturam no mesmo ano.
- O 4º trimestre é o ano menos os nove meses. Valores de 12 meses exigem quatro trimestres seguidos.
- Lucro e patrimônio dos indicadores são a parte dos acionistas da controladora.
- O código e o nome de uma conta podem mudar entre períodos: junte as séries antes de fazer subtrações.
- Bancos e seguradoras não têm EBITDA, dívida líquida nem liquidez.
- Algumas empresas informam a quantidade de ações em milhares, outras em unidades. `escalaAcoes` decide; na dúvida, não há valor de mercado.
- BDR mostra só o preço, porque a CVM não informa a proporção em relação às ações.
- O preço antigo é ajustado só por desdobramentos e bonificações, nunca por proventos. Se a B3 marcar um evento (EB ou EG) que não está em `desdobramentos.json`, o histórico some e o log avisa.
- Notícias e opiniões ficam em lista compacta: data em coluna própria, título, selo, autor e preço-alvo sempre à vista; resumo, argumento e link abrem ao tocar. A página não avisa que um item é antigo, só mostra a data; quem aponta os antigos (mais de 90 dias, opinião anterior ao balanço ou notícia com `valeAte` vencido) é o `npm run conferir`. Cada lista mostra até 4 itens (`A_VISTA` em `site/fichas.js`); os outros abrem no "+", em uma caixa menor.
- Ficha com `revisadoEm: null` é rascunho: aparece só em localhost. Nunca preencha essa data sem a revisão do dono do repositório. Resumos têm palavras próprias, e todo item tem autor, data e link.
- São 11 anos de arquivos da CVM. As demonstrações completas (`linhas`) guardam só os últimos 6 períodos, para o JSON ficar leve; os indicadores guardam todos.
- Períodos à escolha ficam em `JANELAS_RESULTADO` e `JANELAS_PRECO` (`site/leitura.js`). De 5 anos em diante, os resultados são anuais.
- Preço, evolução e comparação mostram só os gráficos principais. Os outros ficam em `listaAberta`: nome e conclusão à vista, gráfico ao tocar. Na evolução, os principais são os 2 primeiros de cada lista em `graficosLeigos`.
- Nas barras da evolução, só ficam em cor o último período e aquele com que a conclusão compara (`inicioComparado`); os outros ficam em cinza claro (`--contexto`), com o valor na dica. Prefira nomear o trecho dentro do gráfico (`grupos`) a explicar cores em texto. A régua do P/L e do P/VP mostra os fins de ano sem cor de bom ou ruim.
- No celular, os cartões de número viram uma lista (`estilo.css`) e os botões têm pelo menos 44 px. No máximo 6 números em destaque: para entrar um, sai outro.
- Na página da empresa, os títulos têm 2 ou 3 palavras e são neutros ("Dados financeiros"), sem perguntas nem adjetivos. O dado principal vem na primeira frase. As frases descrevem os números, sem recomendar nem projetar.
- Dividend yield e proventos por ano são contas diferentes: o primeiro é por ação, em 12 meses e pela data de corte; o segundo é o total pago no ano fechado. O gráfico de "Origem dos dividendos" usa a data de corte, não a de pagamento: a B3 informa só uma data de pagamento, mesmo quando o provento é pago em parcelas. Não divida um pelo valor de mercado para obter o outro.
- Na comparação entre pares, as medidas do balanço são do mesmo trimestre para todos. P/VP fica ao lado do ROE. A ordem das empresas é fixa: sem ranking, nota nem "melhor".
- Médias de vários anos (ROE em 5, lucro em 3) só usam anos fechados e somem se faltar um deles. Os limites de Graham (P/L até 15, P/VP até 1,5) não entram no site: seriam uma nota.
- P/L e P/VP antigos usam preço, quantidade de ações e balanço da mesma data, sem ajuste por desdobramento. Antes de 2020 a CVM não traz a quantidade de ações: não estime.
- Só o gráfico de preço tem eixo fora do zero (`ajustado`), e a página avisa. Gráfico de barras sempre começa no zero.
- Proventos por ação e IPE podem falhar sem derrubar a publicação: o log avisa e o dado some. No IF.data, valem os números guardados.
- Se a B3 falhar, o site sai sem preços. Se forem geradas menos de 200 empresas, o script falha e nada é publicado.
- Os títulos da lista inicial acompanham a rolagem por meio de uma cópia do cabeçalho (`comTitulosFixos`): `sticky` direto não funciona dentro de `.rola`, que rola para o lado.
- Logos vêm de `icons.brapi.dev` direto para o navegador do visitante, sem cópia no repositório: a brapi não publica licença para copiar os arquivos. Sem logo, ou com a brapi fora do ar, fica a inicial do nome (`inicial`).
- No site, crie elementos com `el()`, sem `innerHTML`: os nomes vêm de arquivos externos.
