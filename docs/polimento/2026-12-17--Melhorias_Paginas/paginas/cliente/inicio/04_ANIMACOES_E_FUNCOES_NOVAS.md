# /inicio — animações, elementos e funções novas

> Regras que valem para tudo daqui (brandbook §10 e método): **movimento informa, nunca decora**; só `transform` e
> `opacity`; 150 a 400 ms; curva `--ro-curva-saida` para o que chega; com "reduzir movimento" tudo para (os tokens
> `--ro-dur-*` valem 0). **Proibido**: número contando até o valor, moeda girando sozinha, confete, parallax em texto.

## A. Animações

| # | Animação | Onde | O que informa | Duração | Já existe? | Decisão |
|---|---|---|---|---|---|---|
| A1 | entrada dos blocos (assentam uma vez, com atraso de 50 ms entre eles) | cartões de ação, indicadores, cartões de moeda | ordem de leitura da página | 220 ms | **sim** (`home.css`, `inicio-assenta`) | manter; testar com reduzir movimento |
| A2 | pulso na última negociação quando o valor muda | cartão de hoje | "chegou negociação nova" | 500 ms, uma vez | **sim** (`pulse`, chave pelo texto) | manter, reduzir para 220 ms |
| A3 | inclinação da moeda com o mouse | cartões de moeda | a moeda é a peça (§1.3 item 3) | contínuo, só com mouse | **sim** (`MoedaRealista interativa`) | manter; **no celular, não**; reduzir movimento = parada |
| A4 | aviso "Custódia a pagar" entra com fade | faixa e aviso | pede atenção sem gritar | 220 ms, opacidade | não | criar; é a única animação de aviso |
| A5 | faixa de instalação sobe de baixo | celular, banner | "tem uma opção nova" | 220 ms, `translateY 8px` + opacidade | não | criar; só na segunda visita, nunca na primeira |
| A6 | foco visível nos cartões (anel `--ro-foco`) | todos os cartões e botões | navegação por teclado | instantâneo | parcial | completar nos cartões de moeda |
| A7 | cartão de ação sobe 2 px no hover (cartão interativo) | cartões de ação | "isto leva a algum lugar" | 150 ms | **sim** (`.block`) | manter |

**Não criar**: contador de saldo, pulso no saldo, confete ao comprar, moeda girando sozinha no celular.

## B. Elementos novos (propostos)

| # | Elemento | Onde | Para que | Papel que mais usa |
|---|---|---|---|---|
| B1 | linha "Saldo disponível" com link "Ver extrato" | faixa | ver o que entrou e saiu | cliente |
| B2 | botão de contorno "Sacar" ao lado de "Depositar em conta" | faixa | sacar sem procurar | cliente |
| B3 | legenda de cada número com link ("Ver minhas moedas", "Ver meus anúncios") | faixa | o número leva à lista | cliente |
| B4 | cartão de moeda com rodapé: "Ver ofertas", "Vender esta", "Comprar esta" | cartões de moeda | agir sobre a moeda da tela | cliente |
| B5 | linha discreta "Conta da casa: sem taxa nem custódia" | faixa, só para conta isenta | evitar que o sócio ache que está sendo cobrado | sócio / CEO |
| B6 | cartão de primeiro passo para conta nova ("Guarde sua primeira moeda em 3 passos") | faixa, só sem moedas | mostrar a jornada, não só o botão | cliente novo |
| B7 | rodapé de ajuda com "Academy", "Taxas" e "Falar com a equipe" | fim da página | saída para o que a pessoa procura quando não acha | todos |
| B8 | selo de "Custódia em dia" com data da próxima cobrança | faixa | tranquilidade com dado certo (§1.3 item 2) | cliente |

**Dado certo**: B8 usa a data do ciclo de custódia que já existe no domínio (`custodia-da-moeda.ts`). Não calcular data
na tela.

## C. Funções novas (não só visual)

| # | Função | Quem resolve | Observação |
|---|---|---|---|
| C1 | pré-selecionar moeda em `/mercado`, `/vender` e `/compras` por URL | cliente (parâmetro) | nenhuma regra nova; só leitura do tipo já existente |
| C2 | "Última negociação" leva ao livro daquela moeda | cliente | usa `lastTrade` do domínio |
| C3 | "Moedas à venda" e "Moedas à compra" levam aos próprios anúncios | cliente | filtro por `seller`/`buyer` já existe em `/mercado` ("Minhas ofertas") |
| C4 | aviso de custódia mostra o valor da fatura em aberto | cliente | valor vem da fatura, não é calculado |
| C5 | notificação do sino ganha destino direto (já tem: `abrirItem`) | — | só verificar que cada tipo de notificação aponta para uma tela existente |

## D. Animações e funções por papel
- **Cliente**: A1 a A7; B1 a B4, B6, B8; C1 a C4.
- **Sócio / CEO**: as mesmas do cliente, mais B5 (linha de conta da casa).
- **Gerente e operacional**: nenhuma animação nova nesta tela; o foco deles é `/admin`.
