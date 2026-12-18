# Prompt GPT — cinco variações do mockup do /inicio, desktop

> Mesmos anexos e mesmo `00_CONTEXTO_DO_NEGOCIO.md` do `01`. Cada variação é uma **direção** diferente, com o mesmo
> conteúdo real (saldo, custódia, seis ações, mercado, duas moedas). Gerar em abas paralelas (uma por letra). Esforço:
> **Alta**. Texto final: `One image, aspect ratio 16:9, the largest size available, highest quality. No device frame, flat screenshot.`

## Bloco comum (colar em todas)
Flat high-fidelity UI mockup, desktop width, flat screenshot, no device frame. Brazilian web platform "Real Olímpico", a
custody service for commemorative coins; logged-in client home page. Use the attached screenshot only for the **content**
(same numbers and labels). Labels in Brazilian Portuguese, exactly: "Saldo disponível", "Enviar minha primeira moeda",
"Moedas na sua custódia", "Moedas à venda", "Moedas à compra", "Comprar moeda", "Vender moeda", "Enviar moeda para
custódia", "Meus recibos", "Depositar em conta", "Mercado", "Moedas guardadas no Real Olímpico", "Volume negociado",
"Última negociação", "Valor estimado (mediana de 24 h)", "Maior oferta de compra", "Ver ofertas", "Vender esta", "Comprar esta".
Palette: navy #081226, #0d1b35, #10203f; gold #c9a24b and #e3b95c; pergamino #f5f0e4; text #f2ede0. **Exactly one filled gold
button**. Serif titles and numbers, sans interface text. Radius 14px cards, 10px buttons. 4px grid. No glow, no confetti, no
3D, no stock photos, no crypto imagery, no invented logos. The coin is a circular placeholder labeled "foto real da moeda" —
never redrawn. No text over text; the chat help button sits in a free corner.

## Variação A — "Cofre primeiro"
Layout: the hero band takes the full top; below it a single row of the three custody numbers as large serif figures; the
six actions become a compact horizontal strip of six icon buttons with labels underneath; the market is a single table
(list of coins with "Maior oferta de compra" and "Valor estimado") instead of cards; the two coin cards sit at the bottom.
Idea: the page reads as a vault statement — money and custody first, the market as a list.

## Variação B — "Hoje primeiro" (lista de pendências)
Layout: after the balance, a "Hoje" section lists what needs attention, one line each with a status pill: "Custódia a pagar",
"Moeda à venda sem oferta", "Recibo novo" (use 0 items when empty, with the empty state "Nada pendente hoje"). The six actions
move to a right-hand column. The market indicators and coin cards stay below. Gold only on the balance-side button.
Idea: the first thing read is what the person must do, not what they own.

## Variação C — "Vitrine das moedas"
Layout: the two coins are the hero: two large coin cards side by side at the top (the coin placeholders large, with history
and the three quiet links). The balance and custody numbers sit in a slim band under the coins. Actions and market indicators
below in two rows.
Idea: the coin is the protagonist (brandbook §1.3 item 3); the money comes right after the coin, not before.

## Variação D — "Duas colunas"
Layout: left column (about 40%) is the account: balance, custody numbers, "Ver extrato" link, "Sacar" outline button, "Depositar em
conta" outline button. Right column (about 60%) is the market: the three indicators and the two coin cards stacked. The six
actions appear as a row of compact cards under the header of the page.
Idea: money on the left, market on the right, as in an account app; good for a desktop with room.

## Variação E — "Mínima"
Layout: one dark band with the balance and the single gold button; below, a plain list of the six actions (text links with a
chevron, no cards); then the market as text lines with the two coin photos small on the right. No indicators as boxes: the
numbers are sentences ("Você tem 0 moedas na sua custódia.").
Idea: fewest elements possible; the page reads like a letter from the vault.

## Depois de gerar
1. Baixar os cinco originais sem clique de download e guardar em `mockups/variacoes/A-cofre-primeiro.png`,
   `B-hoje-primeiro.png`, `C-vitrine.png`, `D-duas-colunas.png`, `E-minima.png`.
2. Para cada uma, registrar em `mockups/variacoes/README.md`: a direção, o que ela resolve dos problemas 1 a 9, quem é o
   papel mais beneficiado (cliente, sócio, gerente, operacional) e o que ela piora.
3. Uma variação só vai para o código se resolver os problemas 1 a 9 sem criar um botão dourado extra e sem texto proibido.
