# CLAUDE.md — Áurea Custódia / Real Olímpico

Contexto permanente deste repositório. Carregado automaticamente em toda sessão do
Claude Code. Leia antes de qualquer alteração.

## O que é este projeto

Plataforma da **AUREA CUSTODIA LTDA** (CNPJ 68.071.452/0001-06), nome fantasia
**Real Olímpico**: custódia física de moedas comemorativas olímpicas, marketplace de
negociação e, no futuro, crédito com garantia. Ambiente ainda é **MVP de teste** com
7 contas de sócios — não há cliente real.

Stack: **Next.js 15 (App Router) + React 19 + TypeScript strict**, publicado na Vercel.
Origem: refatoração do monolito `aurea-mvp-teste.html` (2.816 linhas num arquivo só).

## Comandos

```bash
npm install          # dependências
npm run dev          # servidor local em http://localhost:3000
npm run build        # build de produção (roda ANTES de todo commit)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
```

**Antes de qualquer commit: rodar `npm run build` e `npm run typecheck`.** O build da
Vercel falha no mesmo lugar; falhar localmente custa 10 segundos, falhar lá custa um
deploy quebrado.

Login: pelo Supabase Auth (e-mail e senha ou Google), contra o projeto real. A senha `12345678` das contas de
semente não vale desde 20/09/2026, e o estado fora de teste nasce vazio — não há contas de demonstração.
Para testar tela logada sem banco, ver `docs/polimento/plataforma/ferramentas/README.md`.

## Arquitetura — as três camadas e a regra que as separa

```
src/domain/     Regra de negócio PURA. Sem React, sem Next, sem I/O, sem async.
src/server/     Só roda no servidor. Persistência, sessão, Server Actions.
src/app/        Rotas do App Router (uma tela = uma URL).
src/components/ UI. Client Components.
src/lib/        Integrações externas (CoinGecko, jsPDF, SheetJS).
src/styles/     CSS global por área.
```

**Regra inviolável:** nada de `@/server/*` pode ser importado por um Client Component.
Esses módulos carregam segredos de ambiente e falam com Postgres/Redis; puxá-los para o
bundle do navegador vaza credenciais. O aviso está no topo de `src/server/state.ts`.

**Toda mutação de estado passa por `mutateState()`** (`src/server/state.ts`), dentro de
uma Server Action em `src/server/actions/`. O cliente pede; quem decide é o servidor.
No monolito a regra rodava no navegador e qualquer pessoa com o console aberto comprava
de graça — não regredir para isso.

**A chave do estado é versionada** (`STORE_KEY`, hoje `aurea-market-v8`), mas só vale para os stores
Redis e memória: com Postgres o estado vive em tabelas, migradas por `scripts/db-migrate.mjs`, e trocar a
chave **não** apaga nada. Fora de teste o estado nasce vazio (`estadoVazio()`), sem contas de semente.

**Com `POSTGRES_URL`, toda mutação também grava o ledger e a trilha de auditoria** na mesma
transação (`src/server/db/derivar.ts`, migration 003): lançamentos append-only com hash
SHA-256 encadeado (`src/domain/hash.ts`, `ledger.ts`). Saldo que mudar sem negociação,
depósito ou conta nova vira um lançamento `ajuste` visível — nunca some. A DRE
(`src/domain/dre.ts`) lê a receita desses lançamentos e **não tem alíquota nenhuma em
código**: os percentuais vêm de `aurea.parametros_contabeis`, preenchida pelo contador. Os
relatórios saem por `/relatorios` (só administradores) e por `/api/relatorios/*` —
contrato em `docs/API_RELATORIOS.md`, integração com Sheets/Excel em
`docs/INTEGRACAO_GOOGLE_SHEETS.md`.

**Toda comissão e toda custódia PAGA pedem NFS-e na mesma transação** (23/10/2026): `mutarEstado` grava os
pedidos em `aurea.nfse_emissoes` (migrations 044/045) a partir do diff, como o ledger — duas notas por negociação
(comprador e vendedor), uma por fatura que passou a paga, com a data e a hora do pagamento; **fatura em aberto
não gera nota nem imposto, jamais**. A tarifa de saque (no pedido) e a taxa de retirada (na retirada paga) saem
com o código da custódia, 11.04.01, e o saque recusado cancela a nota da tarifa (contador, 23/10/2026). O envio à Sefin Nacional (API gratuita, e-CNPJ A1 nas variáveis
`NFSE_CERT_*`, nunca no Git) roda depois, em `src/server/nfse/`; os códigos fiscais vêm das notas do contador e
moram só em `src/domain/nfse/codigos.ts`. Regras, fontes e decisões em `docs/fiscal-contabil/` — **decisão
fiscal ou de cobrança não se toma sem o Gabriel**.

**O painel administrativo vive em `/admin`** (route group `src/app/(admin)/`, frente C), com
layout, provider e CSS próprios — não carrega o `AppState` do cliente — e a mesma sessão do app,
sem segundo login. **O link da equipe é `/painel`** (`src/app/painel/`): sem sessão ou com conta fora
da equipe, `/admin/*` manda para lá, e nunca para `/entrar` ou `/inicio` — foi assim que o painel
publicado pareceu não existir em 14/09/2026 (RA-48). Quem pode o quê são papéis e permissões no banco (migration 020; catálogo em
`src/domain/admin/permissoes.ts`, upsertado pelo código): o menu esconde, mas **a página e cada
Server Action de `src/server/actions/admin/` conferem a permissão por conta própria**, e toda ação
do painel grava `admin.<area>.<verbo>` em `audit_log`. Quem está em `AUREA_ADMIN_EMAILS` (ou, sem
ela, nas contas do seed) e a tabela de membros não conhece entra como `dev` — nada tranca a equipe
para fora (RA-40). `/relatorios` redireciona para a Central de Resultados
(`/admin/resultados/*`), e as rotas `/api/relatorios/*` continuam no mesmo endereço. O atendimento
por WhatsApp (`/admin/cs`) fala com o provedor pela interface de `src/lib/mensageria/` — sem as
variáveis da Evolution, as respostas ficam registradas só no painel —, e as ações da ficha do
usuário (`/admin/usuarios/[email]`) não fazem conta própria: ajuste de saldo é o lançamento `ajuste`
que o ledger já deriva, e login, senha e bloqueio passam pelo Supabase Auth com a chave de serviço,
só no servidor. A bancada web (`/admin/bancada`) fecha a análise **pelo mesmo serviço da estação**
(`src/server/estacao/analise.ts`) — a fórmula do hash não muda —, e `/admin/configuracao` edita
taxas, catálogo e parâmetros que o site inteiro passa a ler (seção abaixo). O mapa das rotas e
permissões está em `src/app/(admin)/README.md`; o desenho, em `docs/PLANO_EXECUCAO_ADMIN.md`.

**Persistência é plugável** (`src/server/store/`) e escolhida por variável de ambiente,
nesta ordem: Postgres (`POSTGRES_URL`/`DATABASE_URL`) → Redis (`KV_REST_API_*` ou
`UPSTASH_REDIS_REST_*`) → memória. Só o Postgres resolve concorrência de verdade
(`SELECT … FOR UPDATE`). Em serverless sem banco externo o estado se recria a cada
cold start.

## Regras de negócio e os valores padrão combinados com os sócios

- Comissão de negociação: **0,5% + R$ 1,00 por moeda**, cobrada de **ambos os lados**
  (comprador e vendedor) (`TAXAS_PADRAO` em `src/domain/fees.ts`, com `FEE_PCT` e `FEE_FIXED`
  derivados em `constants.ts`). Em uma negociação de R$ 200,00: o comprador paga R$ 202,00, o
  vendedor recebe R$ 198,00 e a Áurea retém R$ 4,00.
- **A REGRA ÚNICA DA CUSTÓDIA (03/11/2026) — `src/domain/custodia-da-moeda.ts`.** Cada moeda tem UMA data, "paga até":
  a maior `coberturaAte` entre as faturas PAGAS do dono atual que a listam. Nada mais conta — nem plano, nem mês do
  calendário, nem fatura em aberto. A moeda negocia até as 23:59 do dia da cobrança seguinte (o dia depois do "paga até") e
  trava depois; a próxima cobrança é esse dia; o cron só emite o ciclo em curso que ainda não está cobrado (`cicloJaCobrado`).
  Trava, telas e cron leem as MESMAS funções, e `custodia-da-moeda.test.ts` confere, dia a dia, que as respostas batem.
  Fatura vira paga só por `quitarFatura` (`src/domain/quitar-fatura.ts`), e cobrança indevida já paga se devolve por
  `estornarFaturaPaga` (estorno no ledger + cancelamento da NFS-e). **Não existe renovação de plano nem cobrança no dia 1º:**
  o plano por mês do calendário (`pagoAteCompetencia`, renovação no cron) travou a moeda do Sidnei em 01/11/2026 e cobrou do
  Rogério a renovação de um envio sem moeda; saiu do código. O "plano" agora é só o pagamento antecipado do 1º mês de um
  envio: no aceite, `alimentarPlanoNaAnalise` liga a fatura de contratação às moedas aceitas com o primeiro ciclo delas.
- Custódia: **um plano só, mensal**, R$ 2,00 por moeda por mês
  (`custodiaMensalPorMoeda: 200`), sem prazo mínimo e sem parcelamento — decisão dos sócios de
  21/09/2026, que substituiu a de horas antes. O **ciclo mensal** (`origem: 'ciclo_mensal'`) cobra
  o mesmo preço de quem guarda moeda sem plano vigente. **A cobrança começa quando a moeda entra
  na guarda**, e não na virada do mês (`origem: 'entrada_no_acervo'`,
  `src/domain/cobranca-de-entrada.ts`, 25/09/2026): moeda registrada pelo painel — cadastro direto
  ou sem envio — nascia sem plano e sem fatura, ficava até 30 dias guardada de graça e, desde a
  trava de 23/09, presa, porque anunciar exige prova de pagamento e não havia o que pagar.
- **O ciclo de custódia é de CADA MOEDA, contado do dia em que ela foi aceita** (decisão do Gabriel
  de 02/10/2026; `src/domain/ciclo-custodia.ts`). Aceita em 02/10 — aprovada no painel ou na análise
  do envio —, a custódia corre de 02/10 independente do dia em que o cliente pagar, e a próxima
  cobrança é em 02/11, 02/12 e assim por diante, sempre no mesmo dia (dia 29-31 cai no último dia
  do mês curto). Quem não pagou até as 23:59 do dia do vencimento tem a moeda travada para
  negociação até pagar. **NÃO existe cobrança no dia 1º**: até 02/10/2026 um cron mensal cobrava o
  acervo inteiro por mês-calendário e cobrou o Rogério em 01/10, seis dias depois de ele pagar. Hoje
  o cron (`/api/cron/faturamento`, `vercel.json`) roda **todo dia** e só emite o que venceu naquele
  dia (`emitirFaturasDosCiclos`, `src/domain/cobranca-de-entrada.ts`). O dia é o de **Brasília**
  (UTC-3), não o do servidor. `competencia` ('AAAA-MM') virou "o mês em que o ciclo da moeda
  começa" e `coberturaAte` (migration 039) é o instante exato em que a guarda paga termina. O
  gateway não tem nenhuma assinatura recorrente: a cobrança é só fatura do nosso backend.
- **Cada lote (envio ou cadastro) é uma custódia própria**: `emitirFaturasDosCiclos` emite uma fatura por
  lote em cada ciclo, e o extrato mostra o lote (pedido do Gabriel, 05/10/2026).
- **Cadastro sem envio pode vir com o primeiro mês já pago** (Gabriel, 14/11/2026, depois do evento de lançamento, em que o Rogério vendeu moeda em mãos com o
  mês embutido no preço e improvisou com ajuste de saldo): a caixa "Primeiro mês de custódia já pago" grava `Envio.primeiroMesPago` (migration 050). Na ANÁLISE,
  só para as moedas aprovadas, `cobrarEntradaNoAcervo` cria a fatura de entrada já paga e uma entrada `custodia_recebida_fora` do mesmo valor — o saldo do cliente
  não muda, o ledger diz de onde veio e a NFS-e sai como de qualquer custódia paga. Moeda recusada não gera nada. O dinheiro físico fica com quem recebeu na venda:
  o repasse é decisão do Gabriel, não do sistema.
- **Caixa do cofre tem capacidade e tipo, e valem** (migration 040, `alocarNasCaixas` em
  `src/domain/admin/caixas.ts`): caixa cheia manda a moeda para a próxima do mesmo tipo com vaga, e moeda
  de um tipo não entra em caixa de outro. Sem vaga em nenhuma caixa do tipo, o cadastro volta com erro.
- **Prazo de pagamento da fatura = até o próximo aniversário da moeda** (era "30 dias fixos",
  decisão de 27/09/2026, que continua valendo como ordem de grandeza), e a trava por débito só
  entra **um dia depois de vencer** (`DIAS_CARENCIA_BLOQUEIO` em `src/domain/custody.ts`, decisão do
  Gabriel de 27/09/2026; o vencimento da fatura do ciclo é 00:00 de Brasília do dia da próxima
  cobrança, então a trava começa depois das 23:59 desse dia). **Fatura em aberto dentro do prazo NÃO é dívida** para retirada e para o aviso de inadimplência — quem
  responde "isto bloqueia?" é `faturaBloqueia()`. **Mas moeda só se NEGOCIA com a custódia PAGA** (Gabriel, 12/10/2026,
  depois que o Sidnei vendeu no mesmo dia em que a moeda foi aceita, com a fatura de entrada pendente "no prazo"):
  quem responde é `custodiaImpedeNegociar()` (`src/domain/bloqueio-por-debito.ts`), por cobertura — moeda sem nenhuma
  fatura paga ou plano vigente cobrindo-a **não anuncia, não casa, não é comprada** (`publishOffer`, `sellToBid`,
  `buyLot`, `iniciarCompraDireta`, `conciliarPagamento`, `matchOrders`), e a oferta dela sai do livro (`expurgarOfertasSemCustodia`,
  no cron diário). Paga, segue livre até as 23:59 do dia da próxima cobrança; depois disso, só pagando. A trava é por moeda,
  e a conta mostra o aviso "Custódia a pagar" (`AvisoDebitoCustodia`, também em `/vender`). A regra de 27/09 de que a
  fatura do primeiro ciclo dentro do prazo liberava a venda **foi revogada**. No cartão a cobrança é **recorrente**
  (Preapproval do Mercado Pago, `PlanoCustodia.assinaturaId`), renovada todo mês sem o cliente
  voltar à tela; zerado o acervo, a assinatura é cancelada.
  **Histórico, porque a regra mudou quatro vezes em quatro dias e o código guarda cicatrizes:**
  existiram o plano de 24 meses (aposentado em 20/09), o anual de R$ 24,00 e um mensal de R$ 3,00
  (ambos em 21/09), e a transferência proporcional da custódia na venda — em que o comprador
  herdava os meses restantes. **Nada disso vale mais.** (O que vale para a moeda comprada está no
  item seguinte, de 21/10/2026.) `ModalidadePlanoCustodia` ainda aceita
  `'anual'` no union por causa de linhas antigas no banco; nenhum caminho de código cria uma.
  A antiga tabela anual de faixas (R$ 5/15/25/30/60) foi aposentada.
- **TODA moeda tem a custódia do DONO ATUAL paga — inclusive a comprada, mesmo que o vendedor já tenha pago**
  (Gabriel, 21/10/2026, depois que o "Gerais" comprou moeda já paga pelo vendedor e a anunciou sem pagar nada).
  A cobertura de custódia é do dono, nunca da moeda: `custodiaPagaAteCompetencia`, `coberturaPagaDaMoeda` e
  `custodiaResolvidaNaCompetencia` só contam plano e fatura **do dono atual**, emitidos depois da compra
  (`donoAtualDaMoeda`, `src/domain/bloqueio-por-debito.ts`). Para isso não depender de ninguém lembrar de pagar, **o
  primeiro mês entra na própria compra, em qualquer forma de pagamento**: `custoDeCompraPorMoeda` = preço +
  comissão de compra + `custodiaDaCompraPorMoeda` (R$ 2,00, da tabela vigente), e `transferirMoedaVendida` cria, na
  mesma transação, uma fatura **já paga** do comprador (`origem: 'compra'`, `src/domain/custodia-da-compra.ts`) que
  cobre os 30 dias seguintes. O ciclo da moeda recomeça na compra (`transferCoin` grava o dia de **Brasília** em
  `entrada`) e o cron cobra o dono novo no aniversário seguinte. Saldo que cobre preço + comissão mas não a custódia
  não compra. A custódia **não** entra na comissão nem em `Trade.fee`: é receita de custódia (ledger `custodia`, DRE
  3.1.02). Quem mexe numa compra nova precisa debitar `custoDeCompraPorMoeda` — e nunca `price + comissão`. Os pop-ups
  de compra mostram a linha "Custódia (1º mês)" com o sinal (i) (`LinhaCustodiaNaCompra`).
- **Moeda comprada ANTES de 21/10/2026 começa o ciclo do dono novo no dia em que ele paga pela primeira vez**
  (Gabriel, 26/10/2026, depois que o Rogério pagou em 26/10 a custódia de uma moeda comprada em 28/09 e a tela já
  mostrava a próxima cobrança em 28/10). Quem decide é `recomecarCicloNoPrimeiroPagamento`
  (`src/domain/custodia-da-compra.ts`), chamada logo depois de toda fatura de ciclo virar paga — débito automático,
  saldo, Pix e cartão: a moeda `transferido` sem nenhuma outra custódia paga do dono atual ganha `entrada` = dia do
  pagamento, e a fatura passa a cobrir o mês inteiro dali. A tela de custódia mostra **uma linha por data de
  cobrança**, com quantas moedas e quanto (`ProximasCobrancas`), porque cada grupo de moedas tem a sua data.
- **Saque é aprovado pela equipe, e só pela equipe** (14/10/2026, depois do saque do Sidnei que zerou o saldo e
  ficou parado). O cliente pede (`solicitarSaque`): o valor total — líquido + tarifa de R$ 5,00 — sai do saldo
  e o pedido fica `solicitado`, com aviso por e-mail à equipe e alerta no painel inicial. Aprovar, pagar por fora,
  conferir e recusar vivem em `src/server/actions/admin/saques.ts` e exigem `saques.pagar` (ver a fila: `saques.ver`);
  a lógica está em `src/server/saques/pagamento.ts`. **Nenhuma função de saque que não seja a de pedir pode viver
  em arquivo de conta de cliente**: até 14/10 `confirmarLiquidacaoSaque` e `rejeitarSaque` estavam em `account.ts`
  conferindo só a sessão — todo export de arquivo `'use server'` é endpoint. Recusar devolve o valor total e o
  ledger grava um `estorno`. O Pix automático pela API de Payouts do Mercado Pago (`src/lib/payments/payouts*.ts`)
  só liga com `MP_PAYOUTS_ATIVO="true"` e credencial (assinatura Ed25519 em produção); sem isso a equipe paga por fora
  e registra o comprovante. Passo a passo em `docs/SAQUE_PIX_MERCADO_PAGO.md`; atalhos em RA-58. O RA-01 (parecer
  jurídico sobre guardar dinheiro de terceiros) foi **encerrado pelo Gabriel em 11/09/2026** — não bloqueia o saque.
- **A oferta de compra pré-paga é criada PELO PAGAMENTO**, nunca antes (28/09/2026). `publishBid`
  recusa a modalidade `prepago`: quem cria a ordem é `publicarOfertaPrePagaComSaldo` ou o
  liquidador da conciliação, quando o gateway confirma. Até 27/09 ela era gravada com
  `pagoAntecipadoCents: 0` — o motor a pulava, mas ela **aparecia publicada** nas oito telas que
  leem `state.buyOrders`. Rascunho no livro com filtro em cada leitura não é opção: basta um lugar
  esquecido para a oferta vazar.
- A modalidade **pós-paga está OCULTA na tela** desde 28/09/2026, a pedido do Gabriel, até o
  restante amadurecer. A feature continua inteira — reserva de 10 minutos, e-mail, liquidador,
  testes; o que saiu foi a opção em `/compras`, num bloco comentado pronto para voltar.
- Casamento de ordens por **prioridade preço-tempo**, uma unidade por volta,
  **dentro de cada tipo de moeda** (um livro de ordens por ativo — bid de um tipo
  nunca casa com oferta de outro).
- **Mediana de 24h** como valor estimado do recibo, calculada **por tipo**.
- São negociáveis **"Entrega da Bandeira Olímpica"** e **"Direitos Humanos"**
  (decisão dos sócios, agosto/2026). Quem responde "este tipo pode ir ao
  mercado?" é `isNegociavel(tipo, catalogo)` em `src/domain/constants.ts`, com o
  catálogo vigente de `aurea.tipos_moeda` — nunca uma comparação com `COIN.name`, que
  era o atalho válido enquanto havia um ativo só.
- **Dinheiro sempre em centavos inteiros** (`Cents`). Nunca `float` para valor monetário.
- **Correios por contrato (Platinum 1, API CWS, 22/10/2026).** O envio do cliente para a custódia é
  **logística reversa**: o cliente **paga o frete no site** pelo preço do contrato, sem margem (decisão do
  Gabriel), por saldo, Pix ou cartão (`frete_envio`, ledger `frete`). É **despesa do cliente** (contador, 23/10/2026):
  sem NFS-e e fora do resultado da DRE inteiro — nem receita, nem abatimento de despesa. **Desde 18/11/2026 o frete
  cobrado soma R$ 4,00 ao preço do contrato** (pedido do Rogério, item 11; parâmetro `acrescimoDoFreteCents`, padrão 400,
  editável em `/admin/configuracao`, somado dentro de `calcularFreteCorreios`; `Envio.frete.valorCents` é o total cobrado e
  `valorContratoCents`/`acrescimoCents` guardam o preço do contrato à parte; a retirada não cobra frete dos Correios).
  **Falta o contador dizer como esse acréscimo se classifica** (pergunta nº 21 em `docs/fiscal-contabil/LACUNAS_E_PERGUNTAS.md`)
  e o Gabriel aprovar o texto da tela (D5 — por objeto postado, só no envio — ele confirmou em 18/11, segundo a frente K) — até
  lá, nada fiscal foi codificado para ele. Pago, o
  servidor cria a pré-postagem e o cliente imprime a etiqueta oficial e posta de graça. O código de rastreio
  nasce nos Correios — a API de rastreio só enxerga objetos do contrato. A retirada ganha etiqueta de saída
  emitida no `/admin/logistica`. O job diário avança sozinho o envio para "Envio postado" e a retirada para
  `postada`/`entregue`; "Recebido pela custódia" continua manual. Credenciais nas cinco variáveis
  `CORREIOS_*` (o token de 24 h nasce no servidor); sem elas, frete vira estimativa local e a tela diz isso.
  Mapa em `src/lib/shipping/README.md`; atalhos no RA-59.
- **Frete grátis no 1º envio, só até 31/12/2026** (Gabriel, 17/12/2026; `src/domain/frete-gratis.ts`): quem nunca enviou moeda não paga o
  frete dos Correios no primeiro envio, e a Áurea arca com o preço **puro do contrato** (sem os R$ 4,00), que os Correios faturam a ela — não há
  pagamento por Mercado Pago, a pré-postagem nasce no contrato. O servidor decide e confere de novo dentro do pagamento; um benefício por cliente
  por vez; envio que expira sem postar devolve o direito. `Envio.frete.valorCents` fica zero e o custo vai em `frete.patrocinio.custoCents`
  (jsonb, sem migration): sem lançamento no ledger, sem linha no extrato, cartão "Frete grátis (custo da Áurea)" no Financeiro. O 1º mês de custódia
  continua cobrado. Total zero (mês já pago) = botão "Gerar etiqueta grátis" pelo saldo; Pix e cartão recusam. Os testes de frete fixam o relógio
  DEPOIS da promoção — o grátis tem testes próprios. Classificação contábil: pergunta nº 37 em `docs/fiscal-contabil/LACUNAS_E_PERGUNTAS.md`.
- **Saldo dos clientes é UM número só, com a Áurea e o CEO dentro** (Rogério, 15/12/2026, desfazendo o que se decidiu em 11/12): `resumoDeSaldos`
  soma todas as contas; isenção de taxa não é separação no Financeiro (`isencao.ts` explica; não recriar `ehContaDaEmpresa`). **Só a conta da Áurea e a
  do CEO têm isenções** (taxas, custódia, bloqueio por débito); a equipe e os sócios travam como qualquer cliente (17/12/2026).
- **O cron diário também quita com o saldo a fatura que JÁ estava em aberto** (17/12/2026, `cobrarConta`): o débito automático só rodava na
  emissão, e quem recebia o crédito depois (ajuste da equipe, venda) seguia com a fatura pendente e a moeda travada. Da mais antiga à mais nova,
  só enquanto o saldo cobre, e nunca fatura com cobrança aberta no gateway. A linha do extrato de fatura em aberto diz que nada saiu do saldo.
- **Envio que não acontece em 3 dias leva embora a fatura do 1º mês que ficou em aberto — de QUALQUER envio, novo ou antigo** (Gabriel,
  17/12/2026, depois de a Cristiana aparecer "Inadimplente" por uma fatura atrasada de um envio de 16/11 sem moeda nenhuma): a varredura diária
  (`desconsiderarEnviosVencidos`) cancela a fatura de contratação pendente/atrasada e o plano que aguardava pagamento, sem mover saldo e sem nota
  (`cancelarPrimeiroMesEmAbertoDoEnvio`, `src/domain/envios.ts`). O 1º mês **PAGO** de envio criado antes do corte D-H5 (17/11/2026) continua com a
  equipe: dinheiro e nota são decisão do Gabriel (hoje só o RO-ENV-0017, R$ 2,00).
- **Mercado na visão do cliente**: quem confere a custódia da moeda de OUTRA pessoa é o servidor, em `estadoDoUsuario`, que corta da visão a oferta
  que a custódia impede; `lotsFromOffers` não refaz essa conta no navegador para moeda que ele não tem (`state.publico` preenchido). Foi a conta
  refeita sem dado que esvaziou `/mercado` e `/compras` de 22/11 a 17/12/2026. Teste: `mercado-na-visao-do-cliente.test.ts`.
- **O extrato mostra o ajuste da equipe NA DATA DELE** (Gabriel, 17/12/2026, depois de o extrato do Carlos Afonso juntar R$ 10,00 de 07/11 e R$ 20,00 de 12/12
  numa linha de R$ 30,00 datada de 07/11, o que parecia "havia saldo na fatura de dezembro e nada foi descontado"): `userStatement` recebe os lançamentos
  `ajuste` que o PAINEL gravou (`ajustesDoLivro`, `src/domain/statement.ts`), cada um vira uma linha na data do livro-razão, e o resto (saldo anterior e os sete
  ajustes que o SISTEMA lançou sozinho em outubro, gravados no dia em que alguém notou e não no dia do dinheiro) fica numa linha só no começo. O cliente lê o texto do
  livro-razão **com o motivo** que a equipe escreveu (Gabriel, 17/12/2026, depois de ter aprovado sem; o motivo é texto livre, então o formulário "Ajustar saldo" do
  painel avisa que o cliente o lê e pede para não citar outro cliente; os 41 motivos já gravados foram conferidos: só citam o Rogério e o Mercado Livre/Pago); o
  Admin e o relatório de extratos leem o mesmo texto. O livro-razão chega ao navegador só como data, valor e texto, em `AppState.ajustesDoLivro` (visão do cliente, lido por `src/server/extrato-ajustes.ts`); se os ajustes passarem da diferença, nada se
  chuta e vale a linha única de antes. Teste: `statement-ajustes-datados.test.ts`.
- **Toda entrada de dinheiro diz de onde veio** (03/11/2026, migration 049): `Deposit.origem/metodo/refExterna`, gravados num
  lugar só, em `conciliarPagamento`; o extrato mostra "Pagamento da custódia por Pix", "Depósito em conta por Pix" etc. O texto
  "Depósito simulado em conta" não existe mais — os lançamentos antigos do ledger o guardam porque o ledger é append-only.
- **Depósito em conta é real**, por Pix ou cartão no Mercado Pago (`iniciarDeposito`, `src/server/actions/payments.ts`),
  creditado só quando a conciliação confirma o pagamento, e limitado a `DEPOSITO_MAX` (R$ 100.000 por operação,
  editável no painel), que a tela mostra sempre. **Nada no sistema é simulado** (Gabriel, 25/10/2026): o simulador de
  `src/lib/payments/` só responde quando não há token configurado, o que não acontece em produção.

Esses números são o **padrão** e vivem em `src/domain/constants.ts` e `src/domain/fees.ts`
(`TAXAS_PADRAO`, `COIN_TYPES`, `DEPOSITO_MAX`). Desde a C3 (migration 024), **a equipe os edita em
`/admin/configuracao`** — taxas, catálogo de tipos (inclusive quem é negociável), limite de
depósito, prazos e canais de atendimento —, e o servidor lê o vigente por `src/server/config/`:
linha gravada no banco sobrepõe o padrão, e sem linha vale o código. Toda mudança fica em
`aurea.config_historico` e publica versão nova da Tabela de Taxas ou dos Termos. Mudar um valor
pela tela é a funcionalidade pedida, não alteração da superfície protegida; mudar o **padrão no
código** ou a regra de casamento continua sendo mudança de produto.

## Restrições de marca, jurídico e regulatório

- **A marca do site é Real Olímpico** (decisão de 20/09/2026, enquanto corre o registro
  formal das marcas). Todo texto de interface, título de página, e-mail e material
  público diz **Real Olímpico** — e a concordância é **masculina** ("o Real Olímpico",
  "do Real Olímpico"), ao contrário da "Áurea Custódia", que era feminina. A **razão
  social continua AUREA CUSTODIA LTDA** e é ela que aparece onde há CNPJ, contrato,
  objeto postal e descritor de fatura de cartão: trocar esses pela marca faz o pacote
  ser recusado na agência e a cobrança não bater com o cadastro do adquirente.
  Identificadores internos **não** mudam — o schema `aurea.*` do Postgres, as variáveis
  `AUREA_*`, a `STORE_KEY` e os e-mails de semente `@testeaurea.com.br`.
- **Logos:** usar exclusivamente os arquivos de `/brand/`. `logo-aurea.webp` é a marca
  antiga, mantida só como histórico. `logo-real-olimpico.webp` é a **prancha de
  identidade inteira** (painel principal mais seis variações em miniatura) e não serve
  para a interface — dentro de um box de 72px vira borrão. A interface usa os dois
  recortes do painel principal dessa prancha: **`logo-real-olimpico-marca.webp`**
  (emblema + letreiro, 234x216, para o logo isolado) e
  **`logo-real-olimpico-emblema.webp`** (só o medalhão, quadrado, para quando o nome já
  está escrito ao lado). Constantes em `src/domain/constants.ts`.
  Nunca gerar, redesenhar ou substituir por alternativa.
- O recibo **não tem QR** desde 20/09/2026 (topo de `src/components/recibo/Certificate.tsx`): quem autentica é o
  par código + hash SHA-256, na tela e no PDF. Não há blockchain: o recibo é comprovante de custódia, propositalmente fora do enquadramento
  VASP (Res. BCB 519–521/2026). **Não sugerir tokenização, NFT on-chain ou DApp** — a
  decisão pela arquitetura centralizada está registrada em relatório e tem base
  regulatória (IN RFB 1888/2019).
- **LGPD:** fotos e dados pessoais exigem política de retenção antes de qualquer cliente
  real. Etiquetas de envio com endereço não podem ir para armazenamento público.

## Pendências conhecidas (não são bugs a "consertar" sem combinar)

- O repositório está **público de propósito** durante o desenvolvimento, para facilitar leitura por agentes
  diversos — decisão do Gabriel, reversível. Ver RA-11 em `RISCOS_ASSUMIDOS.md`. (As senhas vivem no Supabase
  Auth, que guarda só o hash; o recibo emitido pela bancada leva hash SHA-256 real encadeado — `src/server/estacao/analise.ts`;
  termos, política de privacidade e aceite versionado existem — `/conta/configuracoes`; login Google e e-mails de
  aviso também.)
- Sem Melhor Envio. (Correios: contrato e API CWS ligados em 22/10/2026 — ver a regra do frete acima.)
- Contradição tributária em aberto (Lucro Presumido × Simples com Fator R) — **não
  codificar lógica de imposto** até o contador definir.

## Convenções de código

- **Comentários em português**, explicando o *porquê*, não o *quê*. O padrão do
  repositório é comentário de bloco no topo do arquivo dizendo qual trecho do monolito
  ele substitui e qual armadilha ele evita. Manter esse padrão.
- **TypeScript strict.** Sem `any`. Tipos do domínio em `src/domain/types.ts` — essa é a
  fonte da verdade do modelo de dados.
- **CSS global por área**, com os nomes de classe do monolito preservados (`.btn`,
  `.panel`, `.nav-item`). Não são CSS Modules e não devem virar. `responsive.css`
  precisa ser o **último** import de `globals.css` — a cascata depende disso.
- Alvo mínimo de toque no celular: **44px**.
- Import alias: `@/` aponta para `src/`.

## Como trabalhar comigo (Claude) neste repositório

1. **Planeje antes de editar.** Em mudança que toca mais de um arquivo, descreva o plano
   e espere aprovação.
2. **Uma tarefa por sessão.** Terminou, commitou, `/clear` e começa a próxima.
3. **Não refatore o que não foi pedido.** A fase de port fiel terminou em 28/08/2026 e a
   lista de divergências do README está encerrada; o que exige parada e decisão dos
   sócios agora é a **superfície protegida** — `src/domain/constants.ts`, `fees.ts`,
   `market.ts`, `types.ts`, o contrato de `src/server/store/types.ts` e as Server
   Actions. Fora dela, é desenvolvimento normal.
4. **Toda decisão precisa ser explicável ao Rogério**, sócio não técnico. Se a explicação
   só funciona em jargão, a explicação está incompleta.
5. Antes de commitar um bloco funcional: `npm run build`, `npm run typecheck` e `npm test` — no fim da
   branch ou de um bloco grande, nunca a cada escrita.
6. **Nunca commitar `.env.local`**, segredo, token ou credencial. Se um segredo vazar
   para o histórico, avise em vez de tentar reescrever o histórico sozinho.
7. **Regras de eficiência de sessão** (`docs/Regras_eficiencia_de_sessao_v1.md`) valem para toda sessão
   e prevalecem sobre qualquer plano: pedido direto se atende sem nada além; o que um MD já responde não
   se relê no código; MD de execução atualizado a cada tarefa; revisão e melhoria só depois do merge;
   commits em blocos funcionais; todo plano de branch lista exatamente o que ler e a ordem de prioridade.

## Documentos de referência do projeto

- **Continuidade (09/11/2026):** `docs/INDICE_VEGA.md` (mapa do repositório para o Vega e para qualquer chat novo),
  `docs/diario/LEIA_PRIMEIRO_AGENTE.md` (abertura e fechamento de sessão) e `docs/diario/execucoes/ESTADO-GERAL-*--MD_EXECUCAO.md`
  (bloco RETOMADA). Ao fim de toda execução: atualizar o MD de execução, o índice e salvar memória em `docs/memorias/`.

- `README.md` deste repositório — histórico do port, deploy e pendências.
- `docs/diario/` — rituais de sessão, Critical Debugs e leituras diárias.
- `docs/PLANO_EXECUCAO_CRITICAL_DEBUGS.md` — o plano verificado dos itens acima.
- `RISCOS_ASSUMIDOS.md` (raiz) — **todo atalho de teste ou segurança tomado para entregar
  rápido.** Regra: atalho novo entra aqui E no `ATALHOS.md` da pasta afetada, no mesmo commit.
- `docs/EXECUCAO_POR_MODULO.md` — o passo a passo de cada módulo (M1 a M7).
- `docs/SETUP_CONTAS_E_SERVICOS.md` — o que o Gabriel precisa cadastrar.
- Relatório de Decisão de Arquitetura e Cibersegurança (decisão centralizada, stack).
- Documento Técnico do MVP HTML (mapa do monolito de origem).
