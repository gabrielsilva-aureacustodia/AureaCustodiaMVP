# Prompt GPT — mockup principal do /inicio, desktop

> Anexos (nesta ordem): (1) `prints/anotados/inicio-desk-topo-anotado.png` — estado atual com as marcações 1 a 9;
> (2) `public/moedas/moeda-entrega-da-bandeira-2012.png` — foto real da moeda (não redesenhar).
> Acompanha sempre: `00_CONTEXTO_DO_NEGOCIO.md` (colar o conteúdo ou anexar).
> Esforço: **Alta**. Texto final: `One image, aspect ratio 16:9, the largest size available, highest quality. No device frame, flat screenshot.`

## Texto do pedido (colar)

Flat high-fidelity UI mockup of the logged-in home page ("Painel") of a Brazilian web platform called "Real Olímpico", a
custody service for commemorative coins. Desktop browser width, flat screenshot, no device frame, no perspective.

Use the attached screenshot as the **current state** and keep its information architecture, but redesign the layout to fix
the numbered problems: (1) the account balance shows twice; (2) two different things labeled "Moedas em custódia"; (3) a
promise "com total segurança" that must go; (4) a floating chat button covers content; (5) a floating help pill covers
content; (6) a "10 s" jargon badge; (7) "Mediana dos anúncios à venda" jargon; (8) a long small grey reference label; (9)
an install banner covers the content on mobile.

Layout, top to bottom, in Brazilian Portuguese with these exact labels:
- Top bar (height 64): sidebar toggle, page title "Painel Real Olímpico", bell icon, user name "Nome do cliente" with a
  small label "Saldo" and the value "R$ 0,00" shown **once only** here, a "Modo escuro" toggle, "Sair da conta" link.
- Hero band (full content width, dark navy with a faint concentric guilloché pattern, 20px radius): small uppercase label
  "SUA CONTA · QUINTA-FEIRA, 17 DE DEZEMBRO" in gold; below it "Saldo disponível" in small text and the big balance
  "R$ 0,00" in a serif numeral (the centavos smaller); the single gold button "Enviar minha primeira moeda" on the right;
  under a thin gold rule, three numbers with labels "Moedas na sua custódia 0", "Moedas à venda 0", "Moedas à compra 0".
- Section "O QUE VOCÊ QUER FAZER": six action cards in a 3-column grid, each with a line icon, a serif title and one line
  of text: "Comprar moeda", "Vender moeda", "Enviar moeda para custódia" (text: "Envie suas moedas para o cofre. Você recebe o
  recibo de custódia."), "Meus recibos", "Depositar em conta", "Mercado".
- Section "O MERCADO HOJE": three indicator cards: "Moedas guardadas no Real Olímpico 263", "Volume negociado R$ 15.730,00",
  "Última negociação R$ 150,00 · Entrega da Bandeira Olímpica" (no "10 s").
- Two coin cards side by side: left "Moeda dos Direitos Humanos", right "Moeda da Entrega da Bandeira". Each has a circular
  placeholder labeled "foto real da moeda" (use the attached coin photo for the right card only if it stays legible; never
  redraw the coin), a short history line, "Valor estimado (mediana de 24 h)" with value, "Maior oferta de compra" with value,
  and "Referência: flor de cunho (loja externa)" in readable 13px text. Under each coin card, a row of three quiet links:
  "Ver ofertas", "Vender esta", "Comprar esta".
- Chat help button: a small gold-outline circle in the bottom-right, **not overlapping any text** (leave space for it).

Palette (hex, exactly): navy background #081226, panels #0d1b35 and #10203f, gold #c9a24b for hairlines and one primary
button (#e3b95c to #c9a24b gradient), gold text for numbers #e3b95c, text #f2ede0, muted text #b3c1da, pergamino #f5f0e4 for
the light theme preview. Typography: Newsreader-style serif for titles and big numbers; Inter-style sans for interface text.
Only one gold filled button on the whole screen. Radius 14px on cards, 10px on buttons. Generous spacing on a 4px grid.

Register: a quiet, precise vault interface (the "cofre" side of the brand), with the coin as a museum piece in its card. No
glow, no confetti, no decorative sparkles, no stock photography, no 3D, no crypto or blockchain imagery.

Avoid: text inside the image beyond the labels listed above; misspelled words; lorem ipsum; invented brand logos; more than
one filled gold button; drop shadows everywhere; purple, neon green or electric blue; a generated or redrawn coin; a
floating element over text; the words "token", "NFT", "cripto", "ativo", "investimento", "rentabilidade", "100% seguro".

## Depois de gerar
1. Baixar o original sem clique de download (`baixar_gerado.sh gpt <permalink> <saida.png>`), guardar em
   `mockups/principal/inicio-desktop-principal.png` e o pedido em `prompts/`.
2. Conferir dimensões (1672×941 esperado) e as cinco checagens: nº de botões dourados, palavras proibidas, moeda sem
   redesenho, texto legível, nada sobre texto.
3. Registrar em `mockups/principal/README.md`: data, esforço, link, o que ficou bom e o que falhou.
