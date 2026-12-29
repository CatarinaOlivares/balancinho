# Plano: página do ticker para leigos

Piloto: ITUB4. Situação em 28/12/2026: fases 1, 2 e 3 prontas. O teste com 3 leitores foi dispensado pela dona do repositório. Continuação: [comparar, replicar e facilitar a leitura](plano-comparacao-e-bancos.md).

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Repositório | `origin` é o fork `CatarinaOlivares/balancinho`; `upstream` é o original |
| Fluxo | Uma branch por fase. Só o merge na `main` publica, e quem decide o merge é a dona do repositório |
| Preço | De 3 meses a 10 anos, à escolha, ajustado por desdobramentos e bonificações, como no Google |
| Navegação | Índice de texto fixo à esquerda, que destaca a seção em leitura; no celular, uma linha fina sob o topo |
| Resultados | 1 e 2 anos por trimestre; 5 e 10 anos por ano |
| Proventos | Total pago por ano, em reais, tirado do fluxo de caixa. Sem valor por ação |

## O que foi verificado

| Fonte | Resultado |
|---|---|
| Testes atuais | 18 de 18 passam; 340 empresas geradas, 20 delas bancos |
| CVM, conjunto IPE | Viável. ZIP de 2 MB por ano, com data, categoria, assunto e link. Itaú em 2026: 169 documentos, 8 fatos relevantes |
| Banco Central, IF.data | Viável, com dados do 3T26. Índice de Basileia: Itaú 15,4%, BB 13,4%, Bradesco 16,0%, Santander 15,1% |
| Proventos pagos | Presentes no fluxo de caixa dos quatro bancos, de 2021 a 2025 |
| Preço de fim de ano | Viável pelos arquivos diários da B3 (0,3 MB cada), sem baixar os anuais (47 a 100 MB) |

### Problemas encontrados que mudam o projeto

1. **Preço antigo não é comparável.** O BB foi de R$ 55,39 (2023) para R$ 24,17 (2024), mas o número de ações dobrou. No Itaú, as ações passaram de 9,8 para 11,0 bilhões em 2025. Resolvido na fase 1: o preço antigo é dividido pela proporção de cada evento. Conferido com o Google: BBAS3 a R$ 26,16 em 02/08/2024.
2. **Falta um trimestre das perdas com crédito do Itaú.** O 4T25 fica vazio porque o nome da conta mudou entre os documentos. Resolvido na fase 1. O Santander não abre essa conta, então fica sem o número.
3. **Contas de bancos não são comparáveis entre si.** O Itaú põe perdas com crédito e tarifas dentro da intermediação financeira; os outros três, fora. Cada banco pode ser comparado com o próprio passado, não com os demais, nessas linhas.
4. **"Receita" confunde em banco.** A frase atual "de cada R$ 100 vendidos" não faz sentido para eles.
5. **`fontes/` na raiz não seria publicada**, porque só `site/` vai ao ar, e `site/dados/` é apagada a cada atualização. O lugar é `site/fontes/`.
6. **O primeiro código do Itaú é ITUB3**, pela ordem alfabética. Um `indice.json` liga o código CVM (19348) ao arquivo `ITUB4.json`; também evita erro 404 em quem não tem ficha.
7. **Âncoras `#secao` quebram a navegação**, porque o `#` já escolhe a tela. O índice da página usará botões com `scrollIntoView`.
8. **Os arquivos da CVM ficam em cache por uma semana no GitHub.** O IPE precisa ser baixado todo dia, ou os fatos chegam com até 7 dias de atraso.

## Como a página fica

| # | Pergunta da seção | Conteúdo no ITUB4 | Fase |
|---|---|---|---|
| 1 | O Itaú está ganhando mais ou menos? | Até 4 frases, cada uma contra o trimestre anterior e um ano antes | 1 |
| 2 | O que aconteceu recentemente? | Até 3 fatos, com data e link | 2 (curados), 3 (automáticos) |
| 3 | Como está a saúde do banco? | Até 6 números, cada um com "como ler" | 1 e 3 |
| 4 | Como foram os últimos 5 trimestres? | Um gráfico por pergunta, com a conclusão no título | 1 |
| 5 | Quanto custa a ação? | Preço em 5 anos, valor de mercado e proventos por ano | 1 e 3 |
| 6 | O que dizem os especialistas? | Até 3 opiniões à vista, as demais e os estudos recolhidos | 2 |
| 7 | Quer se aprofundar? | Recolhido: balanço, demonstrações e método | 1 |

Exemplo do resumo, com os números do 3T26:

> O Itaú lucrou R$ 12,2 bi. É 2,1% a mais que no trimestre anterior e 8,1% a mais que um ano antes.

**Números para bancos:** lucro líquido, ROE, perdas com crédito, patrimônio, Índice de Basileia e resultado da intermediação.
**Empresas em geral:** receita, lucro, margem líquida, ROE, dívida líquida/EBITDA e caixa da operação.
**Seguradoras:** receita, lucro, ROE e patrimônio.

**Regras das frases automáticas**

- Variação menor que 2% é "ficou estável".
- Se faltar um dos períodos, a frase omite essa comparação; se faltar o valor atual, a frase some.
- Prejuízo não gera porcentagem: diz "saiu de lucro para prejuízo".
- As frases descrevem; nunca dizem "bom para comprar", "barato" ou "caro".

**O que sai ou muda de lugar:** o botão Trimestral/Anual vai para o aprofundamento; os gráficos caem de 12 para 5 trimestres; margem líquida e receita saem do destaque nos bancos.

## Fase 1: reorganizar com os dados que já existem

**Arquivos**

- `site/leitura.js` (novo): funções puras que geram frases, conclusões dos gráficos e a lista de números por tipo de empresa.
- `site/app.js`: `paginaEmpresa` na nova ordem, índice, progresso de leitura e `details` no aprofundamento.
- `site/grafico.js`: aceitar a conclusão como título, com o nome da medida abaixo.
- `site/termos.js`: verbetes de intermediação financeira e perdas com crédito.
- `site/estilo.css`: coluna de leitura, progresso, transições e respeito a `prefers-reduced-motion`.
- `testes/leitura.test.mjs` (novo).

**Testes:** alta, queda, estabilidade, prejuízo, dado `null` e trimestre faltando; as frases do ITUB4 conferidas com o balanço; conferência visual em 360 px e no computador, com ITUB4, WEGE3 (geral), uma seguradora e um BDR.

**Riscos:** a mudança atinge as 340 empresas, não só o Itaú. Frase automática errada é pior que frase ausente, daí as funções puras e testadas.

**Pronto quando:** as seções 1, 3, 4, 5 e 6 funcionam nos quatro casos acima, nada rola para o lado em 360 px, todos os testes passam e você aprovou a leitura.

## Fase 2: ficha do ITUB4 e selos de fonte

**Arquivos**

- `site/fontes/ITUB4.json`, `site/fontes/indice.json` e `site/fontes/estudos.json` (novos).
- `site/app.js`: seções de fatos, opiniões e estudos; selos "Oficial", "Imprensa" e "Opinião".
- `prompts/atualizar-ficha.md` (novo): o prompt fixo abaixo.
- `testes/fontes.test.mjs` (novo).

**Formato**

```json
{
  "ticker": "ITUB4",
  "cvm": "19348",
  "consultadoEm": "2026-12-27",
  "revisadoEm": null,
  "itens": [
    {
      "tipo": "fato",
      "data": "AAAA-MM-DD",
      "autor": "Nome da casa, do veículo ou da empresa",
      "resumo": "O que aconteceu, com palavras próprias.",
      "argumento": null,
      "precoAlvo": null,
      "link": "https://…",
      "consultadoEm": "2026-12-27"
    }
  ]
}
```

- Com `revisadoEm: null`, o site ignora a ficha. É a trava que garante sua revisão antes de publicar.
- `argumento` é obrigatório em opinião. `precoAlvo` só existe em opinião, em reais por ação.
- Opinião com mais de 90 dias, ou anterior ao último balanço, recebe aviso com a data.
- Preço-alvo aparece só no aprofundamento, sempre com autor e data, sem média nem comparação com o preço atual.

**Testes:** campos obrigatórios, datas válidas e não futuras, link `https`, tamanho máximo do resumo (280 caracteres), índice coerente com os arquivos, página sem ficha igual à da fase 1.

**Riscos:** link que sai do ar; resumo próximo demais do original; matéria fechada para assinantes. Contra os dois últimos, vale a sua revisão.

**Pronto quando:** a ficha foi revisada por você, cada item abre a fonte certa e um ticker sem ficha não mostra espaço vazio nem erro no console.

### Prompt fixo de atualização

```text
Atualize a ficha de {TICKER}. Última consulta: {DATA}.

1. Faça no máximo 3 buscas: (a) fatos relevantes e resultados, (b) notícias,
   (c) opiniões de analistas. Só interessa o que foi publicado depois de {DATA}.
2. Abra a fonte antes de citar. Sem acesso ao texto, descarte o item.
3. Resuma com palavras próprias em até 280 caracteres. Não copie frases.
4. Separe fato (aconteceu e pode ser conferido) de opinião (alguém avalia ou prevê).
5. Dado que não estiver na fonte é null. Não estime, não recomende compra ou venda.
6. Responda só com um array JSON de itens novos, com os campos: tipo, data, autor,
   resumo, argumento, precoAlvo, link, consultadoEm. Sem novidade, responda [].
```

Não envie a ficha atual junto: a data da última consulta já basta para evitar repetição e economiza tokens.

## Fase 3: automatizar

Ordem pelo ganho para o leitor:

1. **Proventos por ano:** soma das linhas de dividendos e JCP pagos no fluxo de caixa. Exclui as pagas a não controladores e a linha "Juros Pagos" do Bradesco, que é de dívidas.
2. **Fatos relevantes (IPE):** os 3 últimos em 12 meses, para todas as empresas. Se houver fatos curados, eles têm prioridade, porque explicam melhor.
3. **Índice de Basileia (IF.data):** código do conglomerado por banco. Itaú C0080099, BB C0080329, Bradesco C0080075, Santander C0080185.

**Arquivos:** `scripts/proventos.mjs`, `scripts/fatos.mjs`, `scripts/capital.mjs` e `scripts/conglomerados.json` (novos); `scripts/atualizar.mjs`, `scripts/cotacoes.mjs`, `site/app.js`, `.github/workflows/publicar.yml` (se o cache exigir); um arquivo de teste por script.

**Testes:** valores fixos conferidos na fonte. Itaú pagou R$ 48,3 bi em 2025; "Juros Pagos" do Bradesco fica de fora; Basileia do Itaú no 3T26 é 15,4%.

**Riscos:** Banco Central ou IPE fora do ar. Como já ocorre com a B3, a falha gera aviso no log e o site sai sem aquele dado. O nome das contas de proventos varia: quem não casar fica `null`, e o log mostra quantas empresas ficaram de fora.

**Pronto quando:** a atualização completa roda no GitHub, cada fonte pode falhar sem derrubar as demais e os números do ITUB4 batem com os documentos oficiais.

## Teste com leitores (entre as fases 3 e 4)

Três pessoas leigas, no próprio celular, sem ajuda. Depois de ler, respondem sem voltar à página:

1. O lucro do Itaú subiu ou caiu em relação a um ano antes?
2. O que é o ROE, com as suas palavras?
3. Cite uma coisa que aconteceu recentemente com o banco.

Anotar também onde cada pessoa parou de ler e o que não entendeu.

**Avança se** pelo menos 2 das 3 acertarem cada pergunta e pelo menos 2 chegarem à seção 5. Caso contrário, corrigir a seção em que pararam e repetir.

## Fase 4: replicar

BBAS3, BBDC4 e SANB11: uma ficha por banco e conferência manual dos números. O SANB11 exige atenção, porque é uma unit (pacote de ações ON e PN) e tem contas do 4T25 vazias na demonstração. Só depois, energia elétrica e saneamento, nesta ordem (etapa 5 do [plano de comparação](plano-comparacao-e-bancos.md)).

**Arquivos:** `site/fontes/*.json` e ajustes pontuais nos scripts.
**Testes:** os mesmos da fase 3, com valores fixos de cada banco.
**Riscos:** o leitor comparar linhas que não são comparáveis (problema 3). A nota de cálculo precisa dizer isso.
**Pronto quando:** os quatro bancos passam nos testes e nenhum exige código específico em `app.js`.

## Pendências suas

- Ativar o Pages no fork (*Settings → Pages → Source: GitHub Actions*) e os workflows na aba *Actions*. Hoje o Pages está desligado. Necessário até o teste com leitores.
