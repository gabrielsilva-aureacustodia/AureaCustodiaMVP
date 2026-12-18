# /inicio — inventário de botões, links e destinos

> Destino lido no código (`src/app/(app)/inicio/page.tsx`, `components/home/*`, `components/shell/*`,
> `components/atendimento/BotaoAtendimento.tsx`, `components/pwa/AvisoDeInstalacao.tsx`).
> **Clicado** = abri em produção e vi o resultado. **Não clicado** = não abri, para não gravar dado nem sair da conta.
> Os botões de ação (sair, aceitar termos, enviar, depositar) **não foram clicados** em produção.

## A. Cabeçalho (topbar, em todas as telas logadas)

| # | Elemento | Texto / rótulo | O que faz | Destino | Estado |
|---|---|---|---|---|---|
| A1 | botão de menu (celular) | "Abrir menu" | abre a gaveta de navegação | não muda de página | não clicado |
| A2 | sino | "Notificações" (com contagem quando há novas) | abre a caixa de notificações; cada item leva ao próprio destino | caixa + destino do item | **clicado**: abre o painel "Notificações" com a lista |
| A3 | chip do usuário | avatar, nome, "Saldo R$ …" | só mostra; não é link | — | não é botão (ver item 1 em `03_BOTOES_QUE_FALTAM.md`) |
| A4 | interruptor | "Modo escuro" (`role="switch"`) | troca tema claro e escuro | não muda de página | não clicado (muda preferência salva) |
| A5 | link | "Sair da conta" | encerra a sessão | `/entrar` | **não clicado** (encerra sessão) |
| A6 | faixa de termos (quando há aceite pendente) | "Aceitar termos" | grava o aceite da versão vigente | fica na página | **não clicado** (grava aceite) |
| A7 | faixa de termos | "Lembrar depois" | esconde a faixa na sessão | fica na página | não clicado |
| A8 | faixa de termos | "Ler termos" | abre os termos | `/termos` | não clicado |
| A9 | faixa de termos | "Tabela de Taxas" | abre as taxas | `/taxas` | não clicado |

## B. Barra lateral (em todas as telas logadas)

| # | Rótulo | Destino | Observação |
|---|---|---|---|
| B1 | logo "Real Olímpico" | `/inicio` | ok |
| B2 | Início | `/inicio` | marcado como atual |
| B3 | Mercado | `/mercado` | seção "Negociar" |
| B4 | Compras | `/compras` | seção "Negociar" |
| B5 | Vendas | `/vender` | seção "Negociar" |
| B6 | Envios | `/envios` | seção "Meu acervo" |
| B7 | Recibos | `/recibos` | seção "Meu acervo" |
| B8 | Atendimento | `/atendimento` | seção "Conta" |
| B9 | Notas fiscais | `/conta/notas` | seção "Conta" |
| B10 | Minha conta | `/conta` | seção "Conta" |
| B11 | Academy | `/academy` | fora das seções |
| B12 | Administração | `/admin` | só aparece para quem tem acesso à equipe |

Observação: a barra lateral tem **11 itens** para o cliente. Para quem é cliente comum, "Academy" e "Notas fiscais" são os
menos usados; "Recibos" e "Minha conta" são as duas entradas que o cliente mais procura.

## C. Conteúdo da página

| # | Elemento | Texto | O que faz | Destino | Estado |
|---|---|---|---|---|---|
| C1 | botão dourado (faixa) — **sem moeda** | "Enviar minha primeira moeda" | leva ao primeiro envio | `/envios` | verificado no código (`ResumoDaConta.tsx`) |
| C2 | botão dourado (faixa) — **com moeda** | "Ver o mercado agora" | leva ao mercado | `/mercado` | verificado no código; é o que aparece hoje (a conta tem 0 moedas, então mostra C1) |
| C3 | link no aviso de custódia | "Pagar agora" | leva às faturas para pagar a custódia | `/conta/faturas` | verificado no código (`AvisoDebitoCustodia.tsx`); aparece quando há moeda com custódia a pagar |
| C4 | cartão de ação | "Comprar moeda" — "Veja ofertas de venda e de compra, ou publique a sua." | leva às compras | `/compras` | verificado no código |
| C5 | cartão de ação | "Vender moeda" — "Anuncie uma ou várias moedas, ou venda direto para uma oferta de compra." | leva às vendas | `/vender` | verificado no código |
| C6 | cartão de ação | "Enviar moeda para custódia" — "Envie suas moedas para custódia com total segurança." | leva ao envio | `/envios` | verificado no código; **texto com promessa proibida** (`01_ANOTACOES…`, item 3) |
| C7 | cartão de ação | "Meus recibos" — "Acesse e gerencie seus recibos digitais de forma fácil." | leva aos recibos | `/recibos` | verificado no código |
| C8 | cartão de ação (é **botão**, não link) | "Depositar em conta" — "Adicione saldo à sua conta por Pix ou cartão para negociar na plataforma." | abre o depósito; se o cadastro não estiver completo, abre antes o cadastro | modal de depósito (ou cadastro) | verificado no código (`HomeBlocks.tsx`); **não clicado** (abriria o formulário de pagamento) |
| C9 | cartão de ação | "Mercado" — "Acompanhe as ofertas de venda e de compra e os gráficos." | leva ao mercado | `/mercado` | verificado no código |
| C10 | indicadores | "Moedas em custódia", "Moedas à venda", "Moedas à compra" (faixa) | **não são botões**; só mostram o número | — | ver `03_BOTOES_QUE_FALTAM.md` |
| C11 | indicadores | "Moedas em custódia", "Volume negociado", "Última negociação" (mercado de hoje) | **não são botões** | — | ver `03_BOTOES_QUE_FALTAM.md` |
| C12 | cartões de moeda (2) | foto da moeda, que inclina com o mouse | **não levam a lugar nenhum** | — | verificado no código (`BlocosDeMoedas.tsx`, `MoedaRealista interativa`) — ver `03` |
| C13 | flutuante de atendimento | ícone de balão | abre "Fale com a equipe" com "Sobre o quê?" (Dúvida, Pedido, Reclamação), formulário e "Fechar atendimento" | painel na própria página | **clicado**: abre o painel; resposta aparece em Atendimento |
| C14 | pílula (desktop) | "Ver tutorial desta página" | abre "Dicas desta página" (passos da tela) e "Fechar tutorial" | painel na própria página | **clicado**: abre a lista de passos |
| C15 | botão "?" (celular) | "Ver tutorial desta página" | mesmo que C14 | painel na própria página | verificado no código (`TutorialAdmin`/tutorial do cliente); não clicado no celular |
| C16 | banner de instalação (celular) | "Como instalar" | abre as instruções do navegador para instalar | painel de instruções | verificado no código (`AvisoDeInstalacao.tsx`); não clicado |
| C17 | banner de instalação (celular) | "Agora não" | esconde por 7 dias (30 nas vezes seguintes) | fica na página | verificado no código; não clicado |
| C18 | botão de instalação nativa (quando o navegador permite) | "Instalar" | instala o app | — | só aparece em Android com evento nativo |

## D. Resumo de contagem
- Links que **levam a outra tela**: 5 cartões de ação (C4, C5, C6, C7, C9) + 1 botão da faixa (C1 ou C2, conforme a
  conta) + 1 link do aviso (C3) + 11 itens da barra lateral para o cliente (B1 a B11) + 2 links da faixa de termos (A8, A9)
  = **20 destinos de navegação**. O cartão de depósito (C8) é botão e abre painel, não conta aqui.
- Ações que **abrem painel** na própria página: sino, atendimento, tutorial, depósito, instalação = **5**.
- Ações que **gravam dado**: sair (A5), aceitar termos (A6), instalar (C18). Nenhuma foi clicada nesta rodada.
- Elementos que **parecem** clicáveis e não são: os 6 indicadores (C10, C11) e os 2 cartões de moeda (C12).
