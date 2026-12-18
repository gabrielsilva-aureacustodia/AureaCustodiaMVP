# /inicio — botões e atalhos que faltam

> Cada item diz **de onde** o cliente partiria, **para onde** deve ir e **por quê**. Quem decide o que entra é a
> execução (`04_ANIMACOES_E_FUNCOES_NOVAS.md` e o plano). Nada aqui muda regra de negócio.

| # | Falta | Onde fica | Leva a | Por quê (o que o cliente faria) | Tipo de botão |
|---|---|---|---|---|---|
| 1 | **Chip do usuário não leva a lugar nenhum** | cabeçalho, avatar e nome | `/conta` (Minha conta) | o cliente procura o próprio perfil no nome; hoje o clique não faz nada | link |
| 2 | **"Moedas em custódia" não leva às moedas** | faixa, número 0 e cartão de hoje, número 263 | `/conta` (seção "Minhas moedas") | quem tem moeda quer ver quais são; o número sozinho não dá caminho | link no rótulo |
| 3 | **"Moedas à venda" não leva aos anúncios** | faixa | `/vender` (anúncios do próprio cliente) | depois de anunciar, o cliente precisa conferir ou retirar anúncio | link no rótulo |
| 4 | **"Moedas à compra" não leva às ordens** | faixa | `/compras` (ordens abertas) | mesma lógica: conferir ou cancelar ordem | link no rótulo |
| 5 | **Não há "Ver extrato"** | faixa, abaixo do saldo | `/conta/extrato` | depois de ver o saldo, a pergunta seguinte é "o que entrou e saiu" | link secundário (contorno) |
| 6 | **Não há "Sacar"** | faixa, ao lado de "Depositar em conta" | `/conta` (pedido de saque) | o cliente que tem saldo quer sacar; o saque hoje só está em "Minha conta" | botão de contorno (não dourado: o dourado é "Ver o mercado") |
| 7 | **Cartões de moeda não levam ao mercado daquela moeda** | cada cartão de moeda | `/mercado` com a aba da moeda selecionada | a moeda é o protagonista (brandbook §1.3 item 3); a pessoa vê a foto e quer ver quem vende | link na foto e no nome |
| 8 | **Cartões de moeda não têm "Vender esta" e "Comprar esta"** | rodapé de cada cartão de moeda | `/vender` ou `/compras` já com a moeda escolhida | o caminho mais comum é agir sobre a moeda que está na tela | botões de contorno, pares |
| 9 | **"Última negociação" não leva ao livro** | cartão de hoje | `/mercado` (livro da moeda da última negociação) | quem vê o preço quer ver a oferta que ele representa | link |
| 10 | **Não há atalho para "Minhas ofertas"** | faixa, "Moedas à venda/compra" | `/mercado` (seção "Minhas ofertas no mercado") | o cliente que tem anúncio abre a lista pelo número | ver item 3 e 4 |
| 11 | **Não há "Como funciona" a partir da primeira visita** | faixa, quando a conta é nova | tutorial da página (já existe) ou `/academy` | conta nova não sabe o que é custódia; hoje só aparece se a pessoa achar a pílula | link secundário na faixa, só para conta sem moeda |
| 12 | **Não há forma de ver a comissão antes de comprar** | cartão "Comprar moeda" | `/taxas` | o cliente precisa saber 0,5% + R$ 1,00 antes de comprar (comissão dos dois lados) | link pequeno no cartão |
| 13 | **Aviso de custódia a pagar não mostra quanto** | aviso "Custódia a pagar" | `/conta/faturas` | "pagar agora" sem valor não dá segurança; o valor já existe na fatura | texto com valor no aviso (não é botão novo) |
| 14 | **Nada leva à Academy a partir do painel** | faixa ou cartão "Ajuda" | `/academy` | o painel é o primeiro lugar onde a pessoa pergunta "o que eu faço agora" | link secundário no rodapé da página |

## Quem usa cada atalho (papéis)
- **Cliente**: itens 1 a 14, com prioridade para 2, 6, 7, 8 e 13.
- **Sócio / CEO**: os mesmos. A conta da Áurea e do CEO é isenta de taxa e de custódia; o item 12 precisa dizer
  isso em uma linha quando a conta for da casa (sem mudar a regra, que está em `isencao.ts`).
- **Gerente e operacional**: não precisam de nenhum destes atalhos aqui. Usam `/admin`.

## Restrições
- Nenhum atalho novo pode aparecer com a ação dourada: a dourada continua sendo "Ver o mercado agora" ou "Enviar minha
  primeira moeda" (brandbook §4.5).
- Nenhum botão novo pode gravar dado sem passar pelo servidor (regra do projeto: mutação via `mutateState`).
- Item 7 e 8 precisam de parâmetro na URL de `/mercado`, `/vender` e `/compras` para pré-selecionar a moeda. Esses
  parâmetros **não existem hoje**: entram como trabalho de execução, com teste.
