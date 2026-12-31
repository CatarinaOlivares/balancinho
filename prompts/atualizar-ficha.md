# Atualizar a ficha de um ticker

Troque `{TICKER}` e `{DATA}` (o `consultadoEm` da ficha) e envie só o texto abaixo. Não anexe a ficha atual: a data já evita repetição.

```text
Atualize a ficha de {TICKER}. Última consulta: {DATA}.

1. Faça no máximo 3 buscas: (a) fatos relevantes e resultados, (b) notícias,
   (c) opiniões de analistas. Só interessa o que foi publicado depois de {DATA}.
2. Abra a fonte antes de citar. Se não conseguir ler o texto, descarte o item.
   Para leis e decisões, confirme a situação atual em fonte oficial.
3. Escreva para leigos, com palavras próprias, em até 280 caracteres. Não copie frases.
4. Separe fato (aconteceu e pode ser conferido) de opinião (alguém avalia ou prevê).
   Entre as opiniões, inclua pelo menos uma discordante, se houver.
5. Dado que não estiver na fonte é null. Não estime nem recomende compra ou venda.
6. Responda só com um array JSON de itens novos, com os campos:
   tipo ("fato" ou "opiniao"), origem ("oficial", "imprensa" ou "casa"),
   data, autor, titulo, resumo, argumento, precoAlvo, prazo, link, consultadoEm.
   Em opinião sobre um balanço, inclua também trimestre, com o último dia dele
   (exemplo: "2026-09-30").
   Em fato que cita um prazo futuro, inclua valeAte, com o último dia em que o texto
   continua certo (exemplo: "2027-01-28").
   Em fato, argumento e precoAlvo são null. Sem novidade, responda [].
```

Se a ficha tiver `dividendos` ("Origem dos dividendos"), confira também cada ponto: o que mudou desde {DATA} na regra de distribuição, nos ganhos que não se repetem, nos investimentos e nas concessões ou contratos.

Se um trimestre ou ano novo fugir do padrão e a fonte disser por quê, acrescente uma nota curta em `notas` (as regras estão no `CLAUDE.md`).

Depois:

1. Junte os itens novos em `site/fontes/{TICKER}.json`, atualize `consultadoEm` e volte `revisadoEm` para `null`.
2. Rode `npm run teste` e confira a página com `npm run servir`. O rascunho só aparece no seu computador.
3. Abra cada link, corrija o que for preciso e preencha `revisadoEm` com a data de hoje. Só então a ficha aparece no site publicado.
