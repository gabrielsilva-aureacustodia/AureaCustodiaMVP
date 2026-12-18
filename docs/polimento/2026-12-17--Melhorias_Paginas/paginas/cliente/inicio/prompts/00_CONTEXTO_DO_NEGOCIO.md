# Contexto do negócio — Real Olímpico (AUREA CUSTODIA LTDA)

> Pacote único que acompanha **todo** pedido de mockup e de crítica feito fora daqui (GPT, Gemini, Grok).
> Quem criticar sem ler este arquivo não sabe o que é uma moeda guardada, uma trava por custódia ou um saldo.
> Fonte: `CLAUDE.md` do repositório e `docs/marca/BRANDBOOK_REAL_OLIMPICO.md` (lido integralmente em 17/12/2026).

## 1. O negócio em um parágrafo
O **Real Olímpico** é o lugar onde o colecionador guarda a moeda comemorativa olímpica **num cofre físico**, e pode
**negociá-la sem tirá-la de lá**, com um **recibo de custódia** no nome dele. A empresa responsável é a **AUREA
CUSTODIA LTDA** (CNPJ 68.071.452/0001-06). Hoje é **MVP de teste**: sete sócios usam contas de teste, não há cliente
real. Mesmo assim, toda tela deve ser pensada como se já tivesse cliente de verdade.

Duas moedas são negociáveis: **Entrega da Bandeira Olímpica (2012)** e **Direitos Humanos (1998)**. Ambas são moedas
reais de R$ 1,00, fotografadas do próprio cofre; **nenhuma moeda pode ser gerada ou desenhada do zero**.

## 2. Regras de negócio que aparecem na tela do cliente
- **Saldo disponível**: dinheiro na conta do cliente, usado para comprar e pagar taxas. Vem de depósito por Pix ou cartão.
- **Moedas em custódia**: quantas moedas do cliente estão guardadas no cofre.
- **Moedas à venda** e **moedas à compra**: anúncios abertos do próprio cliente.
- **Custódia**: R$ 2,00 por moeda por mês. A cobrança começa quando a moeda entra no cofre e segue um ciclo por moeda.
- **Trava por custódia**: moeda com custódia em atraso **não pode ser anunciada nem negociada** até pagar. A tela mostra
  o aviso "Custódia a pagar".
- **Comissão de negociação**: 0,5% + R$ 1,00 por moeda, cobrada dos **dois lados** (comprador e vendedor).
- **Mercado**: ofertas de venda e de compra de **todos** os clientes, por tipo de moeda. A "mediana" é um **valor
  estimado** (mediana de 24 h), não preço fixo.
- **Frete grátis** no primeiro envio, até 31/12/2026. Envio para custódia é feito pelos Correios.
- **Saque** é pedido pelo cliente e aprovado pela equipe.
- **Depósito** em conta: real, por Pix ou cartão, com limite por operação.

## 3. Quem usa a área do cliente (papéis)
| Papel | Quem é | O que precisa ver no `/inicio` | Limite |
|---|---|---|---|
| **Cliente** | colecionador que guarda e negocia | saldo, o que tem no cofre, o próximo passo e o mercado | é o público principal |
| **Sócio / CEO** | sócios; a conta do CEO é isenta de taxa, custódia e bloqueio | o mesmo painel, mais a certeza de que a conta própria não cobra taxa | usa a área do cliente como qualquer um, e tem `/admin` |
| **Gerente** | acompanha operação, atendimento e aprovações | o painel do cliente só para conferir o que o cliente vê | a rotina dele acontece em `/admin`, não aqui |
| **Operacional** | executa envios, cofre, saques e atendimento | nada do `/inicio`; a rotina é `/admin/logistica`, `/admin/saques`, `/admin/cs` | o painel do cliente não é a ferramenta dele |

Consequência para o desenho: o `/inicio` é **uma tela, para o cliente**. Gerente e operacional não precisam de uma
variação desta tela; precisam de atalhos no `/admin`. Sócio vê o mesmo que o cliente, com a diferença de isenção
explicada numa linha.

## 4. Brandbook — as regras que a tela tem de cumprir
Fonte integral: `docs/marca/BRANDBOOK_REAL_OLIMPICO.md`. Resumo das regras que mais pesam numa tela logada:

1. **Dado certo antes de bonito** (§1.3). Saldo, preço, taxa e prazo nunca ficam atrás de animação ou imagem.
2. **Confiança se mostra, não se promete** (§1.3, §11). Proibido: "100% seguro", "garantido", "rentável", "total
   segurança". Vocabulário proibido para descrever a plataforma: token, NFT, cripto, ativo, investimento, investidor,
   corretora, rentabilidade, retorno, lucro garantido. Use: **moeda, peça, recibo, comprovante de custódia, marketplace,
   comissão de negociação, valor estimado**.
3. **A moeda é a protagonista** (§1.3, §8.1). A face da moeda é a **foto real**. Nunca gerar moeda do zero.
4. **Uma ação dourada por tela** (§1.3 item 4, §4.5). O ouro é raro: um botão primário, um número principal em serifa,
   filetes de assinatura. Texto corrido nunca é dourado.
5. **Hierarquia** (§9.1): primário = `btn-gold`, uma por tela; secundário = `btn-outline`; neutro = `btn-ghost`;
   destrutivo = `btn-danger`, sempre com confirmação.
6. **Tom de voz** (§2): curador de cofre falando com colecionador. Frase curta (até ~20 palavras). **Verbo na frente do
   botão** ("Guardar moeda", "Ver recibo"). Número com unidade e formato brasileiro (`R$ 1.234,56`, `02/10/2026`).
   Segunda pessoa, "você". Interface: nada de "o usuário" nem "o cliente".
7. **Movimento informa, nunca decora** (§10). Entrada de componente em 220 ms, curva que assenta. Com "reduzir
   movimento" tudo para. Proibido: número contando até o valor, moeda girando sozinha em lista, confete.
8. **Toque** de 44 px no mínimo (§6). Alvo menor é reprovado no celular.
9. **Ícone nunca é a única pista**: sempre com texto ou `aria-label` (§7).
10. **Cofre e vitrine** (§1.2): a área logada é **cofre** (azul-noite, linha fina, números tabulares, nada que pisque).
    A **vitrine** (moeda como peça de museu) fica na landing e nos cartões de moeda.
11. **Cores**: noite (fundo, `#081226`–`#10203f`), ouro (`#c9a24b` como 500), pergaminho (`#f5f0e4`). **Aviso é bronze,
    não amarelo.** Neutro frio (cinza puro) não existe na marca.
12. **Tipografia** (§5): Newsreader (serifa) para títulos e números principais; Inter para interface e texto. Máximo
    de duas famílias.

## 5. A tela em questão: `/inicio` (painel do cliente, logado)
Ordem atual, de cima para baixo:
1. Cabeçalho (topo, fixo): menu, título "Painel Real Olímpico", sino de notificações, saldo, avatar, "Modo escuro",
   "Sair da conta".
2. Faixa de abertura escura: "Sua conta · data", **saldo disponível** em número grande, **um** botão dourado
   ("Enviar minha primeira moeda" se não tem moeda; "Ver o mercado agora" se tem), e três números: moedas em custódia,
   moedas à venda, moedas à compra.
3. Aviso de custódia a pagar (quando houver).
4. "O que você quer fazer": seis cartões de ação (comprar, vender, enviar para custódia, meus recibos, depositar em
   conta, mercado).
5. Filete com estrela.
6. "O mercado hoje": três indicadores da plataforma (moedas em custódia, volume negociado, última negociação) e dois
   cartões de moeda (foto real, história, maior oferta de compra, mediana, referência externa).
7. Flutuantes: botão de atendimento (canto inferior direito), pílula "Ver tutorial desta página", faixa de
   instalação do app (aparece no celular).

Medidas de referência: desktop 1280 px (container de 1200 px); celular 375 px; alvo mínimo 44 px.

## 6. Como ler este pacote
- Um pedido de mockup ou de crítica **sempre** vem com: este arquivo, a captura anotada da tela (com números de 1 a 9
  na imagem, legenda em `01_ANOTACOES_E_PROBLEMAS.md`) e, quando for mockup, a foto real da moeda.
- Não invente moeda, número, taxa, prazo, nem nova regra de negócio. Se a tela precisar de um dado que não existe, o
  mockup mostra o lugar e escreve "dado a definir".
- Critique com base neste contexto. Uma sugestão que quebra uma regra acima (ou o brandbook) é reprovada, mesmo que
  seja bonita.
